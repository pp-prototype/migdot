import { expect, test } from '@playwright/test'
import { boardPage, notePosition } from '../src/modules/post-it-learner/board-layout'
import { goHome } from './helpers/shell'

test('학습 미리보기의 홈 진입·검색·상세 URL·뒤로가기', async ({ page }) => {
  const errors: string[] = []
  const cloudRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (request.url().includes('supabase.co')) cloudRequests.push(request.url()) })
  await page.goto('/')
  await page.locator('.apps-section').getByRole('link', { name: /포스트잇 러너/ }).click()
  await expect(page).toHaveURL('/post-it-learner')
  await expect(page.getByText('예시 데이터로 둘러보는 중', { exact: false })).toBeVisible()
  const storageBefore = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  await expect(page.getByRole('link', { name: /보드 열기/ })).toHaveCount(3)
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await expect(page.getByRole('searchbox', { name: '주제 검색' })).toBeFocused()
  await page.getByRole('searchbox', { name: '주제 검색' }).fill('영어')
  await expect(page.getByRole('link', { name: /보드 열기/ })).toHaveCount(1)
  await page.getByRole('searchbox', { name: '주제 검색' }).fill('존재하지않음987')
  await expect(page.getByText('일치하는 주제가 없습니다')).toBeVisible()
  await page.getByRole('searchbox', { name: '주제 검색' }).fill('')
  await page.screenshot({ path: 'docs/previews/learner-desktop.png', fullPage: true })
  await page.getByRole('link', { name: /React 깊이 알아가기.*보드 열기/ }).click()
  await expect(page).toHaveURL('/post-it-learner/topics/react')
  await expect(page.getByRole('region', { name: /코르크 보드/ }).getByRole('button')).toHaveCount(4)
  await page.getByRole('button', { name: /컴포넌트는 작은 레고 블록/ }).click()
  await expect(page.getByRole('dialog', { name: '컴포넌트는 작은 레고 블록' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('dialog', { name: '컴포넌트는 작은 레고 블록' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await page.getByRole('searchbox', { name: '포스트잇 검색' }).fill('상태는 React에게')
  await expect(page.getByRole('region', { name: /코르크 보드/ }).getByRole('button')).toHaveCount(1)
  await page.getByRole('searchbox', { name: '포스트잇 검색' }).fill('존재하지않음987')
  await expect(page.getByText('일치하는 기록이 없습니다')).toBeVisible()
  await page.getByRole('searchbox', { name: '포스트잇 검색' }).fill('')
  await page.screenshot({ path: 'docs/previews/learner-board-desktop.png', fullPage: true })
  await page.getByRole('link', { name: '주제 목록' }).click()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'React 깊이 알아가기' })).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe(storageBefore)
  expect(cloudRequests).toEqual([])
  expect(errors).toEqual([])
  await page.goto('/post-it-learner/topics/missing')
  await expect(page.getByRole('heading', { name: '주제를 찾을 수 없습니다' })).toBeVisible()
  await goHome(page)
  await expect(page.getByRole('heading', { name: 'MIG DOT', exact: true })).toBeVisible()
})

test('모바일 보드와 상세, 공통 메뉴가 유지된다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/post-it-learner')
  await page.setViewportSize({ width: 320, height: 844 })
  await expect(page.getByText('최근 업로드', { exact: false })).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'docs/previews/learner-mobile.png', fullPage: true })
  await page.getByRole('link', { name: /React 깊이 알아가기.*보드 열기/ }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'docs/previews/learner-board-mobile.png', fullPage: true })
  await page.getByRole('button', { name: /컴포넌트는 작은 레고 블록/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: '닫기', exact: true }).click()
  await goHome(page)
  await expect(page).toHaveURL('/')
})

test('이식한 보드 페이지 계산은 기록을 누락하지 않는다', () => {
  const notes = Array.from({ length: 1000 }, (_, id) => id)
  const found: number[] = []
  for (let page = 0; page < 84; page++) {
    const result = boardPage(notes, page)
    expect(result.notes.length).toBeLessThanOrEqual(12)
    found.push(...result.notes)
    for (let i = 0; i < result.notes.length; i++) {
      const position = notePosition(i)
      for (const key of ['--x', '--y', '--mobile-x', '--mobile-y']) {
        expect(position[key]).toBeGreaterThanOrEqual(0)
        expect(position[key]).toBeLessThanOrEqual(1)
      }
    }
  }
  expect(found).toEqual(notes)
  expect(boardPage([], 2)).toEqual({ page: 0, pages: 1, notes: [] })
})

test('개발 미리보기에서 실제 기록 화면을 임시 데이터로 체험한다', async ({ page }) => {
  await page.goto('/post-it-learner')
  await page.getByRole('link', { name: '기록 기능 체험하기' }).click()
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
  await page.getByRole('link', { name: '기록 기능 체험하기' }).click()
  const topicCards = page.getByRole('link', { name: /보드 열기/ })
  await expect(topicCards).toHaveText([/체험 주제.*1.*최근 업로드/])
  await expect(topicCards.getByRole('img', { name: '포스트잇 1장' })).toHaveText('1')
  await expect(topicCards.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/)

  await page.getByRole('button', { name: '새 주제' }).click()
  await editor.getByLabel('이름').fill('두 번째 주제')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  const backToTopics = page.getByRole('link', { name: '주제 목록' })
  await backToTopics.click()
  await expect(topicCards).toHaveText([/체험 주제.*1/, /두 번째 주제.*0.*업로드 없음/])
  await topicCards.nth(1).click()
  await page.getByRole('button', { name: '새 포스트잇' }).click()
  await editor.getByLabel('제목').fill('나중에 올린 기록')
  await editor.getByLabel('내용').fill('두 번째 주제에 남긴 기록')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(editor).not.toBeVisible()
  await backToTopics.click()
  await expect(topicCards).toHaveText([/두 번째 주제.*1/, /체험 주제.*1/])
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
  await expect(editor.getByRole('img', { name: '등록할 사진 미리보기' })).toBeVisible()
  await editor.getByLabel('제목').fill('보스 전 회복')
  await editor.getByLabel('내용').fill('회복 아이템을 남겨 두기')
  await editor.getByRole('button', { name: '저장', exact: true }).click()
  await expect(editor).not.toBeVisible()
  await expect(page.getByRole('button', { name: /보스 전 회복/ }).locator('img')).toBeVisible()

  await page.getByRole('button', { name: '새 포스트잇' }).click()
  await expect(editor.getByRole('img', { name: '등록할 사진 미리보기' })).toHaveCount(0)
  await editor.getByLabel('내용').focus()
  await pasteImage(page, 'dialog textarea')
  await expect(editor.getByRole('img', { name: '등록할 사진 미리보기' })).toBeVisible()
  await expect(editor.getByLabel('내용')).toHaveValue('')
})
