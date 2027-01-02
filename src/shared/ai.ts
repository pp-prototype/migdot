import { supabase } from './lib/supabase'

/** Why there is no answer. The same words as the ai-gateway function's `error`. */
export type AiFailure = 'auth' | 'no-grant' | 'bad-request' | 'refused' | 'daily-limit' | 'monthly-limit' | 'pending' | 'upstream' | 'unusable' | 'off' | 'not-configured' | 'offline'
const known: AiFailure[] = ['auth', 'no-grant', 'bad-request', 'refused', 'daily-limit', 'monthly-limit', 'pending', 'upstream', 'unusable', 'off', 'not-configured']

export class AiError extends Error {
  constructor(readonly reason: AiFailure) { super(reason) }
}

/**
 * Asks the ai-gateway for one job (docs/development/mig-dot/ai-gateway.md). The answer was already checked there.
 * Not supabase.functions.invoke: the shared client gives up after 10 seconds, and a letter takes longer.
 */
export async function askAi<Answer>(job: string, input: unknown): Promise<Answer> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token
  if (!token) throw new AiError('auth')
  let response: Response
  try {
    response = await fetch(`${import.meta.env.VITE_SUPABASE_URL.trim()}/functions/v1/ai-gateway`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ job, input }), signal: AbortSignal.timeout(130_000),
    })
  } catch { throw new AiError('offline') }
  const body = await response.json().catch(() => null) as { answer?: Answer; error?: string } | null
  if (response.ok && body?.answer) return body.answer
  throw new AiError(known.find(reason => reason === body?.error) ?? 'upstream')
}
