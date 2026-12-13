import { expect, test } from '@playwright/test'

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
  // One card per app the preview can open (same list as the app tabs) plus the three record pages.
  const appCount = await page.getByRole('navigation', { name: '내 앱' }).getByRole('link').count()
  expect(appCount).toBeGreaterThan(5)
  await expect(page.locator('main a.card')).toHaveCount(appCount + 3)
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
    await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '메인', exact: true }).click()
  }
  for (const item of pages) {
    await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: item.title, exact: true }).click()
    await expect(page.locator('main > h1')).toHaveText(item.title)
  }
  await page.goto('/unknown-page')
  await expect(page.getByRole('heading', { name: '페이지를 찾을 수 없습니다' })).toBeVisible()
  expect(errors).toEqual([])
})

test('시작하기의 앱 안내에서 관련 문서로 이동한다', async ({ page }) => {
  await page.goto('/documentations?doc=%2Fdocs%2Fdocumentations%2Fmig-dot%2Fgetting-started.md')
  const article = page.locator('article.markdown')
  await article.getByRole('link', { name: '메타 월렛', exact: true }).click()
  await expect(article.getByRole('heading', { name: '메타 월렛 생활비와 돈 계획 사용 안내' })).toBeVisible()
  await article.getByRole('link', { name: '메타 월렛 개발·디자인 원칙', exact: true }).click()
  await expect(article.getByRole('heading', { name: '메타 월렛 개발·디자인 원칙', level: 1 })).toBeVisible()
})

test('모바일에서 모든 메뉴와 문서가 화면 안에 표시된다', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const item of [{ path: '/', title: '메인' }, ...pages]) {
    await page.goto(item.path)
    await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: item.title, exact: true })).toBeVisible()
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
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '메인', exact: true }).click()
  await expect(page).toHaveURL('/')
})

test('앱 탭은 데스크톱과 모바일에서 상단에 고정되고 앱으로 이동한다', async ({ page }) => {
  const appNav = page.getByRole('navigation', { name: '내 앱' })
  const learner = appNav.getByRole('link', { name: '포스트잇 러너' })

  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 600 })
    await page.goto('/')
    const cards = page.locator('.apps-section a.card')
    await expect(cards).toHaveCount(await appNav.getByRole('link').count())
    await expect(page.locator('.apps-section').getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
    await expect(page.locator('.apps-section').getByRole('heading', { name: '메타 월렛', exact: true })).toHaveCount(0)
    await expect(appNav.getByRole('link', { name: 'Habit Ninja' })).toHaveAttribute('href', '/habit-ninja')
    const hrefs = await cards.evaluateAll(links => links.map(link => link.getAttribute('href')))
    await expect.poll(() => appNav.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(hrefs)
    // On narrow screens the tab row scrolls sideways once there are more apps than fit.
    if (width === 1440) for (const link of await appNav.getByRole('link').all()) await expect(link).toBeInViewport()
    else await expect(appNav.getByRole('link').first()).toBeInViewport()

    expect((await appNav.boundingBox())!.y).toBeGreaterThan(0)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(() => appNav.evaluate(nav => nav.getBoundingClientRect().top)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await learner.click()
    await expect(page).toHaveURL('/post-it-learner')
    await expect(learner).toHaveAttribute('aria-current', 'page')
  }
})
