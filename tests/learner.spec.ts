import { expect, test, type Page } from '@playwright/test'
import { goHome } from './helpers/shell'

const topicCards = (page: Page) => page.getByRole('link', { name: /보드 열기|책거리 보드/ })
const shelf = (page: Page, name: RegExp) => page.getByRole('region', { name })
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test('예시 보드: 선반, 마지막 장면, 검색, 상세 URL, 뒤로가기', async ({ page }) => {
  const errors: string[] = []
  const cloudRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (request.url().includes('supabase.co')) cloudRequests.push(request.url()) })
  await page.goto('/')
  await page.locator('.apps-section').getByRole('link', { name: /포스트잇 러너/ }).click()
  await expect(page).toHaveURL('/post-it-learner')
  await expect(page.getByText('예시 보드로 둘러보는 중', { exact: false })).toBeVisible()
  const storageBefore = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['붙이는 중 2 · 멈춤 1', '완성한 보드 2'])
  // The quiet memo shows the last scene (service card, item 6); the stalled board comes last.
  const working = shelf(page, /붙이는 중/).getByRole('link')
  await expect(working.first()).toContainText('마지막 포스트잇 · 2일 전')
  await expect(working.first()).toContainText('겨울 장. 얼음을 깨서')
  await expect(working.last()).toContainText('마지막 포스트잇은 18일 전이에요')
  await expect(working.last()).toContainText('멈춘 보드')
  await expect(shelf(page, /완성한 보드/).getByRole('link')).toHaveText([/해냈다.*포케로그 클래식런/, /내려놓음.*기타 독학/])

  await page.getByRole('button', { name: '검색', exact: true }).click()
  await expect(page.getByRole('searchbox', { name: '주제 검색' })).toBeFocused()
  await page.getByRole('searchbox', { name: '주제 검색' }).fill('월든')
  await expect(topicCards(page)).toHaveCount(1)
  await page.getByRole('searchbox', { name: '주제 검색' }).fill('존재하지않음987')
  await expect(page.getByText('일치하는 검색 결과가 없습니다.')).toBeVisible()
  await page.getByRole('searchbox', { name: '주제 검색' }).fill('')

  await page.getByRole('link', { name: /월든.*보드 열기/ }).click()
  await expect(page).toHaveURL(/\/post-it-learner\/topics\/5a1e0000-0000-4000-8000-000000000001$/)
  const board = page.getByRole('list', { name: '포스트잇 보드' })
  await expect(board.getByRole('button')).toHaveCount(5)
  await board.getByRole('button', { name: /호수의 깊이/ }).click()
  const detail = page.getByRole('region', { name: '포스트잇 상세' })
  await expect(detail.getByText('소문보다 재 보는 쪽.', { exact: false })).toBeVisible()
  await page.reload()
  await expect(detail.getByRole('heading', { name: '호수의 깊이' })).toBeVisible()
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await page.getByRole('searchbox', { name: '포스트잇 검색' }).fill('구절')
  await expect(board.getByRole('button')).toHaveCount(3)
  await page.getByRole('link', { name: '주제 목록' }).click()
  await page.goBack()
  await expect(page.getByRole('heading', { name: '『월든』 천천히 읽기' })).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe(storageBefore)
  expect(cloudRequests).toEqual([])
  expect(errors).toEqual([])
  await page.goto('/post-it-learner/topics/missing')
  await expect(page.getByRole('heading', { name: '주제를 찾을 수 없습니다' })).toBeVisible()
  await goHome(page)
  await expect(page.getByRole('heading', { name: 'MIG DOT', exact: true })).toBeVisible()
})

test('멈춘 보드를 닫으면 책거리 보드로 엮이고, 다시 열 수 있다', async ({ page }) => {
  await page.goto('/post-it-learner')
  await page.getByRole('link', { name: /스타듀밸리.*보드 열기/ }).click()
  await expect(page.getByRole('note')).toContainText('마지막 포스트잇은 18일 전이에요.')
  await page.getByRole('button', { name: '여기서 닫기' }).click()
  const dialog = page.getByRole('dialog', { name: '『스타듀밸리 1년차』 닫기' })
  await expect(dialog).toContainText('붙인 포스트잇 5장이 책거리 보드 한 장으로 엮입니다.')
  await dialog.getByRole('radio', { name: /여기까지/ }).check()
  await dialog.getByLabel('한 줄 소감 (선택)').fill('가을 첫날까지 갔다.')
  await dialog.getByRole('button', { name: '책거리 보드로 엮기' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '스타듀밸리 1년차' })).toBeFocused()

  const finished = page.getByRole('region', { name: '스타듀밸리 1년차' })
  await expect(finished.getByText('내려놓음', { exact: true })).toBeVisible()
  await expect(finished.getByText('가을 첫날까지 갔다.')).toBeVisible()
  await expect(finished.locator('dl')).toHaveText(/포스트잇5장붙인 날5일/)
  await expect(finished.getByText('처음 ·', { exact: false })).toBeVisible()
  await expect(finished.getByRole('button')).toHaveCount(5)
  await expect(page.getByRole('button', { name: '새 포스트잇' })).toHaveCount(0)
  await finished.getByRole('button', { name: /#3/ }).click()
  await expect(page.getByRole('region', { name: '포스트잇 상세' })).toContainText('한 번 심으면 계속 열린다')

  // Pasting on a finished board does not open a new post-it.
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    const blob = await new Promise<Blob>(resolve => canvas.toBlob(value => resolve(value!), 'image/png'))
    const data = new DataTransfer()
    data.items.add(new File([blob], 'image.png', { type: 'image/png' }))
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  })
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.getByRole('link', { name: '주제 목록' }).click()
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['붙이는 중 1', '완성한 보드 3'])
  await expect(page.getByRole('link', { name: /스타듀밸리/ })).toContainText('내려놓음')
  await page.getByRole('link', { name: /스타듀밸리.*책거리 보드/ }).click()
  page.once('dialog', confirm => void confirm.accept())
  await page.getByRole('button', { name: '보드 관리' }).click()
  await page.getByRole('button', { name: '다시 열기' }).click()
  await expect(page.getByRole('status')).toHaveText('보드를 다시 열었습니다.')
  await expect(page.getByRole('button', { name: '새 포스트잇' })).toBeVisible()
  await expect(page.getByRole('list', { name: '포스트잇 보드' }).getByRole('button')).toHaveCount(5)
  await expect(page.getByRole('note')).toHaveCount(0)
})

test('모바일에서 선반, 보드, 책거리 보드가 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/post-it-learner')
  await expect(topicCards(page)).toHaveCount(4)
  expect(await noOverflow(page)).toBe(true)
  await page.getByRole('link', { name: /월든.*보드 열기/ }).click()
  await expect(page.getByRole('list', { name: '포스트잇 보드' })).toBeVisible()
  expect(await noOverflow(page)).toBe(true)
  await page.goto('/post-it-learner/topics/5a1e0000-0000-4000-8000-000000000003')
  const finished = page.getByRole('region', { name: '포케로그 클래식런' })
  await expect(finished.getByText('열두 번째 런에서 클리어.', { exact: false })).toBeVisible()
  await expect(finished.locator('dl')).toHaveText(/포스트잇9장/)
  expect(await noOverflow(page)).toBe(true)
  await goHome(page)
  await expect(page).toHaveURL('/')
})

test('개발 미리보기에서 실제 기록 화면을 임시 데이터로 체험한다', async ({ page }) => {
  await page.goto('/post-it-learner')
  await page.getByRole('link', { name: '빈 보드로 시작하기' }).click()
  await expect(page).toHaveURL('/post-it-learner/try')
  await expect(page.getByText(/새로고침하면 초기화됩니다/)).toBeVisible()
  await page.getByRole('button', { name: '새 주제' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('이름').fill('체험 주제')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page).toHaveURL(/\/post-it-learner\/try\/topics\//)
  await page.getByRole('button', { name: '새 포스트잇' }).click()
  await editor.getByLabel('제목').fill('첫 기록')
  await editor.getByLabel('내용').fill('개발 환경에서 남긴 학습 기록')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  const firstNote = page.getByRole('button', { name: /첫 기록/ })
  await expect(firstNote.getByText('#1', { exact: true })).toBeVisible()
  await firstNote.click()
  await expect(page.getByRole('region', { name: '포스트잇 상세' }).getByText('개발 환경에서 남긴 학습 기록')).toBeVisible()
  await page.getByRole('link', { name: '예시 보드 보기' }).click()
  await page.getByRole('link', { name: '빈 보드로 시작하기' }).click()
  const cards = topicCards(page)
  await expect(cards).toHaveText([/체험 주제.*1.*마지막 포스트잇 · 오늘.*첫 기록.*붙이는 중/])
  await expect(cards.getByRole('img', { name: '포스트잇 1장' })).toHaveText('1')

  await page.getByRole('button', { name: '새 주제' }).click()
  await editor.getByLabel('이름').fill('두 번째 주제')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  const backToTopics = page.getByRole('link', { name: '주제 목록' })
  await backToTopics.click()
  await expect(cards).toHaveText([/체험 주제.*1/, /두 번째 주제.*0.*아직 붙인 포스트잇이 없어요/])
  await cards.nth(1).click()
  await page.getByRole('button', { name: '새 포스트잇' }).click()
  await editor.getByLabel('제목').fill('나중에 올린 기록')
  await editor.getByLabel('내용').fill('두 번째 주제에 남긴 기록')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(editor).not.toBeVisible()
  await backToTopics.click()
  await expect(cards).toHaveText([/두 번째 주제.*1/, /체험 주제.*1/])
  await page.reload()
  await expect(page.getByText(/아직 주제가 없습니다/)).toBeVisible()
})

async function pasteImage(page: import('@playwright/test').Page, selector: string) {
  await page.evaluate(async target => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 40
    const context = canvas.getContext('2d')!
    context.fillStyle = '#3a7'
    context.fillRect(0, 0, 64, 40)
    const blob = await new Promise<Blob>(resolve => canvas.toBlob(value => resolve(value!), 'image/png'))
    const data = new DataTransfer()
    data.items.add(new File([blob], 'image.png', { type: 'image/png' }))
    const node = target === 'window' ? document.body : document.querySelector(target)!
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, selector)
}

test('캡처를 보드나 편집창에 붙여넣으면 포스트잇 사진이 된다', async ({ page }) => {
  await page.goto('/post-it-learner/try')
  await page.getByRole('button', { name: '새 주제' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('이름').fill('포케로그')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page).toHaveURL(/\/post-it-learner\/try\/topics\//)

  await pasteImage(page, 'window')
  await expect(editor).toBeVisible()
  await expect(editor.getByRole('heading', { name: '포스트잇 작성' })).toBeVisible()
  await expect(editor.getByRole('img', { name: '등록할 사진 1 미리보기' })).toBeVisible()
  // The capture alone is a post-it; the words can come later.
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(editor).not.toBeVisible()
  const capture = page.getByRole('button', { name: '포스트잇 #1 캡처' })
  await expect(capture.locator('img')).toBeVisible()
  await capture.click()
  await page.getByRole('button', { name: '글 쓰기' }).click()
  await editor.getByLabel('제목').fill('보스 전 회복')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('button', { name: /보스 전 회복/ }).locator('img')).toBeVisible()
  await expect(page.getByRole('region', { name: '포스트잇 상세' }).getByRole('heading', { name: '보스 전 회복' })).toBeVisible()

  await page.getByRole('button', { name: '새 포스트잇' }).click()
  await expect(editor.getByRole('img', { name: '등록할 사진 1 미리보기' })).toHaveCount(0)
  await editor.getByLabel('내용').focus()
  await pasteImage(page, 'dialog textarea')
  await expect(editor.getByRole('img', { name: '등록할 사진 1 미리보기' })).toBeVisible()
  await expect(editor.getByLabel('내용')).toHaveValue('')
  await editor.getByRole('button', { name: '사진 1 제거' }).click()
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(editor.getByRole('alert')).toHaveText('제목, 내용, 사진 중 하나는 있어야 합니다.')
  await editor.getByLabel('내용').fill('한 줄만 붙인다')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('button', { name: '한 줄만 붙인다' })).toBeVisible()
})

/** A noisy picture, the hardest kind to compress. */
async function noisyPng(page: import('@playwright/test').Page, width: number, height: number) {
  const base64 = await page.evaluate(([w, h]) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const context = canvas.getContext('2d')!
    const image = context.createImageData(w, h)
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = Math.random() * 256
      image.data[i + 1] = Math.random() * 256
      image.data[i + 2] = Math.random() * 256
      image.data[i + 3] = 255
    }
    context.putImageData(image, 0, 0)
    return canvas.toDataURL('image/png').split(',')[1]
  }, [width, height])
  return Buffer.from(base64, 'base64')
}

test('사진을 한 번에 여러 장 붙이고 네 장까지만 받는다', async ({ page }) => {
  await page.goto('/post-it-learner/try')
  await page.getByRole('button', { name: '새 주제' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('이름').fill('연속 캡처')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('button', { name: '새 포스트잇' }).click()

  // 2000 x 1700 of noise is over 10 MB as PNG, which used to be refused.
  const big = await noisyPng(page, 2000, 1700)
  expect(big.length).toBeGreaterThan(10 * 1024 * 1024)
  const small = await noisyPng(page, 60, 40)
  const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/png', buffer })
  const picker = editor.getByLabel('사진 (선택, 4장까지)')
  await picker.setInputFiles([file('big.png', big), file('broken.png', Buffer.from('no image')), file('b.png', small)])
  const previews = editor.getByRole('img', { name: /등록할 사진 \d 미리보기/ })
  await expect(editor.getByRole('alert')).toContainText('broken.png')
  await expect(previews).toHaveCount(2)
  const stored = await previews.first().evaluate(async (image: HTMLImageElement) => {
    await image.decode()
    return { bytes: (await (await fetch(image.src)).blob()).size, edge: Math.max(image.naturalWidth, image.naturalHeight) }
  })
  expect(stored.bytes).toBeLessThanOrEqual(300 * 1024)
  expect(stored.edge).toBeLessThanOrEqual(1280)

  await picker.setInputFiles([file('c.png', small), file('d.png', small), file('e.png', small)])
  await expect(editor.getByRole('alert')).toContainText('4장까지라 1장은 빼 두었습니다')
  await expect(previews).toHaveCount(4)
  await expect(picker).toBeDisabled()
  await editor.getByRole('button', { name: '사진 4 제거' }).click()
  await expect(picker).toBeEnabled()
  await editor.getByRole('button', { name: '저장', exact: true }).click()

  const card = page.getByRole('button', { name: '포스트잇 #1 캡처' })
  await expect(card.getByText('+2')).toBeVisible()
  await card.click()
  const detail = page.getByRole('region', { name: '포스트잇 상세' })
  await expect(detail.getByRole('img', { name: /첨부 사진/ })).toHaveCount(3)
  for (const width of [400, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await noOverflow(page)).toBe(true)
  }
})
