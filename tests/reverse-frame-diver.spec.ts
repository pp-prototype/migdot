import { expect, test, type Page } from '@playwright/test'
import { packs, questionById, topics } from '../src/modules/reverse-frame-diver/bank'
import { concepts } from '../src/modules/reverse-frame-diver/concepts'
import { emptyWorkspace, isWorkspace, type Photo, type Status, type Workspace } from '../src/modules/reverse-frame-diver/model'
import {
  addTarget, answer, answerProblem, clearAnswer, discoveredConcepts, isOpen, nextQuestion, paperOf, progressOf, queue,
  removeTarget, search, sentenceOf, skip,
} from '../src/modules/reverse-frame-diver/research'

const DAY = '2026-12-21'

function runner(ws = emptyWorkspace()) {
  const made = addTarget(ws, { name: '러너 A', kind: 'game', version: '', mine: false, packs: ['runner'] }, DAY)
  return { ws: made.ws, id: made.id }
}
function say(ws: Workspace, targetId: string, questionId: string, value: string, status: Status = 'confirmed', photos: Photo[] = [], note = '') {
  return answer(ws, targetId, questionById.get(questionId)!, { answer: value, note, status, photos }, DAY).ws
}
const target = (ws: Workspace, id: string) => ws.targets.find(t => t.id === id)!
const photo = (n: number): Photo => ({ id: `p${n}`, path: `x/${n}.webp`, width: 10, height: 10, caption: `사진 ${n}` })

test.describe('리버스프레임 다이버 질문 은행', () => {
  test('질문 ID는 겹치지 않고, 열리는 조건은 같은 묶음의 앞 질문과 그 답 값을 가리킨다', () => {
    const seen = new Set<string>()
    for (const pack of packs) {
      const before: string[] = []
      for (const q of pack.questions) {
        expect(seen.has(q.id), q.id).toBe(false)
        seen.add(q.id)
        expect(topics.some(t => t.id === q.topic), q.id).toBe(true)
        expect(q.ask.trim() && q.how.trim() && q.section.trim(), q.id).toBeTruthy()
        if (q.opensWhen) {
          expect(before, `${q.id} opens after ${q.opensWhen.question}`).toContain(q.opensWhen.question)
          const parent = questionById.get(q.opensWhen.question)!
          const values = parent.answer.kind === 'yesno' ? ['yes', 'no'] : parent.answer.kind === 'choice' ? parent.answer.options.map(o => o.value) : null
          if (q.opensWhen.is) {
            expect(values, `${q.id}: a written answer cannot be matched by value`).not.toBeNull()
            for (const v of q.opensWhen.is) expect(values, q.id).toContain(v)
          }
        }
        const own = q.answer.kind === 'yesno' ? ['yes', 'no'] : q.answer.kind === 'choice' ? q.answer.options.map(o => o.value) : null
        for (const c of q.concepts ?? []) {
          expect(concepts.has(c.id), `${q.id} → ${c.id}`).toBe(true)
          for (const v of c.when ?? []) expect(own, `${q.id} concept ${c.id}`).toContain(v)
        }
        before.push(q.id)
      }
    }
  })

  test('러너 묶음은 한 판의 흐름을 시작부터 결과까지 묻는다', () => {
    const runnerPack = packs.find(p => p.id === 'runner')!
    const sections = new Set(runnerPack.questions.map(q => q.section))
    for (const s of ['한 판의 시작', '점프', '장애물과 충돌', '체력과 끝', '수집과 점수', '결과와 남는 것']) expect(sections).toContain(s)
  })
})

test.describe('리버스프레임 다이버 질문 순서', () => {
  test('대상은 이름과 종류에 맞는 묶음이 있어야 만들어진다', () => {
    expect(() => addTarget(emptyWorkspace(), { name: ' ', kind: 'game', version: '', mine: false, packs: ['runner'] }, DAY)).toThrow('이름')
    expect(() => addTarget(emptyWorkspace(), { name: '웹앱', kind: 'web', version: '', mine: false, packs: ['runner'] }, DAY)).toThrow('질문 묶음')
    expect(isWorkspace(runner().ws)).toBe(true)
    expect(isWorkspace({ version: 1, targets: {} })).toBe(false)
  })

  test('첫 질문은 묶음 순서대로 나오고 조건이 있는 질문은 아직 잠겨 있다', () => {
    const { ws, id } = runner()
    expect(nextQuestion(ws, target(ws, id))?.id).toBe('run.start.steps')
    expect(isOpen(ws, target(ws, id), questionById.get('run.jump.hold')!)).toBe(false)
    expect(queue(ws, target(ws, id)).some(q => q.id === 'run.jump.hold')).toBe(false)
  })

  test('점프가 있다고 답하면 점프 후속 질문이 열리고, 없다고 답하면 열리지 않는다', () => {
    const { ws, id } = runner()
    const yes = say(ws, id, 'run.jump.exists', 'yes')
    expect(isOpen(yes, target(yes, id), questionById.get('run.jump.hold')!)).toBe(true)
    expect(isOpen(yes, target(yes, id), questionById.get('run.jump.airCount')!)).toBe(false)
    const no = say(ws, id, 'run.jump.exists', 'no')
    expect(isOpen(no, target(no, id), questionById.get('run.jump.hold')!)).toBe(false)
  })

  test('미확인 답은 후속 질문을 열지 않고, 추론 답은 연다', () => {
    const { ws, id } = runner()
    const unknown = answer(ws, id, questionById.get('run.jump.exists')!, { answer: 'yes', note: '아직 못 해 봤다', status: 'unknown', photos: [] }, DAY).ws
    expect(isOpen(unknown, target(unknown, id), questionById.get('run.jump.hold')!)).toBe(false)
    const inferred = say(ws, id, 'run.jump.exists', 'yes', 'inferred')
    expect(isOpen(inferred, target(inferred, id), questionById.get('run.jump.hold')!)).toBe(true)
  })

  test('조건 값이 없는 질문은 앞 질문에 어떤 답이든 하면 열린다', () => {
    const { ws, id } = runner()
    const after = say(ws, id, 'run.collect.what', '동전')
    expect(isOpen(after, target(after, id), questionById.get('run.collect.how')!)).toBe(true)
  })

  test('건너뛴 질문은 다른 열린 질문이 끝난 뒤 다시 나온다', () => {
    const made = runner()
    let ws = skip(made.ws, made.id, 'run.start.steps')
    const order = queue(ws, target(ws, made.id)).map(q => q.id)
    expect(order[0]).toBe('run.start.prep')
    expect(order.at(-1)).toBe('run.start.steps')
    // Answering it later takes it off the skipped list.
    ws = say(ws, made.id, 'run.start.steps', 'few')
    expect(target(ws, made.id).skipped).toEqual([])
  })

  test('진행은 열린 질문만 세고 상태별로 나눈다', () => {
    const made = runner()
    let ws = made.ws
    const id = made.id
    ws = say(ws, id, 'run.jump.exists', 'yes')
    ws = say(ws, id, 'run.jump.hold', 'yes', 'inferred')
    ws = answer(ws, id, questionById.get('run.jump.air')!, { answer: '', note: '공중 입력을 재지 못했다', status: 'unknown', photos: [] }, DAY).ws
    const p = progressOf(ws, target(ws, id))
    expect(p.answered).toBe(3)
    expect(p.counts).toEqual({ confirmed: 1, inferred: 1, unknown: 1 })
    // run.jump.airCount stays locked: the air-jump answer is 미확인.
    expect(p.locked).toBeGreaterThan(0)
  })
})

test.describe('리버스프레임 다이버 답', () => {
  test('답은 형식에 맞아야 하고, 미확인은 이유가 있어야 저장된다', () => {
    const yesno = questionById.get('run.jump.exists')!
    const written = questionById.get('run.collect.what')!
    expect(answerProblem(yesno, { answer: 'maybe', note: '', status: 'confirmed', photos: [] })).toContain('골라')
    expect(answerProblem(written, { answer: ' ', note: '', status: 'confirmed', photos: [] })).toContain('적어')
    expect(answerProblem(yesno, { answer: '', note: '', status: 'unknown', photos: [] })).toContain('이유')
    expect(answerProblem(yesno, { answer: '', note: '녹화 전', status: 'unknown', photos: [] })).toBeNull()
    expect(answerProblem(yesno, { answer: 'yes', note: '', status: 'confirmed', photos: [1, 2, 3, 4, 5].map(photo) })).toContain('4장')
  })

  test('답을 고치면 하나만 남고, 뺀 사진의 경로를 돌려준다', () => {
    const made = runner()
    let ws = made.ws
    const id = made.id
    ws = say(ws, id, 'run.jump.exists', 'yes', 'confirmed', [photo(1), photo(2)])
    const result = answer(ws, id, questionById.get('run.jump.exists')!, { answer: 'yes', note: '', status: 'confirmed', photos: [photo(2)] }, DAY)
    expect(result.ws.observations).toHaveLength(1)
    expect(result.dropped).toEqual(['x/1.webp'])
    const cleared = clearAnswer(result.ws, id, 'run.jump.exists')
    expect(cleared.ws.observations).toHaveLength(0)
    expect(cleared.dropped).toEqual(['x/2.webp'])
  })

  test('대상을 지우면 답과 사진 경로가 함께 사라진다', () => {
    const made = runner()
    let ws = made.ws
    const id = made.id
    ws = say(ws, id, 'run.jump.exists', 'yes', 'confirmed', [photo(1)])
    const result = removeTarget(ws, id)
    expect(result.ws).toEqual(emptyWorkspace())
    expect(result.orphaned).toEqual(['x/1.webp'])
  })

  test('연구서 문장은 답에 맞는 문장이고 미확인은 질문을 그대로 남긴다', () => {
    const made = runner()
    let ws = made.ws
    const id = made.id
    ws = say(ws, id, 'run.jump.hold', 'no')
    const q = questionById.get('run.jump.hold')!
    expect(sentenceOf(q, ws.observations[0])).toBe('점프 높이는 누른 시간과 관계없이 같다.')
    ws = say(ws, id, 'run.collect.what', '젤리, 코인')
    expect(sentenceOf(questionById.get('run.collect.what')!, ws.observations[1])).toBe('달리면서 모으는 것: 젤리, 코인')
    const unknown = answer(ws, id, q, { answer: '', note: '아직', status: 'unknown', photos: [] }, DAY).ws
    expect(sentenceOf(q, unknown.observations.find(o => o.questionId === q.id)!)).toContain('아직 확인하지 못했다')
  })
})

test.describe('리버스프레임 다이버 연구서와 찾기', () => {
  test('장은 주제 순서, 그림 번호는 연구서 전체에 이어지고, 개념 색인이 모인다', () => {
    const made = runner()
    let ws = made.ws
    const id = made.id
    ws = say(ws, id, 'run.jump.exists', 'yes', 'confirmed', [photo(1)])
    ws = say(ws, id, 'run.jump.buffer', 'yes', 'confirmed', [photo(2), photo(3)])
    ws = say(ws, id, 'run.start.steps', 'few', 'confirmed', [photo(4)])
    const paper = paperOf(ws, target(ws, id))
    expect(paper.chapters.map(c => c.topic)).toEqual([...paper.chapters.map(c => c.topic)].sort((a, b) => a - b))
    expect(paper.figures).toBe(4)
    const items = paper.chapters.flatMap(c => c.sections.flatMap(s => s.items)).filter(i => i.kind === 'answer')
    // 2장 (한 판의 시작) comes before 3장 (점프), so its picture is 그림 1.
    expect(items.map(i => i.kind === 'answer' ? i.figures.map(f => f.n) : [])).toEqual([[1], [2], [3, 4]])
    expect(paper.index.map(e => e.concept.name)).toContain('입력 버퍼')
    // Unanswered open questions show as empty slots; locked ones are only counted.
    const jump = paper.chapters.find(c => c.topic === 3)!.sections.find(s => s.title === '점프')!
    expect(jump.items.some(i => i.kind === 'open' && i.q.id === 'run.jump.hold')).toBe(true)
    expect(paper.chapters.find(c => c.topic === 3)!.locked).toBeGreaterThan(0)
  })

  test('개념은 여러 제품을 넘나들어 모이고, 띄어쓰기와 대소문자를 무시하고 찾는다', () => {
    const first = runner()
    let ws = say(first.ws, first.id, 'run.jump.exists', 'yes')
    ws = say(ws, first.id, 'run.jump.buffer', 'yes')
    const second = addTarget(ws, { name: '러너 B', kind: 'game', version: '', mine: true, packs: ['runner'] }, DAY)
    ws = say(second.ws, second.id, 'run.jump.exists', 'yes')
    ws = say(ws, second.id, 'run.slide.exists', 'yes')
    ws = say(ws, second.id, 'run.slide.air', 'stored', 'inferred')
    const found = discoveredConcepts(ws).find(c => c.concept.id === 'input-buffer')!
    expect(found.findings.map(f => f.target.name).sort()).toEqual(['러너 A', '러너 B'])
    const result = search(ws, '입력버퍼')
    expect(result.concepts[0].concept.id).toBe('input-buffer')
    expect(result.concepts[0].findings).toHaveLength(2)
    expect(search(ws, 'BUFFERING').concepts[0].concept.id).toBe('input-buffer')
    expect(search(ws, '러너 b').findings.every(f => f.target.name === '러너 B')).toBe(true)
    expect(search(ws, '  ')).toEqual({ concepts: [], findings: [] })
  })

  test('미확인 답은 개념을 붙이지 않는다', () => {
    const { ws, id } = runner()
    const after = answer(ws, id, questionById.get('run.hit.box')!, { answer: '', note: '프레임을 못 셌다', status: 'unknown', photos: [] }, DAY).ws
    expect(discoveredConcepts(after)).toEqual([])
  })
})

/* ---- screens, in the local preview ---- */

async function pictures(page: Page, colours: string[]) {
  const data = await page.evaluate(list => list.map(colour => {
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const g = canvas.getContext('2d')!
    g.fillStyle = colour
    g.fillRect(0, 0, 1280, 720)
    return canvas.toDataURL('image/png').split(',')[1]
  }), colours)
  return data.map((d, i) => ({ name: `frame-${i}.png`, mimeType: 'image/png', buffer: Buffer.from(d, 'base64') }))
}

test.describe('리버스프레임 다이버 화면 · 로컬 체험', () => {
  test('대상을 만들고 질문에 사진과 함께 답하면 후속 질문이 열리고 연구서와 찾기에 쌓인다', async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/')
    await page.getByRole('navigation', { name: '내 앱' }).getByRole('link', { name: '리버스프레임 다이버' }).click()
    await expect(page).toHaveURL('/reverse-frame-diver')
    await expect(page.getByRole('list', { name: '탐사 대상 목록' })).toContainText('예시 러너 게임')
    await page.screenshot({ path: testInfo.outputPath('targets-desktop.png'), fullPage: true })

    await page.getByLabel('제품 이름').fill('쿠키런: 오븐브레이크')
    await page.getByLabel('써 본 버전 (선택)').fill('2026-12 스토어 버전')
    await page.getByRole('button', { name: '탐사 시작' }).click()
    await expect(page).toHaveURL(/\/reverse-frame-diver\/t\/[^/]+$/)
    await expect(page.getByRole('heading', { name: '첫 화면에서 달리기가 시작되기까지 몇 번 눌러야 하는가?' })).toBeVisible()
    // Inside a target the 탐사 대상 tab stays selected.
    await expect(page.getByRole('navigation', { name: '리버스프레임 다이버 메뉴' }).getByRole('link', { name: '탐사 대상' })).toHaveAttribute('aria-current', 'page')

    // A picture, a choice, saved: the next question comes up.
    await page.getByLabel('관찰 사진 고르기').setInputFiles(await pictures(page, ['#3a6f8f']))
    const frames = page.getByRole('list', { name: '붙인 사진' })
    await expect(frames.getByRole('img')).toHaveAttribute('src', /^blob:/)
    await expect(frames).toContainText('FR 0001')
    await page.getByLabel('사진 1 설명').fill('시작 버튼 화면')
    await page.getByText('1~3번', { exact: true }).click()
    await page.getByRole('button', { name: '저장하고 다음 질문' }).click()
    await expect(page.getByRole('region', { name: '방금 건져 올린 것' })).toContainText('태스크 플로우')
    await expect(page.getByRole('heading', { name: /시작하기 전에 고를 수 있는 것이 있는가/ })).toBeVisible()

    // Saying nothing is refused; skipping moves on.
    await page.getByRole('button', { name: '저장하고 다음 질문' }).click()
    await expect(page.getByRole('alert')).toContainText('답을 하나 골라 주세요')
    await page.getByRole('button', { name: '건너뛰기' }).click()
    await expect(page.getByRole('heading', { name: '직접 조작할 수 있는 동작은 무엇인가?' })).toBeVisible()
    await page.getByRole('textbox', { name: '답 적기' }).fill('점프, 슬라이드')
    await page.getByRole('button', { name: '저장하고 다음 질문' }).click()
    await page.getByText('예', { exact: true }).click()
    await page.getByRole('button', { name: '저장하고 다음 질문' }).click()
    await expect(page.getByRole('region', { name: '방금 건져 올린 것' })).toContainText('새로 열린 질문 1개')

    // 미확인 needs a reason, then opens nothing.
    await page.getByText('미확인', { exact: true }).click()
    await page.getByRole('button', { name: '저장하고 다음 질문' }).click()
    await expect(page.getByRole('alert')).toContainText('이유')
    await page.getByLabel('아직 모르는 이유').fill('1분 넘게 달려 보지 못했다')
    await page.getByRole('button', { name: '저장하고 다음 질문' }).click()
    await expect(page.getByRole('heading', { name: '점프 동작이 있는가?' })).toBeVisible()
    await page.getByText('예', { exact: true }).click()
    await page.getByRole('button', { name: '저장하고 다음 질문' }).click()
    await expect(page.getByRole('region', { name: '방금 건져 올린 것' })).toContainText(/새로 열린 질문 \d+개 · 점프/)
    await page.screenshot({ path: testInfo.outputPath('question-desktop.png'), fullPage: true })

    // The paper reads it back: sentences, the figure, the empty slots, the concept index.
    await page.getByRole('link', { name: '연구서' }).click()
    const paper = page.getByRole('article', { name: '쿠키런: 오븐브레이크 연구서' })
    await expect(paper).toContainText('달리기를 시작하려면 1~3번 누르면 된다.')
    await expect(paper).toContainText('그림 1. 시작 버튼 화면')
    // The picture saved with the answer is still there after its question card closed.
    await expect(paper.getByRole('img', { name: '시작 버튼 화면' })).toHaveAttribute('src', /^blob:/)
    await expect(paper).toContainText('미확인 사유 · 1분 넘게 달려 보지 못했다')
    await expect(paper).toContainText('아직 묻지 않은 질문 · 시작하기 전에 고를 수 있는 것이 있는가?')
    await expect(paper.getByRole('region', { name: '개념 색인' })).toContainText('태스크 플로우')
    await page.screenshot({ path: testInfo.outputPath('paper-desktop.png'), fullPage: true })

    // On a wide screen the contents stay beside the paper and mark the chapter being read.
    const contents = page.getByRole('navigation', { name: '연구서 목차' })
    await expect(paper.getByRole('navigation', { name: '목차' })).toBeHidden()
    await contents.getByRole('link', { name: /^3장/ }).click()
    await expect(contents.getByRole('link', { name: /^3장/ })).toHaveAttribute('aria-current', 'location')
    await expect(contents).toBeInViewport()

    // An empty slot opens its question; the edited answer goes back to the paper.
    await paper.locator('p', { hasText: '아직 묻지 않은 질문 · 버튼을 길게 누르면 더 높이 뛰는가?' }).getByRole('link', { name: '지금 답하기' }).click()
    await expect(page.getByRole('heading', { name: '버튼을 길게 누르면 더 높이 뛰는가?' })).toBeVisible()
    await page.getByText('아니요', { exact: true }).click()
    await page.getByText('추론', { exact: true }).click()
    await page.getByRole('button', { name: '고친 답 저장' }).click()
    await expect(page).toHaveURL(/\/paper#q-run\.jump\.hold$/)
    await expect(paper).toContainText('점프 높이는 누른 시간과 관계없이 같다.')

    // Search across products by concept.
    await page.getByRole('navigation', { name: '리버스프레임 다이버 메뉴' }).getByRole('link', { name: '찾기' }).click()
    await page.getByLabel('개념, 제품, 키워드').fill('태스크플로우')
    await expect(page.getByRole('list', { name: '태스크 플로우 관찰' })).toContainText('쿠키런: 오븐브레이크')
    await expect(page.getByRole('list', { name: '태스크 플로우 관찰' })).toContainText('예시 러너 게임')
    await page.screenshot({ path: testInfo.outputPath('search-desktop.png'), fullPage: true })

    await page.setViewportSize({ width: 400, height: 860 })
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    await page.goto('/reverse-frame-diver')
    await expect(page.getByRole('list', { name: '탐사 대상 목록' })).toBeVisible()
    expect(await fits()).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('targets-mobile.png'), fullPage: true })
    await page.getByRole('link', { name: '질문 받기' }).click()
    await expect(page.getByRole('heading', { name: /버튼을 누르는 순간 뛰는가/ })).toBeVisible()
    expect(await fits()).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('question-mobile.png'), fullPage: true })
    await page.getByRole('link', { name: '연구서' }).click()
    await expect(page.getByRole('article', { name: '예시 러너 게임 연구서' })).toBeVisible()
    // On a narrow screen the contents sit inside the paper instead.
    await expect(page.getByRole('navigation', { name: '연구서 목차' })).toBeHidden()
    await expect(page.getByRole('article', { name: '예시 러너 게임 연구서' }).getByRole('navigation', { name: '목차' })).toBeAttached()
    expect(await fits()).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('paper-mobile.png') })
    await page.goto('/reverse-frame-diver/search?q=점프')
    await expect(page.getByRole('heading', { name: '찾기' })).toBeVisible()
    expect(await fits()).toBe(true)
    expect(errors).toEqual([])
  })
})
