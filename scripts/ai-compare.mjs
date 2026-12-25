// Speaks the same lines to one character through each model, and shows the answers with their real price.
// Costs money (the estimate is shown first; add --go to spend it). Reads ANTHROPIC_API_KEY from .env (npm run passes it in).
//   npm run ai:compare -- lunar-professor "보스전이 재미있었어요." --go
import Anthropic from '@anthropic-ai/sdk'
import console from 'node:console'
import process from 'node:process'
import { billOf, buildParams, MODELS, outcomeOf, worstCase } from '../supabase/functions/_shared/ai/core.ts'
import { jobs } from '../supabase/functions/_shared/ai/jobs.ts'
import { voices } from '../supabase/functions/_shared/ai/voices.ts'

const go = process.argv.includes('--go')
const [voice, ...lines] = process.argv.slice(2).filter(arg => arg !== '--go')
const job = jobs['voice-check']
const inputs = lines.map(line => job.read({ voice, line }))
if (!inputs.length || inputs.includes(null)) {
  console.log(`사용법: npm run ai:compare -- <캐릭터> "<말>" ["<말>" …] [--go]\n캐릭터: ${Object.keys(voices).join(', ')}`)
  process.exit(1)
}
const dollars = micros => `$${(micros / 1e6).toFixed(5)}`
const most = MODELS.flatMap(model => inputs.map(input => worstCase(buildParams(job, input, model)))).reduce((sum, cost) => sum + cost, 0)
if (!go) {
  console.log(`모델 ${MODELS.length}개 × 말 ${inputs.length}개. 가장 비싸도 ${dollars(most)}입니다. 실제로 부르려면 --go를 붙이세요.`)
  process.exit(0)
}

const claude = new Anthropic({ maxRetries: 0 })
const run = async (model, input) => {
  const started = Date.now()
  try {
    const message = await claude.messages.create(buildParams(job, input, model))
    const outcome = outcomeOf(job, message), bill = billOf(message)
    return { micros: bill.micros, line: `${model} · ${dollars(bill.micros)} · ${((Date.now() - started) / 1000).toFixed(1)}초\n  ${outcome.status === 'done' ? outcome.answer.reply : `(쓸 수 없음: ${outcome.reason})`}` }
  } catch (error) { return { micros: 0, line: `${model} · 실패: ${error.message}` } }
}
let total = 0
for (const input of inputs) {
  console.log(`\n> ${input.line}`)
  for (const result of await Promise.all(MODELS.map(model => run(model, input)))) { total += result.micros; console.log(result.line) }
}
console.log(`\n모두 ${dollars(total)}`)
