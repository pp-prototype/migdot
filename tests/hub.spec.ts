import { expect, test } from '@playwright/test'
import { goHome, openApp, openSwitcher } from './helpers/shell'

const pages = [
  { path: '/meetings', title: '회의록', document: '메인 허브 구성' },
  { path: '/updates', title: '개발업데이트', document: '메인 허브와 문서별 라우팅' },
  { path: '/documentations', title: '문서', document: 'MIG DOT 시작하기' },
]

test('허브와 문서 페이지의 이동·검색·새로고침', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => { errors.push(error.message); console.log('Browser error:', error.message) })
  page.on('console', message => { if (message.type() === 'error') { errors.push(message.text()); console.log('Console:', message.text()) } })
  page.on('requestfailed', request => console.log('Request failed:', request.url(), request.failure()))
  page.on('response', response => { if (response.status() >= 400) console.log('HTTP error:', response.status(), response.url()) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'MIG DOT', exact: true })).toBeVisible()
  // One tile per app the preview can open (same list as the switcher, nothing unpinned yet) and the three record pages.
  const sheet = await openSwitcher(page)
  const appCount = await sheet.getByRole('navigation', { name: '내 앱' }).getByRole('link').count()
  await page.keyboard.press('Escape')
  expect(appCount).toBeGreaterThan(5)
  await expect(page.locator('.app-grid a.app-tile')).toHaveCount(appCount)
  await expect(page.locator('main a.card')).toHaveCount(3)
  await expect(page.locator('.apps-section').getByRole('link', { name: /포스트잇 러너/ })).toBeVisible()
  await expect(page.locator('.recent-list a')).toHaveCount(4)
  await page.screenshot({ path: testInfo.outputPath('hub-desktop.png'), fullPage: true })
  for (const item of pages) {
    await page.locator('main a.card').filter({ hasText: item.title }).click()
    await expect(page).toHaveURL(new RegExp(`${item.path}$`))
    await expect(page.locator('main > h1')).toHaveText(item.title)
    await expect(page.locator('article.markdown h1')).toBeVisible()
    await page.getByRole('button', { name: item.document, exact: true }).click()
    await expect(page.locator('article.markdown h1')).toHaveText(item.document)
    await page.reload()
    await expect(page.locator('article.markdown h1')).toHaveText(item.document)
    await page.screenshot({ path: testInfo.outputPath(`${item.path.slice(1)}-desktop.png`), fullPage: true })
    await page.getByRole('searchbox').fill('존재하지않는문서xyz987')
    await expect(page.getByText('검색 결과가 없습니다.')).toBeVisible()
    await page.getByRole('searchbox').fill(item.document)
    await expect(page.getByRole('button', { name: item.document, exact: true })).toBeVisible()
    await expect(page.locator('article.markdown h1')).toHaveText(item.document)
    await goHome(page)
  }
  for (const item of pages) {
    const sheet = await openSwitcher(page)
    await sheet.getByRole('region', { name: '만드는 기록' }).getByRole('link', { name: item.title, exact: true }).click()
    await expect(page.locator('main > h1')).toHaveText(item.title)
  }
  await page.goto('/unknown-page')
  await expect(page.getByRole('heading', { name: '페이지를 찾을 수 없습니다' })).toBeVisible()
  expect(errors).toEqual([])
})

test('시작하기의 앱 안내에서 관련 문서로 이동한다', async ({ page }) => {
  await page.goto('/documentations?doc=%2Fdocs%2Fdocumentations%2Fmig-dot%2Fgetting-started.md')
  const article = page.locator('article.markdown')
  await article.getByRole('link', { name: '메타 월렛', exact: true }).first().click()
  await expect(article.getByRole('heading', { name: '메타 월렛 생활비와 돈 계획 사용 안내' })).toBeVisible()
  await article.getByRole('link', { name: '메타 월렛 개발·디자인 원칙', exact: true }).click()
  await expect(article.getByRole('heading', { name: '메타 월렛 개발·디자인 원칙', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /개발 문서/ })).toHaveAttribute('aria-pressed', 'true')
})

test('문서는 사용 안내와 개발 문서로 나뉜다', async ({ page }) => {
  await page.goto('/documentations')
  const sets = page.getByRole('navigation', { name: '문서 묶음' })
  const list = page.locator('#document-list')
  await expect(sets.getByRole('button', { name: /사용 안내/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(list.getByRole('button', { name: 'MIG DOT 시작하기', exact: true })).toBeVisible()
  await expect(list.getByRole('button', { name: 'MIG DOT 개발 환경과 배포' })).toHaveCount(0)
  await sets.getByRole('button', { name: /개발 문서/ }).click()
  await expect(page).toHaveURL('/documentations?set=development')
  await list.getByRole('button', { name: 'MIG DOT 개발 환경과 배포' }).click()
  await page.reload()
  await expect(page.locator('article.markdown h1')).toHaveText('MIG DOT 개발 환경과 배포')
  await expect(list.getByRole('button', { name: 'MIG DOT 시작하기', exact: true })).toHaveCount(0)
  await page.locator('article.markdown').getByRole('link', { name: 'MIG DOT 시작하기' }).click()
  await expect(sets.getByRole('button', { name: /사용 안내/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('article.markdown h1')).toHaveText('MIG DOT 시작하기')
  // A link saved before the split still opens the moved developer document.
  await page.goto('/documentations?doc=%2Fdocs%2Fdocumentations%2Fmeta-wallet%2Fprinciples.md')
  await expect(page.locator('article.markdown h1')).toHaveText('메타 월렛 개발·디자인 원칙')
  await expect(sets.getByRole('button', { name: /개발 문서/ })).toHaveAttribute('aria-pressed', 'true')
  await sets.getByRole('button', { name: /사용 안내/ }).click()
  // Every user guide starts with its first five minutes.
  for (const name of ['스틸라 단어장과 복습 사용 안내', '갈피 장소 모으기와 우리 갈피 사용 안내', '웨어 앤 아웃 옷장과 착장 기록 사용 안내']) {
    await list.getByRole('button', { name, exact: true }).click()
    await expect(page.locator('article.markdown h2').first()).toHaveText('처음 5분')
  }
})

test('모바일에서 헤더와 문서가 화면 안에 표시된다', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const item of [{ path: '/', title: '메인' }, ...pages]) {
    await page.goto(item.path)
    await expect(page.getByRole('link', { name: 'MIG DOT 메인' })).toBeInViewport()
    await expect(page.getByRole('button', { name: 'MIG DOT 앱 전환' })).toBeInViewport()
    await expect(page.locator('main h1').first()).toBeVisible()
    if (item.path !== '/') await expect(page.locator('article.markdown h1')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`${item.path === '/' ? 'hub' : item.path.slice(1)}-mobile.png`), fullPage: true })
  }
})


test('최근 기록의 본문 이동과 모바일 문서 목록 접기', async ({ page }) => {
  await page.goto('/')
  const record = page.locator('.recent-list a').first()
  const title = await record.locator('.record-title').innerText()
  await record.click()
  await expect(page.locator('article.markdown h1')).toHaveText(title)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/documentations')
  const toggle = page.getByRole('button', { name: '문서 목록' })
  await expect(page.locator('#document-list')).toBeHidden()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('searchbox').fill('MIG DOT 시작하기')
  await page.getByRole('button', { name: 'MIG DOT 시작하기', exact: true }).click()
  await expect(page.locator('#document-list')).toBeHidden()
  await expect(page.locator('article.markdown h1')).toHaveText('MIG DOT 시작하기')
  await goHome(page)
  await expect(page).toHaveURL('/')
})

test('앱은 전체 화면으로 열리고 금색 점 런처로 앱과 메인을 오간다', async ({ page }) => {
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 600 })
    await page.goto('/')
    const tiles = page.locator('.app-grid a.app-tile')
    let sheet = await openSwitcher(page)
    const links = sheet.getByRole('navigation', { name: '내 앱' }).getByRole('link')
    await expect(links.first()).toBeVisible()
    // The home grid and the switcher list the same apps in the same order until the user edits the home.
    expect(await tiles.evaluateAll(items => items.map(item => item.getAttribute('href')))).toEqual(await links.evaluateAll(items => items.map(item => item.getAttribute('href'))))
    await expect(sheet.getByRole('link', { name: '메타 월렛' })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await links.filter({ hasText: '포스트잇 러너' }).click()
    await expect(page).toHaveURL('/post-it-learner')

    // Inside an app there is no hub header, tab row or footer: only the floating dot at the bottom left.
    await expect(page.locator('.site-header')).toHaveCount(0)
    await expect(page.locator('footer')).toHaveCount(0)
    const dot = page.getByRole('button', { name: 'MIG DOT 앱 전환' })
    await expect(dot).toBeInViewport()
    const box = (await dot.boundingBox())!
    expect(box.x).toBeLessThan(40)
    expect(box.y + box.height).toBeGreaterThan(600 - 80)
    sheet = await openSwitcher(page)
    await expect(sheet.getByRole('link', { name: '포스트잇 러너' })).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await page.keyboard.press('Control+k')
    await expect(sheet).toBeVisible()
    await sheet.getByRole('searchbox', { name: '앱 찾기' }).fill('스틸')
    await expect(sheet.getByRole('navigation', { name: '내 앱' }).getByRole('link')).toHaveText(['스틸라'])
    await sheet.getByRole('searchbox', { name: '앱 찾기' }).press('Enter')
    await expect(page).toHaveURL('/stilla')
    await goHome(page)
    await expect(page.locator('.site-header')).toBeVisible()
  }
})

test('홈에 둘 앱을 고르면 이 기기에 남고, 고르지 않은 앱도 런처에서 열린다', async ({ page }) => {
  await page.goto('/')
  const tiles = page.locator('.app-grid a.app-tile')
  const total = await tiles.count()
  await page.getByRole('button', { name: '편집' }).click()
  const stilla = page.locator('.apps-section').getByRole('button', { name: '스틸라' })
  await expect(stilla).toHaveAttribute('aria-pressed', 'true')
  await stilla.click()
  await expect(stilla).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: '완료' }).click()
  await expect(tiles).toHaveCount(total - 1)
  await expect(page.locator('.apps-section').getByRole('link', { name: '스틸라' })).toHaveCount(0)
  await page.reload()
  await expect(tiles).toHaveCount(total - 1)
  const sheet = await openSwitcher(page)
  await expect(sheet.getByRole('link', { name: '스틸라' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '편집' }).click()
  await page.locator('.apps-section').getByRole('button', { name: '스틸라' }).click()
  await page.getByRole('button', { name: '완료' }).click()
  await expect(tiles).toHaveCount(total)
  await expect(tiles.last()).toHaveAccessibleName('스틸라')
})

test('앱 타일과 탭은 그림 아이콘을 쓰고, 자체 파비콘이 있는 앱은 그것을 지킨다', async ({ page }) => {
  await page.goto('/')
  const tiles = page.locator('.apps-section .app-grid')
  const art = tiles.getByRole('link', { name: '1일 1극기' }).locator('img.app-art')
  await expect(art).toHaveAttribute('src', '/icons/hangjeok-128.png')
  await expect.poll(() => art.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(128)
  for (const [name, id] of [['익스큐셔너 · 실행 트래커', 'execution-tracker'], ['exp=essay', 'exp-essay'], ['REC-OBS', 'rec-obs']]) {
    await expect(tiles.getByRole('link', { name, exact: true }).locator('img.app-art')).toHaveAttribute('src', `/icons/${id}-128.png`)
  }
  await openApp(page, 'REC-OBS')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/icons/rec-obs-64.png')
  // The executioner keeps its own pixel favicon in the tab.
  await openApp(page, '익스큐셔너 · 실행 트래커')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/executioner/favicon.png')
  await goHome(page)
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon-64.png')
})

test('로컬 체험의 오늘의 점: 쉬는 날 하나를 토큰이 메운 연속 기록과 채워지는 이달의 그림', async ({ page }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: '오늘의 점' })
  await expect(card.getByRole('heading', { name: '16일 연속' })).toBeVisible()
  await expect(card.getByLabel('1개 / 최대 2개')).toBeVisible()
  await expect(card.getByText(/^\d+월의 그림 눈꽃 연주자 · \d+\/30조각$/)).toBeVisible()
  await expect(card.getByText(/^이달 남은 날$/)).toBeVisible()
  const album = card.getByRole('list', { name: '지난달까지 모은 그림' })
  expect(await album.getByRole('listitem').count()).toBeGreaterThanOrEqual(3)
  await openApp(page, '스틸라')
  await expect(page.locator('.launcher-streak')).toHaveText('16')
})
