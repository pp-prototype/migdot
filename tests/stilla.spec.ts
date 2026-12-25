import { expect, test, type Page } from '@playwright/test'
import { corrected, easeOf, monthPlan, pickWords, segments, writingInput, type Mail, type PenpalWorkspace, type StoredWord } from '../supabase/functions/_shared/penpal.ts'
import { findJob } from '../supabase/functions/_shared/ai/jobs.ts'
import { sampleAnswer, sampleWorkspace } from '../src/modules/stilla/samples'
import type { Workspace } from '../src/modules/stilla/workspace'
import { openApp } from './helpers/shell'

const NOW = Date.parse('2026-12-26T03:00:00Z')
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

test.describe('펜팔 규칙', () => {
  const word = (id: string, extra: Partial<StoredWord> = {}): StoredWord => ({ id, language: '일본어', text: id, meaning: '뜻', ...extra })
  const mail = (id: string, extra: Partial<Mail> = {}): Mail => ({ id, day: '2026-12-20', text: ['a'], mine: [], gloss: [], memory: id, scene: { place: 'room', weather: 'clear', time: 'day' }, readAt: 1, ...extra })
  const space = (words: StoredWord[], letters: Mail[], reviews: PenpalWorkspace['reviews'] = []): PenpalWorkspace => ({ words, reviews, penpal: { ...sampleWorkspace('waiting', NOW).penpal!, mail: letters } })

  test('엽서 단어는 최근 것, 다시 볼 것, 오래 못 만난 것 순서로 고른다', () => {
    const words = Array.from({ length: 20 }, (_, i) => word(`w${i}`))
    const picked = pickWords(space([...words, word('english', { language: '영어' })], [
      mail('old', { mine: [{ word: 'w0', as: 'w0' }] }), mail('b'), mail('c'), mail('d', { mine: [{ word: 'w19', as: 'w19' }] }),
    ], [{ cardId: 'w2', due: NOW - 1, at: 1 }, { cardId: 'w3', due: NOW + 1, at: 1 }]), NOW).map(item => item.id)
    expect(picked).toHaveLength(12)
    expect(picked.slice(0, 6)).toEqual(['w18', 'w17', 'w16', 'w15', 'w14', 'w2'])
    expect(picked).not.toContain('w19')
    expect(picked).not.toContain('english')
    expect(picked).not.toContain('w0')
  })

  test('막힌 횟수가 다음 엽서의 어려움을 정한다', () => {
    const stuck = { help: [] }
    expect(easeOf([])).toBe('same')
    expect(easeOf([mail('1', stuck), mail('2'), mail('3', stuck)])).toBe('easier')
    expect(easeOf(['1', '2', '3', '4', '5'].map(id => mail(id)))).toBe('harder')
    expect(easeOf([...['1', '2', '3', '4'].map(id => mail(id)), mail('5', { readAt: undefined })])).toBe('same')
  })

  test('글에서 내 단어를 뜻풀이보다 먼저, 긴 말을 짧은 말보다 먼저 짚는다', () => {
    const gloss = (as: string) => ({ as, base: as, reading: '', meaning: '뜻', fresh: false })
    const parts = segments('一日中雨の日', { mine: [{ word: '雨', as: '雨' }], gloss: [gloss('日'), gloss('一日中'), gloss('雨')] })
    expect(parts.map(part => [part.text, part.mine ? 'mine' : part.gloss ? 'gloss' : ''])).toEqual([['一日中', 'gloss'], ['雨', 'mine'], ['の', ''], ['日', 'gloss']])
  })

  test('첨삭은 답장에 있는 말만 고쳐 보인다', () => {
    const fix = (wrong: string, right: string) => ({ wrong, right, why: '', meaning: '' })
    const parts = corrected('静か音がします', [fix('静か音', '静かな音'), fix('없는 말', 'x'), fix('静か', 'y')])
    expect(parts.map(part => [part.text, part.fix?.right])).toEqual([['静か音', '静かな音'], ['がします', undefined]])
  })

  test('한 달 범위는 남은 과를 남은 달로 나누고, 달 중간에 바뀌지 않는다', () => {
    const plan = { exam: 'N2', date: '2027-07-04', lessons: 24 }
    const words = [word('a', { addedAt: '2026-11-30', source: { lesson: 6 } })]
    const month = monthPlan(words, plan, '2026-12-26')!
    expect(month).toMatchObject({ monthsLeft: 7, from: 6, upTo: 9, reached: 6 })
    expect(monthPlan([...words, word('b', { addedAt: '2026-12-10', source: { lesson: 8 } })], plan, '2026-12-26')).toMatchObject({ upTo: 9, reached: 8 })
    expect(monthPlan(words, plan, '2027-07-04')).toBeNull()
  })

  test('서버의 일은 앱이 보내는 재료를 받고, 글에 없는 표시는 버린다', () => {
    const input = writingInput(sampleWorkspace('replied', NOW), NOW)
    const job = findJob('stilla-postcard')!, letter = findJob('stilla-letter')!
    expect(job.read(input)).toEqual(input)
    expect(letter.read(input)).toEqual(input)
    expect(letter.read({ ...input, reply: '' })).toBeNull()
    expect(job.read({ ...input, words: Array.from({ length: 13 }, () => ({ text: 'a', meaning: '' })) })).toBeNull()
    expect(job.ask(input)).toContain('静か')
    const answer = { text: ['雨です'], memory: '비', mine: [{ word: '雨', as: '雨' }, { word: '海', as: '海' }], gloss: [{ as: '山', base: '山', reading: '', meaning: '산', fresh: true }], scene: { place: 'moon', weather: 'rain', time: 'day' } }
    expect(job.check(answer)).toEqual({ text: ['雨です'], memory: '비', mine: [{ word: '雨', as: '雨' }], gloss: [], scene: { place: 'street', weather: 'rain', time: 'day' } })
    expect(job.check({ ...answer, text: [] })).toBeNull()
  })
})

for (const width of [400, 1440]) test(`친구를 고르고, 엽서를 읽고, 답장한다 (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 860 })
  await page.goto('/')
  await openApp(page, '스틸라')
  await expect(page).toHaveURL('/stilla')
  await expect(page.getByText('Anthropic에 전송되고 30일 동안 보관될 수 있어요', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '첫인사 받기' }).click()
  await page.getByRole('button', { name: '미나토 고르기' }).click()
  await expect(page.getByText('한번 정하면 바꿀 수 없어요', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '이 사람으로 정하기' }).click()

  await page.getByRole('button', { name: '오늘의 엽서 꺼내기' }).click()
  // Handed over picture side up; it turns by itself.
  await expect(page.getByRole('img', { name: '엽서의 그림 면' })).toBeVisible()
  await expect(page.getByRole('button', { name: '그림 보기' })).toBeVisible()
  await page.getByRole('button', { name: '喫茶店' }).click()
  await expect(page.getByRole('status')).toContainText('찻집')
  await page.getByRole('button', { name: '담기', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('담았어요')
  // The floor comes first: no reply button until the postcard is read.
  await expect(page.getByRole('button', { name: '답장 쓰기' })).toHaveCount(0)
  await page.getByRole('button', { name: '다 읽었어요' }).click()
  await page.getByRole('button', { name: '막혔어요' }).click()
  await expect(page.getByRole('region', { name: '선생님의 풀이' })).toContainText('경치가 가깝다')
  await noSideScroll(page)

  await page.getByRole('button', { name: '답장 쓰기' }).click()
  await page.getByRole('textbox', { name: '미나토에게' }).fill('わたしの町は静かです。')
  // A half-written reply waits while another tab is open.
  await page.getByRole('button', { name: '단어장', exact: true }).click()
  await expect(page.getByRole('button', { name: /喫茶店/ })).toBeVisible()
  await page.getByRole('button', { name: '엽서', exact: true }).click()
  await page.getByRole('button', { name: '보내기' }).click()
  await expect(page.getByRole('region', { name: '내 답장' })).toContainText('わたしの町は静かです。')
  await expect(page.getByRole('region', { name: '미나토의 편지' })).toContainText('船を直したい')
  await noSideScroll(page)

  await page.getByRole('button', { name: '받은 엽서' }).click()
  await page.getByRole('button', { name: /답장함/ }).click()
  await expect(page.getByRole('region', { name: '미나토의 편지' })).toBeVisible()
})

test('첨삭받은 표현을 담고, 내 단어에서 담은 곳을 본다', async ({ page }) => {
  await page.goto('/stilla')
  await page.getByRole('button', { name: '답장한 뒤' }).click()
  await page.getByRole('button', { name: '静かな音 담기' }).click()
  await expect(page.getByRole('region', { name: '내 답장' })).toContainText('담았어요')
  await page.getByRole('button', { name: '景色' }).first().click()
  await expect(page.getByRole('status').filter({ hasText: '경치' })).toContainText('6과 48쪽에서 담은 말')
  await page.getByRole('button', { name: '단어장', exact: true }).click()
  await expect(page.getByRole('region', { name: '선생님의 한 달' })).toContainText('과까지')
  await page.getByRole('button', { name: /静かな音/ }).click()
  await expect(page.getByText('선생님의 첨삭', { exact: false })).toBeVisible()
})

test('단어 담기, 출처, 예문, 수정과 삭제', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/stilla')
  await page.getByRole('button', { name: '단어장', exact: true }).click()
  await page.getByRole('button', { name: '첫 단어 담기' }).click()
  const firstWord = page.getByRole('textbox', { name: '1행 원어' })
  const secondWord = page.getByRole('textbox', { name: '2행 원어' })
  await page.getByRole('textbox', { name: '학습 언어' }).fill('영어')
  await page.getByRole('textbox', { name: '자습서 과' }).fill('6')
  await page.getByRole('textbox', { name: '쪽', exact: true }).fill('48')
  await firstWord.fill('again')
  await firstWord.press('Tab')
  await expect(page.getByRole('textbox', { name: '1행 발음' })).toBeFocused()
  await page.getByRole('textbox', { name: '1행 뜻' }).fill('다시')
  // Enter never saves: it moves down a row, and the words stay in the table until the button is pressed.
  await firstWord.press('Enter')
  await expect(secondWord).toBeFocused()
  await page.getByRole('textbox', { name: '학습 언어' }).press('Enter')
  await expect(firstWord).toHaveValue('again')
  await secondWord.evaluate(element => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', 'look\t보다\r\nAgain\t중복')
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  })
  await expect(page.getByRole('textbox', { name: '2행 뜻' })).toHaveValue('보다')
  await expect(page.getByText('새 단어 2개 · 중복 1개')).toBeVisible()
  await page.getByRole('button', { name: '2개 담기' }).click()
  await expect(page.getByRole('heading', { name: 'again' })).toBeVisible()
  await expect(page.getByText('6과 48쪽', { exact: false })).toBeVisible()

  await page.getByText('예문 연결', { exact: true }).click()
  await page.getByLabel('문장', { exact: true }).fill('Again and again, say again.')
  await page.getByLabel('복습에서 가릴 표현 (선택)').fill('again')
  await page.getByLabel('가릴 위치').selectOption('1')
  await page.getByRole('button', { name: '예문 연결하기' }).click()
  await expect(page.getByRole('blockquote').getByText('Again and again, say again.')).toBeVisible()
  await noSideScroll(page)

  await page.getByRole('button', { name: '단어 수정' }).click()
  await page.getByRole('textbox', { name: '원어', exact: true }).fill('LOOK')
  await expect(page.getByRole('button', { name: '변경 저장' })).toBeDisabled()
  await page.getByRole('textbox', { name: '원어', exact: true }).fill('once again')
  await page.getByRole('button', { name: '변경 저장' }).click()
  await expect(page.getByRole('heading', { name: 'once again' })).toBeVisible()
  await expect(page.getByText('6과 48쪽', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '단어 삭제', exact: true }).click()
  await page.getByRole('button', { name: '단어 삭제 확인' }).click()
  await expect(page.getByRole('button', { name: /once again/ })).toHaveCount(0)
  await page.getByRole('button', { name: /look 보다/ }).click()
  await page.getByText('예문 연결', { exact: true }).click()
  await expect(page.getByRole('option', { name: 'Again and again, say again.' })).toBeAttached()
})

test('플래시카드 뒤집기와 기억 평가를 저장하고 이어간다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/stilla')
  await page.getByRole('button', { name: '단어장', exact: true }).click()
  await page.getByRole('button', { name: '첫 단어 담기' }).click()
  await page.getByRole('textbox', { name: '1행 원어' }).evaluate(element => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', 'letter\t레터\t편지\t종이에 쓴 편지')
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  })
  await expect(page.getByRole('textbox', { name: '1행 발음' })).toHaveValue('레터')
  await expect(page.getByRole('textbox', { name: '1행 뜻' })).toHaveValue('편지')
  await expect(page.getByRole('textbox', { name: '1행 비고' })).toHaveValue('종이에 쓴 편지')
  await page.getByRole('textbox', { name: '2행 원어' }).fill('paper')
  await page.getByRole('textbox', { name: '2행 뜻' }).fill('종이')
  await page.getByRole('button', { name: '2개 담기' }).click()

  const tab = page.getByRole('button', { name: /^복습/ })
  await tab.click()
  await page.getByLabel('카드 유형').selectOption('문장 해석')
  await expect(page.getByRole('button', { name: '공부 시작' })).toBeDisabled()
  await page.getByLabel('카드 유형').selectOption('뜻 떠올리기')
  await page.getByRole('button', { name: '2장 공부하기' }).click()
  const front = page.getByRole('button', { name: '카드 뒤집기' })
  const first = (await front.innerText()).includes('letter') ? 'letter' : 'paper'
  const second = first === 'letter' ? 'paper' : 'letter'
  const firstAnswer = first === 'letter' ? '편지' : '종이'
  await expect(front).not.toContainText(firstAnswer)
  await page.keyboard.press('2')
  await expect(page.getByText('1 / 2장')).toBeVisible()
  await front.press('Space')
  await expect(page.getByRole('button', { name: '앞면으로 돌아가기' })).toContainText(firstAnswer)
  await expect(page.getByRole('button', { name: '어려움 6시간 후' })).toBeVisible()
  await page.keyboard.press('2')
  await expect(front).toContainText(second)
  await expect(page.getByText('2 / 2장')).toBeVisible()
  await page.getByRole('button', { name: '단어', exact: true }).click()
  await tab.click()
  await expect(front).toContainText(second)
  await front.click()
  await page.getByRole('button', { name: '쉬움 4일 후' }).click()
  await expect(page.getByText('2장 공부를 마쳤어요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '공부 시작' })).toBeDisabled()
  await page.getByLabel('공부할 범위').selectOption('all')
  await expect(page.getByRole('button', { name: '2장 공부하기' })).toBeEnabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

const uid = '22222222-2222-4222-8222-222222222222'
test.describe('스틸라 · 클라우드', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  type Store = { row: { revision: string; workspace: Workspace }; failSaves: number; prepared: unknown; refuse: string; beforeAnswer: () => void; asked: string[] }
  async function cloud(page: Page): Promise<Store> {
    const store: Store = { row: { revision: 'r0', workspace: sampleWorkspace('waiting', Date.now()) }, failSaves: 0, prepared: null, refuse: '', beforeAnswer: () => {}, asked: [] }
    const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
    const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
    await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })
    await page.route('http://127.0.0.1:54329/**', async route => {
      const req = route.request(); const url = new URL(req.url()); const path = url.pathname
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'content-type': 'application/json' }
      const json = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) })
      if (req.method() === 'OPTIONS') return json({})
      if (path.endsWith('/user')) return json(user)
      if (path.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['stilla'] })
      if (path.endsWith('/take_stilla_postcard')) { const card = store.prepared; store.prepared = null; return json(card) }
      if (path === '/functions/v1/ai-gateway') {
        const { job, input } = req.postDataJSON()
        store.asked.push(job)
        if (store.refuse) return json({ error: store.refuse }, 429)
        expect(findJob(job)!.read(input)).not.toBeNull()
        store.beforeAnswer()
        return json({ answer: await sampleAnswer(job) })
      }
      if (path === '/rest/v1/stilla_workspaces') {
        if (req.method() === 'PATCH') {
          if (store.failSaves > 0) { store.failSaves--; return json({ message: 'Broken' }, 500) }
          if (url.searchParams.get('revision') !== `eq.${store.row.revision}`) return json([])
          store.row = req.postDataJSON()
        }
        return json([store.row])
      }
      return json({ code: 'unexpected' }, 400)
    })
    await page.goto('/stilla')
    return store
  }
  const lastMail = (store: Store) => store.row.workspace.penpal!.mail.at(-1)!

  test('밤에 써 둔 엽서가 있으면 새로 쓰지 않고, 여는 것만으로는 저장하지 않는다', async ({ page }) => {
    const store = await cloud(page)
    const box = page.getByRole('button', { name: '오늘의 엽서 꺼내기' })
    await expect(box).toBeVisible()
    expect(store.row.revision).toBe('r0')
    store.prepared = { ...await sampleAnswer<object>('stilla-postcard'), text: ['夜に書いた葉書です。'], mine: [], gloss: [] }
    await box.click()
    await expect(page.getByText('夜に書いた葉書です。')).toBeVisible()
    expect(store.asked).toEqual([])
    expect(store.row.workspace.penpal!.mail).toHaveLength(3)
  })

  test('한도를 알리고, 저장만 실패하면 같은 글을 다시 저장하고, 다른 기기의 기록을 덮지 않는다', async ({ page }) => {
    const store = await cloud(page)
    const box = page.getByRole('button', { name: '오늘의 엽서 꺼내기' })
    store.refuse = 'daily-limit'
    await box.click()
    await expect(page.getByText('오늘 부탁할 수 있는 횟수를 다 썼어요', { exact: false })).toBeVisible()

    // The answer arrived and was paid for; only the save failed.
    store.refuse = ''
    store.failSaves = 1
    await box.click()
    await expect(page.getByText('글은 도착했는데 저장하지 못했어요', { exact: false })).toBeVisible()
    expect(store.asked).toHaveLength(2)
    await box.click()
    await page.getByRole('button', { name: '다 읽었어요' }).click()
    expect(store.asked).toHaveLength(2)

    // A word is added on another device while the friend writes.
    await page.getByRole('button', { name: '답장 쓰기' }).click()
    await page.getByRole('textbox', { name: '미나토에게' }).fill('静かです。')
    store.beforeAnswer = () => {
      store.beforeAnswer = () => {}
      store.row = { revision: 'other-device', workspace: { ...store.row.workspace, words: [...store.row.workspace.words, { id: 'other', language: '일본어', text: '海', meaning: '바다' }] } }
    }
    await page.getByRole('button', { name: '보내기' }).click()
    await expect(page.getByRole('region', { name: '미나토의 편지' })).toBeVisible()
    await expect.poll(() => Boolean(lastMail(store).reply?.letter && lastMail(store).reply?.correction)).toBe(true)
    expect(store.row.workspace.words.at(-1)!.text).toBe('海')
    expect(lastMail(store).reply!.text).toBe('静かです。')
    expect(store.asked.slice(2).sort()).toEqual(['stilla-correct', 'stilla-letter'])
  })

  test('편지를 못 받아도 답장은 남고 다시 받을 수 있다', async ({ page }) => {
    const store = await cloud(page)
    await page.getByRole('button', { name: '오늘의 엽서 꺼내기' }).click()
    await page.getByRole('button', { name: '다 읽었어요' }).click()
    await page.getByRole('button', { name: '답장 쓰기' }).click()
    await page.getByRole('textbox', { name: '미나토에게' }).fill('静かです。')
    store.refuse = 'monthly-limit'
    await page.getByRole('button', { name: '보내기' }).click()
    await expect(page.getByText('이번 달 AI 예산을 다 썼어요', { exact: false })).toBeVisible()
    store.refuse = ''
    await page.reload()
    await expect(page.getByRole('region', { name: '내 답장' })).toContainText('静かです。')
    await page.getByRole('button', { name: '답 다시 받기' }).click()
    await expect(page.getByRole('region', { name: '미나토의 편지' })).toBeVisible()
  })
})
