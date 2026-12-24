import { expect, test, type Page } from '@playwright/test'
import { safeReturnPath, parseAccess } from '../src/shared/auth/access'
import { openSwitcher } from './helpers/shell'
import { seoulDay } from '../supabase/functions/_shared/daily-dots.ts'

test.use({ baseURL: 'http://127.0.0.1:5176' })
const userId = '22222222-2222-4222-8222-222222222222'
const guestId = '33333333-3333-4333-8333-333333333333'
async function mockAuth(page: Page, options: { signedIn?: boolean; role?: 'owner' | 'member'; approved?: boolean; moduleIds?: string[]; delay?: number } = {}) {
  const user = { id: userId, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: { role: 'owner' } }
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
  const session = { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
  const control = { fail: false, mismatch: false, moduleIds: options.moduleIds ?? ['post-it-learner'], exchanges: 0, verifier: '', approved: options.approved ?? true, members: [{ user_id: guestId, email: 'friend@example.invalid', role: 'member', active: false, module_ids: [] as string[] }],
    requests: [] as { user_id: string; module_id: string; requested_at: string }[], requestsMissing: false,
    // Daily dots from get_activity_days; null means the migration is not applied yet.
    days: null as { day: string; modules: string[] }[] | null }
  const walletControl = { failSave: false, conflict: false }
  let wallet: { revision: string; workspace: unknown } | null = null
  if (options.signedIn !== false) await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), session)
  await page.route('http://127.0.0.1:54329/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'content-type': 'application/json' }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    const json = (value: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(value) })
    if (path === '/auth/v1/user') return json(user)
    if (path === '/auth/v1/token') { control.exchanges++; control.verifier = request.postDataJSON().code_verifier; return json(session) }
    if (path === '/auth/v1/logout') return json({})
    if (path === '/auth/v1/authorize') return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Mock Google login redirect</p>' })
    if (path.endsWith('/get_app_access')) {
      if (options.delay) await new Promise(resolve => setTimeout(resolve, options.delay))
      if (control.fail) return json({ message: 'Unavailable' }, 503)
      return json({ user_id: control.mismatch ? guestId : userId, approved: control.approved, role: control.approved ? options.role ?? 'member' : null, module_ids: control.approved ? control.moduleIds : [] })
    }
    if (path === '/rest/v1/meta_wallet_workspaces') {
      if (!control.approved || !control.moduleIds.includes('meta-wallet')) return json({ message: 'Forbidden' }, 403)
      if (request.method() === 'POST' || request.method() === 'PATCH') {
        if (walletControl.failSave) return json({ message: 'Unavailable' }, 503)
        if (walletControl.conflict && wallet) {
          wallet = { ...wallet, revision: 'another-device' }
          walletControl.conflict = false
        }
        if (request.method() === 'PATCH' && new URL(request.url()).searchParams.get('revision') !== `eq.${wallet?.revision}`) return json([])
        wallet = request.postDataJSON()
      }
      return json(wallet ? [wallet] : [])
    }
    if (path === '/rest/v1/app_access_requests') {
      if (control.requestsMissing) return json({ code: 'PGRST205', message: 'Could not find the table' }, 404)
      return json(control.requests.filter(item => item.user_id === userId).map(item => ({ module_id: item.module_id })))
    }
    if (path.endsWith('/request_module_access')) {
      const target = request.postDataJSON().target_module
      if (!control.requests.some(item => item.user_id === userId && item.module_id === target)) control.requests.push({ user_id: userId, module_id: target, requested_at: '2026-12-22T03:00:00Z' })
      return json(null)
    }
    if (path.endsWith('/cancel_module_access_request')) {
      const target = request.postDataJSON().target_module
      control.requests = control.requests.filter(item => !(item.user_id === userId && item.module_id === target))
      return json(null)
    }
    if (path.endsWith('/admin_list_access_requests')) {
      if (control.requestsMissing) return json({ code: 'PGRST202', message: 'Could not find the function' }, 404)
      return json(control.requests.map(item => {
        const member = control.members.find(row => row.user_id === item.user_id)
        return { ...item, email: member?.email ?? '', approved: member?.active ?? false }
      }))
    }
    if (path.endsWith('/admin_dismiss_access_request')) {
      const body = request.postDataJSON()
      control.requests = control.requests.filter(item => !(item.user_id === body.target_user && item.module_id === body.target_module))
      return json(null)
    }
    if (path.endsWith('/get_activity_days')) return control.days ? json(control.days) : json({ code: 'PGRST202', message: 'Could not find the function' }, 404)
    if (path.endsWith('/admin_list_app_members')) return json(control.members)
    if (path.endsWith('/admin_set_app_member')) {
      const body = request.postDataJSON()
      control.members[0].active = body.approved
      if (!body.approved) control.members[0].module_ids = []
      return json(null)
    }
    if (path.endsWith('/admin_set_module_access')) {
      const body = request.postDataJSON()
      control.members[0].module_ids = body.allowed ? [...control.members[0].module_ids, body.target_module] : control.members[0].module_ids.filter(id => id !== body.target_module)
      // Like the database trigger: a grant closes the matching request.
      if (body.allowed) control.requests = control.requests.filter(item => !(item.user_id === body.target_user && item.module_id === body.target_module))
      return json(null)
    }
    return json({ message: 'Unexpected test request' }, 400)
  })
  return Object.assign(control, { wallet: walletControl })
}

test('권한이 있는 사용자는 메타 월렛에 개인 기록을 저장할 수 있다', async ({ page }) => {
  const control = await mockAuth(page, { moduleIds: ['meta-wallet'] })
  await page.goto('/')
  await page.locator('.apps-section').getByRole('link', { name: /메타 월렛/ }).click()
  await expect(page).toHaveURL('/meta-wallet')
  const sheet = await openSwitcher(page)
  await expect(sheet.getByRole('navigation', { name: '내 앱' }).getByRole('link', { name: '메타 월렛' })).toHaveAttribute('aria-current', 'page')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: '왜 계획해서 쓰고 싶나요' })).toBeVisible()
  const hero = page.locator('section[aria-labelledby=left-title]')
  await expect(hero).toContainText('계산 전')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '안내 닫기' }).click()
  await page.getByLabel('메모').fill('저녁 식사')
  await page.getByRole('button', { name: '기록하기' }).click()
  const receipt = page.getByRole('region', { name: '오늘 영수증' })
  await expect(receipt).toContainText('저녁 식사')
  await hero.getByRole('button', { name: '잔액 입력' }).click()
  await page.getByLabel('지금 쓸 수 있는 잔액 (원)').fill('70000')
  await page.getByRole('button', { name: '잔액 확인' }).click()
  await page.getByRole('button', { name: '날짜를 모르겠어요' }).click()
  await page.getByLabel('이 돈으로 생활할 기간 (일)').fill('7')
  await page.getByRole('button', { name: '기간 저장' }).click()
  await expect(hero).toContainText('10,000')
  await page.getByRole('button', { name: '예시로 둘러보기' }).click()
  await expect(hero).toContainText('10,714')
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '기록' }).click()
  const week = page.getByRole('region', { name: '최근 7일 지출' })
  await expect(week.getByText('기록 없음', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '해당 기록 보기' }).click()
  await page.getByRole('button', { name: '다음 주에 비용 잡기' }).click()
  await expect(page.getByLabel('이름', { exact: true })).toHaveValue('배달 비용')
  await page.getByLabel('금액 (원)', { exact: true }).fill('25000')
  await page.getByRole('button', { name: '돈 계획에 반영' }).click()
  await expect(page.locator('summary[aria-label="배달 비용 관리"]')).toBeVisible()
  await page.getByRole('button', { name: '내 지갑으로 돌아가기' }).click()
  await expect(hero).toContainText('10,000')
  await expect(receipt).toContainText('저녁 식사')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.reload()
  await expect(hero).toContainText('10,000')
  await expect(receipt).toContainText('저녁 식사')
  await expect(page.locator('section[aria-labelledby=guide-title]')).toHaveCount(0)
  control.moduleIds = []
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('heading', { name: '이 공간의 이용 권한이 필요합니다.' })).toBeVisible()
  await expect(page.getByRole('link', { name: '메타 월렛' })).toHaveCount(0)
  await expect(page.getByText('저녁 식사')).toHaveCount(0)
})

test('메타 월렛은 http 개발 주소에서도 시작하기와 대출 계좌를 서버에 저장한다', async ({ page }) => {
  await page.addInitScript(() => { delete (Crypto.prototype as { randomUUID?: unknown }).randomUUID })
  await mockAuth(page, { moduleIds: ['meta-wallet'] })
  await page.goto('/meta-wallet')
  const guide = page.locator('section[aria-labelledby=guide-title]')
  await guide.getByLabel('아끼는 이유').fill('대출 먼저 갚기')
  await guide.getByRole('button', { name: '저장하고 다음' }).click()
  await expect(page.locator('#guide-title')).toHaveText('지금 바로 쓸 수 있는 돈은 얼마인가요')
  await guide.getByLabel('지금 잔액 (원)').fill('500000')
  await guide.getByRole('button', { name: '저장하고 다음' }).click()
  await expect(page.locator('#guide-title')).toHaveText('다음 월급은 언제, 얼마 들어오나요')
  await guide.getByRole('button', { name: '안내 닫기' }).click()
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '돈 계획' }).click()
  const tomorrow = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(Date.now() + 86400000))
  await page.getByRole('button', { name: '부채·카드·대출 추가' }).click()
  await page.getByRole('combobox', { name: '종류' }).selectOption('대출')
  await page.getByLabel('부채 이름').fill('생활비 대출')
  await page.getByLabel('남은 부채 (원)').fill('3000000')
  await page.getByLabel('다음 상환액을 생활비 계산에 반영').check()
  await page.getByLabel('다음 상환액 (원)').fill('300000')
  await page.getByRole('button', { name: '계좌 저장' }).click()
  await expect(page.getByRole('alert')).toHaveText('다음 납부일을 채워 주세요')
  await page.getByLabel('다음 납부일').fill(tomorrow)
  await page.getByRole('button', { name: '계좌 저장' }).click()
  await expect(page.getByText('계좌 정보를 저장했어요.')).toBeVisible()
  await page.reload()
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '돈 계획' }).click()
  await expect(page.getByRole('button', { name: '생활비 대출 계좌 수정' })).toBeVisible()
  await expect(page.locator('section[aria-labelledby=dashboard-title]')).toContainText('대출 먼저 갚기')
})

test('메타 월렛은 계좌 잔액과 실제 예정 지출을 구분해 생활비를 계산한다', async ({ page }) => {
  await mockAuth(page, { moduleIds: ['meta-wallet'] })
  await page.goto('/meta-wallet')
  await page.getByRole('button', { name: '예시로 둘러보기' }).click()
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '돈 계획' }).click()
  const tomorrow = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(Date.now() + 86400000))
  await page.getByRole('button', { name: '부채·카드·대출 추가' }).click()
  await page.getByRole('combobox', { name: '종류' }).selectOption('대출')
  await page.getByLabel('부채 이름').fill('생활 대출')
  await page.getByLabel('남은 부채 (원)').fill('2000000')
  await page.getByLabel('다음 상환액을 생활비 계산에 반영').check()
  await page.getByLabel('다음 상환액 (원)').fill('21000')
  await page.getByLabel('다음 납부일').fill(tomorrow)
  await page.getByRole('button', { name: '계좌 저장' }).click()
  await page.getByRole('button', { name: '저축 계좌 추가' }).click()
  await page.getByLabel('계좌 이름').fill('비상금')
  await page.getByLabel('현재 저축액 (원)').fill('250000')
  await page.getByLabel('목표 저축액 (원)').fill('1000000')
  await page.getByLabel('다음 저축 납입을 생활비 계산에 반영').check()
  await page.getByLabel('다음 납입액 (원)').fill('14000')
  await page.getByLabel('다음 납입일').fill(tomorrow)
  await page.getByRole('button', { name: '계좌 저장' }).click()
  await expect(page.getByRole('progressbar', { name: '비상금 목표 달성률' })).toHaveAttribute('value', '25')
  await page.getByRole('button', { name: '필수 지출 추가' }).click()
  await page.getByLabel('이름', { exact: true }).fill('약속 교통비')
  await page.getByLabel('금액 (원)', { exact: true }).fill('7000')
  await page.getByLabel('날짜', { exact: true }).fill(tomorrow)
  await page.getByRole('button', { name: '돈 계획에 반영' }).click()
  await page.locator('summary[aria-label="생활 대출 관리"]').click()
  await page.getByRole('button', { name: '생활 대출 수정', exact: true }).click()
  await page.getByLabel('다음 상환액 (원)').fill('28000')
  await page.getByRole('button', { name: '계좌 저장' }).click()
  await expect(page.locator('summary[aria-label="생활 대출 관리"]')).toHaveCount(1)
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '오늘' }).click()
  const hero = page.locator('section[aria-labelledby=left-title]')
  await expect(hero).toContainText('3,714')
  await expect(hero).toContainText('480,000원')
})

test('메타 월렛은 미처리 납부를 이월하고 확인 잔액에 다시 차감하지 않는다', async ({ page }) => {
  await mockAuth(page, { moduleIds: ['meta-wallet'] })
  await page.goto('/meta-wallet')
  await page.getByRole('button', { name: '예시로 둘러보기' }).click()
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '돈 계획' }).click()
  await page.locator('summary[aria-label="경조사비 관리"]').click()
  await page.getByRole('button', { name: '경조사비 수정' }).click()
  const yesterday = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(Date.now() - 86400000))
  await page.getByLabel('날짜', { exact: true }).fill(yesterday)
  await page.getByLabel('금액 (원)', { exact: true }).fill('320000')
  await page.getByRole('button', { name: '돈 계획에 반영' }).click()
  await expect(page.getByText('특수비 · 미처리', { exact: false })).toBeVisible()
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '오늘' }).click()
  await page.getByRole('button', { name: /부족 예상/ }).click()
  await page.getByRole('button', { name: '경조사비 처리 확인' }).click()
  await page.getByLabel('처리 후 확인한 잔액 (원)').fill('600000')
  await page.getByRole('button', { name: '처리 완료' }).click()
  await expect(page.getByRole('button', { name: '경조사비 처리 확인' })).toHaveCount(0)
  await page.getByText('처리한 입출금', { exact: true }).click()
  await expect(page.getByText(/처리 · 경조사비 320,000원 예정/)).toBeVisible()
  await page.getByText('계획 변경 이력', { exact: true }).click()
  await expect(page.getByText(/경조사비 70,000원 →/)).toBeVisible()
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '오늘' }).click()
  const hero = page.locator('section[aria-labelledby=left-title]')
  await expect(hero).toContainText('37,857')
  await expect(hero).toContainText('600,000원')
})

test('메타 월렛 돈주머니 소계와 저축 반영을 320px에서 확인한다', async ({ page }) => {
  await mockAuth(page, { moduleIds: ['meta-wallet'] })
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/meta-wallet')
  await page.getByRole('button', { name: '예시로 둘러보기' }).click()
  await page.getByRole('button', { name: '돈 계획', exact: true }).click()
  const pockets = page.getByRole('region', { name: '돈주머니' })
  await expect(pockets.getByRole('button', { name: /갚을 돈 200,000원/ })).toBeVisible()
  await expect(pockets.getByRole('button', { name: /써야 할 돈 105,000원/ })).toBeVisible()
  await pockets.getByRole('button', { name: /모을 돈 100,000원/ }).click()
  await pockets.getByRole('button', { name: '저축 추가' }).click()
  await expect(page.getByLabel('항목')).toHaveValue('저축')
  await expect(page.getByRole('heading', { name: '일정 추가' })).toBeFocused()
  await page.getByLabel('이름', { exact: true }).fill('비상금 모으기')
  await page.getByLabel('금액 (원)', { exact: true }).fill('50000')
  await expect(page.getByText('반영 시 오늘 생활비 10,714원 → 3,571원')).toBeVisible()
  await expect(pockets.getByRole('button', { name: /모을 돈 100,000원/ })).toBeVisible()
  await page.getByRole('button', { name: '돈 계획에 반영' }).click()
  await expect(pockets.getByRole('button', { name: /모을 돈 150,000원/ })).toBeVisible()
  await expect(pockets).toHaveText(/오늘 생활비 3,571원/)
  await pockets.getByRole('button', { name: '비상금 모으기 계획 수정' }).click()
  await expect(page.getByLabel('금액 (원)', { exact: true })).toHaveValue('50000')
  await page.getByRole('button', { name: '취소', exact: true }).click()
  await page.getByRole('button', { name: '저축 계좌 추가' }).click()
  await page.getByLabel('계좌 이름').fill('저축 통장')
  await page.getByLabel('현재 저축액 (원)').fill('0')
  await page.getByRole('button', { name: '계좌 저장' }).click()
  await pockets.getByRole('button', { name: '비상금 모으기 계획 수정' }).click()
  await page.getByLabel('계좌 연결 (선택)').selectOption({ label: '저축 통장' })
  await page.getByRole('button', { name: '돈 계획에 반영' }).click()
  await expect(pockets.getByRole('button', { name: /모을 돈 150,000원/ })).toBeVisible()
  await pockets.getByRole('button', { name: '비상금 모으기 계획 수정' }).click()
  await expect(page.getByLabel('다음 납입액 (원)')).toHaveValue('50000')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('메타 월렛은 실패와 충돌 복구 후에도 저장할 입력을 유지한다', async ({ page }) => {
  const control = await mockAuth(page, { moduleIds: ['meta-wallet'] })
  await page.goto('/meta-wallet')
  await page.getByRole('button', { name: '안내 닫기' }).click()
  const amount = page.getByLabel('금액 (원)')
  await amount.fill('1000')
  control.wallet.failSave = true
  await page.getByRole('button', { name: '기록하기' }).click()
  await expect(page.getByRole('alert')).toContainText('입력은 유지됩니다')
  await expect(page.getByText(/1,000원 기록했어요/)).toHaveCount(0)
  await expect(amount).toHaveValue('1000')
  control.wallet.failSave = false
  await page.getByRole('button', { name: '저장 다시 시도' }).click()
  await expect(page.getByText(/1,000원 기록했어요/)).toBeVisible()

  const quick = page.getByRole('form', { name: '직접 기록' })
  await amount.fill('2000')
  control.wallet.conflict = true
  await quick.getByRole('button', { name: '기록하기' }).click()
  await page.getByRole('button', { name: '최신 지갑 불러오기' }).click()
  await expect(amount).toHaveValue('2000')
  await quick.getByRole('button', { name: '기록하기' }).click()
  await expect(page.getByRole('region', { name: '오늘 영수증' })).toContainText('3,000원')
})

test('메타 월렛은 날짜가 바뀌어도 작성 중인 기록의 날짜를 유지한다', async ({ page }) => {
  await mockAuth(page, { moduleIds: ['meta-wallet'] })
  await page.goto('/meta-wallet')
  const date = await page.locator('time').getAttribute('datetime')
  expect(date).toBeTruthy()
  const midnight = new Date(`${date}T15:00:00.000Z`)
  const tomorrow = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(midnight)
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '기록' }).click()
  await page.getByLabel('쓴 돈 (원)').fill('4500')
  await page.clock.setFixedTime(midnight)
  await expect(page.locator('time')).toHaveAttribute('datetime', tomorrow)
  await expect(page.getByLabel('쓴 돈 (원)')).toHaveValue('4500')
  await page.getByRole('button', { name: '기록 추가' }).click()
  await expect(page.getByLabel('날짜', { exact: true })).toHaveValue(date!)
  await expect(page.getByRole('region', { name: /영수증/ })).toContainText('4,500원')
  await page.getByRole('navigation', { name: '메타 월렛 메뉴' }).getByRole('button', { name: '오늘' }).click()
  await expect(page.getByRole('region', { name: '오늘 영수증' })).toHaveCount(0)
})

test('비로그인은 홈에서 보호 모듈을 보지 못하고 직접 주소는 로그인으로 연결된다', async ({ page }, testInfo) => {
  await mockAuth(page, { signedIn: false })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '로그인하고 나의 앱을 확인하세요' })).toBeVisible()
  await expect(page.locator('main a.card:not([href="/meta-wallet"])')).toHaveCount(0)
  await expect(page.locator('main a.card')).toHaveCount(0)
  const sheet = await openSwitcher(page)
  await expect(sheet.getByRole('navigation', { name: '내 앱' })).toHaveCount(0)
  await expect(sheet.getByRole('region', { name: '만드는 기록' })).toHaveCount(0)
  await expect(sheet.getByRole('link', { name: '로그인', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.goto('/meta-wallet')
  await expect(page).toHaveURL('/login?next=%2Fmeta-wallet')
  await page.goto('/post-it-learner')
  await expect(page).toHaveURL('/login?next=%2Fpost-it-learner')
  await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('login-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('login-mobile.png'), fullPage: true })
})

test('승인·모듈 권한·운영자 권한은 사용자 메타데이터와 분리된다', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/')
  await expect(page.locator('.app-grid a.app-tile')).toHaveCount(1)
  await expect(page.locator('.apps-section').getByRole('link', { name: /포스트잇 러너/ })).toBeVisible()
  const appNav = (await openSwitcher(page)).getByRole('navigation', { name: '내 앱' })
  await expect(appNav.getByRole('link')).toHaveText(['포스트잇 러너'])
  await appNav.getByRole('link', { name: '포스트잇 러너' }).click()
  await openSwitcher(page)
  await expect(appNav.getByRole('link', { name: '포스트잇 러너' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('link', { name: /권한 관리/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.goto('/meta-wallet')
  await expect(page.getByRole('heading', { name: '이 공간의 이용 권한이 필요합니다.' })).toBeVisible()
  await page.goto('/execution-tracker/records')
  await expect(page.getByRole('heading', { name: '이 공간의 이용 권한이 필요합니다.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '익스큐셔너', exact: true })).toHaveCount(0)
  await page.goto('/settings/access')
  await expect(page.getByRole('heading', { name: '이 공간의 이용 권한이 필요합니다.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '사용자와 모듈 권한' })).toHaveCount(0)
})

test('승인 대기, 권한 조회 실패와 계정 불일치는 차단 상태를 유지한다', async ({ page }) => {
  const control = await mockAuth(page, { approved: false })
  await page.goto('/post-it-learner')
  await expect(page.getByText(/운영자가 권한 관리 화면에서 계정을 확인하고 승인할 수 있습니다/)).toBeVisible()
  control.approved = true; control.fail = true
  await page.getByRole('button', { name: '권한 다시 확인' }).click()
  await expect(page.getByRole('heading', { name: '접근 권한을 확인하지 못했습니다.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toHaveCount(0)
  control.fail = false; control.mismatch = true
  await page.getByRole('button', { name: '다시 확인', exact: true }).click()
  await expect(page.getByRole('heading', { name: '접근 권한을 확인하지 못했습니다.' })).toBeVisible()
})

test('권한 확인 전에는 콘텐츠가 노출되지 않고 회수 후에는 모듈이 해제된다', async ({ page }) => {
  const control = await mockAuth(page, { delay: 400 })
  const appNav = page.getByRole('dialog', { name: 'MIG DOT' }).getByRole('navigation', { name: '내 앱' })
  await page.goto('/post-it-learner')
  await expect(page.getByRole('status')).toHaveText('접근 권한을 확인하는 중입니다…')
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
  await openSwitcher(page)
  await expect(appNav.getByRole('link')).toHaveText(['포스트잇 러너'])
  await expect(appNav.getByRole('link', { name: '포스트잇 러너' })).toHaveAttribute('aria-current', 'page')
  await page.keyboard.press('Escape')
  control.moduleIds = []
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('heading', { name: '이 공간의 이용 권한이 필요합니다.' })).toBeVisible()
  await openSwitcher(page)
  await expect(appNav).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toHaveCount(0)
})

test('로그아웃은 보호 모듈과 저장된 인증 세션을 제거한다', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/post-it-learner')
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
  await (await openSwitcher(page)).getByRole('button', { name: '로그아웃', exact: true }).click()
  await expect(page).toHaveURL('/login?next=%2Fpost-it-learner')
  await expect(page.getByRole('navigation', { name: '내 앱' })).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('migdot-127-0-0-1-54329-auth'))).toBeNull()
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toHaveCount(0)
})

test('운영자는 승인과 모듈 권한을 서버 RPC로 부여·회수한다', async ({ page }) => {
  const control = await mockAuth(page, { role: 'owner', moduleIds: ['meetings', 'updates', 'documentations', 'post-it-learner', 'execution-tracker'] })
  await page.goto('/settings/access')
  await expect(page.getByRole('heading', { name: '사용자와 모듈 권한' })).toBeVisible()
  await page.getByRole('button', { name: '승인됨', exact: true }).click()
  await expect(page.getByText('조건에 맞는 사용자가 없습니다.')).toBeVisible()
  await page.getByRole('button', { name: '승인 대기 / 중지', exact: true }).click()
  await page.getByRole('searchbox', { name: '사용자 검색' }).fill('missing@example.invalid')
  await expect(page.getByText('조건에 맞는 사용자가 없습니다.')).toBeVisible()
  await page.getByRole('searchbox', { name: '사용자 검색' }).fill('friend@example.invalid')
  await expect(page.getByRole('heading', { name: 'friend@example.invalid' })).toBeVisible()
  await page.getByRole('button', { name: '전체', exact: true }).click()
  const member = page.locator('article').filter({ hasText: 'friend@example.invalid' })
  await member.getByRole('button', { name: '이용 승인', exact: true }).click()
  await expect(member.getByRole('checkbox', { name: '포스트잇 러너', exact: true })).toBeEnabled()
  await member.getByRole('checkbox', { name: '포스트잇 러너', exact: true }).click()
  await expect.poll(() => control.members[0].module_ids).toEqual(['post-it-learner'])
  await expect(member.getByRole('checkbox', { name: '포스트잇 러너', exact: true })).toBeChecked()
  await member.getByRole('button', { name: '이용 승인 취소', exact: true }).click()
  await expect(member.getByRole('checkbox', { name: '포스트잇 러너', exact: true })).toBeDisabled()
  expect(control.members[0].module_ids).toEqual([])
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('PKCE 콜백은 한 번만 교환하고 원래 모듈로 복귀하며 외부 리디렉션을 허용하지 않는다', async ({ page }) => {
  const control = await mockAuth(page, { signedIn: false })
  await page.addInitScript(() => {
    localStorage.setItem('migdot-127-0-0-1-54329-auth-code-verifier', JSON.stringify('wrong-flow-verifier'))
    localStorage.setItem('migdot-127-0-0-1-54329-auth-flow-test-flow-1234-code-verifier', JSON.stringify('correct-flow-verifier'))
  })
  await page.goto('/auth/callback?code=test-code&sb_flow_id=test-flow-1234&next=%2Fpost-it-learner')
  await expect(page).toHaveURL('/post-it-learner')
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
  expect(control.exchanges).toBe(1)
  expect(control.verifier).toBe('correct-flow-verifier')
  await page.goto('/auth/callback?error=access_denied&next=https%3A%2F%2Fevil.invalid')
  await expect(page.getByRole('heading', { name: '로그인을 완료하지 못했습니다.' })).toBeVisible()
  await expect(page).toHaveURL('/auth/callback')
  await expect(page.getByRole('link', { name: '로그인 다시 시작' })).toHaveAttribute('href', '/login?next=%2F')
})

test('배포 빌드는 설정이 없어도 로컬 체험 권한으로 열리지 않는다', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/post-it-learner')
  await expect(page.getByRole('heading', { name: '로그인 설정이 필요합니다.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toHaveCount(0)
  await expect(page.getByText('로컬 개발 체험', { exact: false })).toHaveCount(0)
})

test('리디렉션과 권한 응답 검증', () => {
  for (const value of ['https://evil.invalid', '//evil.invalid', '/\\evil.invalid', '/login?next=/login', '/auth/callback', 'javascript:alert(1)']) expect(safeReturnPath(value)).toBe('/')
  expect(safeReturnPath('/execution-tracker/records?date=2026-11-16')).toBe('/execution-tracker/records?date=2026-11-16')
  expect(() => parseAccess({ user_id: guestId, approved: true, role: 'owner', module_ids: ['meetings'] }, userId)).toThrow()
  expect(() => parseAccess({ user_id: userId, approved: false, role: null, module_ids: ['meetings'] }, userId)).toThrow()
})

for (const callbackPath of ['/auth/callback', '/']) {
  test(`Google 로그인은 ${callbackPath} 복귀 후 원래 요청한 화면을 연다`, async ({ page }) => {
    const control = await mockAuth(page, { signedIn: false })
    await page.goto('/login?next=%2Fpost-it-learner')
    await page.getByRole('button', { name: 'Google로 계속하기' }).click()
    await expect(page).toHaveURL(/http:\/\/127\.0\.0\.1:54329\/auth\/v1\/authorize/)
    const request = new URL(page.url())
    expect(request.searchParams.get('provider')).toBe('google')
    expect(request.searchParams.get('code_challenge_method')).toBe('s256')
    expect(request.searchParams.get('code_challenge')).toBeTruthy()
    const redirect = new URL(request.searchParams.get('redirect_to')!)
    expect(redirect.origin).toBe('http://127.0.0.1:5176')
    expect(redirect.pathname).toBe('/auth/callback')
    expect(redirect.search).toBe('')
    redirect.pathname = callbackPath
    redirect.searchParams.set('code', 'test-code')
    await page.goto(redirect.toString())
    await expect(page).toHaveURL('/post-it-learner')
    await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
    expect(control.exchanges).toBe(1)
    expect(control.verifier).toBeTruthy()
    await page.reload()
    await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
  })
}

test('같은 브라우저의 다른 탭도 로그아웃을 수신해 보호 화면을 해제한다', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/post-it-learner')
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
  const peer = await page.context().newPage()
  await mockAuth(peer)
  await peer.goto('http://127.0.0.1:5176/post-it-learner')
  await expect(peer.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
  await (await openSwitcher(page)).getByRole('button', { name: '로그아웃', exact: true }).click()
  await expect(peer).toHaveURL('http://127.0.0.1:5176/login?next=%2Fpost-it-learner')
  await expect(peer.getByRole('heading', { name: '포스트잇 러너', exact: true })).toHaveCount(0)
  await peer.close()
})

test('회원은 앱 둘러보기에서 소개를 읽고 이용 신청을 남기거나 취소한다', async ({ page }, testInfo) => {
  const control = await mockAuth(page)
  await page.goto('/')
  await page.locator('.apps-section').getByRole('link', { name: '앱 둘러보기' }).click()
  await expect(page).toHaveURL('/apps')
  await expect(page.getByRole('heading', { name: '하루를 움직이기' })).toBeVisible()
  await expect(page.getByRole('link', { name: '포스트잇 러너 소개' })).toContainText('사용 중')
  await page.screenshot({ path: testInfo.outputPath('apps-catalog-desktop.png'), fullPage: true })
  await page.getByRole('link', { name: '포스트잇 러너 소개' }).click()
  await expect(page.getByRole('link', { name: '포스트잇 러너 열기' })).toHaveAttribute('href', '/post-it-learner')
  // Retired apps (Habit Ninja, 결심 출격 관제실) are not in the catalog.
  await page.goto('/apps')
  await expect(page.getByRole('link', { name: 'Habit Ninja 소개' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '결심 출격 관제실 소개' })).toHaveCount(0)
  await page.goto('/apps/execution-tracker')
  await page.getByRole('region', { name: '함께 쓰면 좋아요' }).getByRole('link', { name: '골. 키퍼', exact: true }).click()
  await expect(page).toHaveURL('/apps/goal-keeper')
  await expect(page.getByRole('heading', { name: '골. 키퍼', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: '이럴 때 좋아요' }).getByRole('listitem')).toHaveCount(3)
  await expect(page.getByRole('region', { name: '이렇게 시작해요' }).getByRole('listitem')).toHaveCount(3)
  await page.getByRole('button', { name: '이용 신청', exact: true }).click()
  await expect(page.getByText('이용 신청을 남겼어요')).toBeVisible()
  expect(control.requests.map(item => item.module_id)).toEqual(['goal-keeper'])
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('app-intro-mobile.png'), fullPage: true })
  await page.reload()
  await expect(page.getByText('이용 신청을 남겼어요')).toBeVisible()
  await page.goto('/apps')
  await expect(page.getByRole('link', { name: '골. 키퍼 소개' })).toContainText('신청함')
  await page.getByRole('link', { name: '골. 키퍼 소개' }).click()
  await page.getByRole('button', { name: '신청 취소' }).click()
  await expect(page.getByRole('button', { name: '이용 신청', exact: true })).toBeVisible()
  expect(control.requests).toEqual([])
})

test('승인을 기다리는 계정도 앱을 둘러보고 신청할 수 있다', async ({ page }) => {
  const control = await mockAuth(page, { approved: false })
  await page.goto('/')
  await page.getByRole('link', { name: '앱 둘러보고 신청하기' }).first().click()
  await expect(page).toHaveURL('/apps')
  await page.getByRole('link', { name: '1일 1극기 소개' }).click()
  await expect(page.getByText('계정 승인과 함께 확인됩니다.')).toBeVisible()
  await page.getByRole('button', { name: '이용 신청', exact: true }).click()
  await expect(page.getByText('이용 신청을 남겼어요')).toBeVisible()
  expect(control.requests.map(item => item.module_id)).toEqual(['hangjeok'])
})

test('문서 권한이 없어도 앱 소개에서 사용 안내와 처음 5분을 읽는다', async ({ page }, testInfo) => {
  await mockAuth(page, { approved: false })
  await page.goto('/apps/stilla')
  await page.getByRole('link', { name: '사용 안내 보기' }).click()
  await expect(page).toHaveURL('/apps/stilla/guide')
  const guide = page.locator('.guide-page .markdown')
  await expect(guide.getByRole('heading', { name: '스틸라 단어장과 복습 사용 안내', level: 1 })).toBeVisible()
  await expect(guide.getByRole('heading', { name: '처음 5분' })).toBeVisible()
  await expect(page.getByRole('link', { name: '소개와 이용 신청' })).toHaveAttribute('href', '/apps/stilla')
  // A guide links to the other guides it mentions, without going through the 문서 page this account cannot open.
  await page.goto('/apps/post-it-learner/guide')
  await guide.getByRole('link', { name: 'exp=essay' }).click()
  await expect(page).toHaveURL('/apps/exp-essay/guide')
  await expect(guide.getByRole('heading', { name: 'exp=essay 게임 연구 노트 사용 안내', level: 1 })).toBeVisible()
  for (const width of [1440, 400]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/apps/rec-obs/guide')
    await expect(guide.getByRole('heading', { name: '처음 5분' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`app-guide-${width}.png`), fullPage: true })
  }
})

test('운영자는 이용 신청을 허용해 계정 승인과 앱 권한을 한 번에 주고, 거절로 지운다', async ({ page }) => {
  const control = await mockAuth(page, { role: 'owner' })
  control.requests = [{ user_id: guestId, module_id: 'stilla', requested_at: '2026-12-22T03:00:00Z' }, { user_id: guestId, module_id: 'galpi', requested_at: '2026-12-22T04:00:00Z' }]
  await page.goto('/settings/access')
  const panel = page.getByRole('region', { name: /이용 신청/ })
  await expect(panel.getByRole('listitem')).toHaveCount(2)
  await expect(panel.getByRole('listitem').first()).toContainText('승인 대기 계정')
  await panel.getByRole('button', { name: 'friend@example.invalid 스틸라 허용' }).click()
  await expect(panel.getByRole('listitem')).toHaveCount(1)
  expect(control.members[0].active).toBe(true)
  expect(control.members[0].module_ids).toEqual(['stilla'])
  await panel.getByRole('button', { name: 'friend@example.invalid 갈피 거절' }).click()
  await expect(panel.getByText('새 이용 신청이 없습니다.')).toBeVisible()
  expect(control.members[0].module_ids).toEqual(['stilla'])
})

test('신청 마이그레이션 전에는 신청 버튼과 운영자 목록이 준비 중으로 보인다', async ({ page }) => {
  const control = await mockAuth(page, { role: 'owner' })
  control.requestsMissing = true
  await page.goto('/settings/access')
  await expect(page.getByText(/202612220002_app_access_requests\.sql/)).toBeVisible()
  await page.goto('/apps/galpi')
  // The owner opens every app, so look at a member instead.
  const member = await page.context().newPage()
  const memberControl = await mockAuth(member)
  memberControl.requestsMissing = true
  await member.goto('/apps/galpi')
  await expect(member.getByRole('button', { name: '이용 신청 준비 중' })).toBeDisabled()
})

test('하루 점: 기록한 날이 홈과 런처에 보이고, 오늘 쓴 앱마다 이달 그림 조각이 들어온다', async ({ page }, testInfo) => {
  const control = await mockAuth(page, { moduleIds: ['post-it-learner'] })
  const today = seoulDay()
  const before = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
  control.days = [8, 7, 6, 5, 4, 3, 2, 1].map(n => ({ day: before(n), modules: ['post-it-learner'] }))
  await page.goto('/')
  const card = page.getByRole('region', { name: '오늘의 점' })
  await expect(card.getByRole('heading', { name: '8일 연속' })).toBeVisible()
  await expect(card.getByRole('status')).toHaveText('오늘 1분이면 9일째 조각이 들어와요.')
  await expect(card.locator('.token.on')).toHaveCount(1)
  const grid = card.getByRole('img', { name: /^\d+월 눈꽃 연주자, 30조각 중 \d+조각을 모은 그림$/ })
  await expect(grid.locator('.dot-tile')).toHaveCount(36)
  await expect(grid.locator('.dot-tile.fixed')).toHaveCount(6)
  await expect(card.locator('.dot-tile.next')).toHaveCount(1)
  await expect(card.locator('.dot-tile.today')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('dots-home.png'), fullPage: true })

  // Inside an app the gold dot carries the streak; it turns solid once today's cell is filled.
  await page.goto('/post-it-learner')
  const badge = page.locator('.launcher-streak')
  await expect(badge).toHaveText('8')
  await expect(badge).not.toHaveClass(/done/)
  control.days.push({ day: today, modules: ['galpi', 'post-it-learner'] })
  const sheet = await openSwitcher(page)
  await expect(sheet.getByText('9일 연속')).toBeVisible()
  await expect(sheet.getByText('오늘 칸을 채웠어요')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(badge).toHaveClass(/done/)
  await page.goto('/')
  await expect(card.getByRole('status')).toHaveText('오늘 2조각을 모았어요. 다른 앱에 기록하면 한 조각 더 들어와요.')
  await expect(card.locator('.dot-tile.today')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('하루 점: 마이그레이션 전에는 숨고, 승인 전 계정에는 예시 그림만 보인다', async ({ page }) => {
  await mockAuth(page)
  await page.goto('/')
  await expect(page.locator('.today-board, .app-grid').first()).toBeVisible()
  await expect(page.getByRole('region', { name: '오늘의 점' })).toHaveCount(0)
  await expect(page.locator('.launcher-streak')).toHaveCount(0)
  const pending = await page.context().newPage()
  await mockAuth(pending, { approved: false })
  await pending.goto('/')
  await expect(pending.getByRole('figure', { name: '기록할 때마다 한 조각씩 모으는 그림 예시' })).toBeVisible()
  await expect(pending.getByRole('region', { name: '오늘의 점' })).toHaveCount(0)
})

test('하루 점: 한 달에 30조각을 모으면 그림이 완성되고, 지난달 그림은 카드 위 띠에 남는다', async ({ page }) => {
  const control = await mockAuth(page)
  const month = seoulDay().slice(0, 7)
  // Ten days of three apps each, all inside this month (the first ten days, or today and earlier ones).
  const today = Number(seoulDay().slice(8, 10))
  const thisMonth = Array.from({ length: 10 }, (_, i) => ({ day: `${month}-${String(Math.min(i + 1, today)).padStart(2, '0')}`, modules: ['galpi', 'stilla', 'hangjeok'] }))
    .filter((day, i, list) => list.findIndex(other => other.day === day.day) === i)
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7)
  control.days = [{ day: `${last}-03`, modules: ['galpi', 'stilla'] }, { day: `${last}-05`, modules: ['galpi'] }, ...thisMonth]
  const full = thisMonth.length === 10
  await page.goto('/')
  const card = page.getByRole('region', { name: '오늘의 점' })
  if (full) {
    const done = card.getByRole('img', { name: /^\d+월 눈꽃 연주자, 완성한 그림$/ })
    await expect(done.locator('.dot-tile.missing')).toHaveCount(0)
    await expect(done.locator('img')).toHaveCount(0)
    await expect(card.getByText(/· 30\/30조각$/)).toBeVisible()
  } else {
    await expect(card.getByRole('img', { name: /^\d+월 눈꽃 연주자, 30조각 중 \d+조각을 모은 그림$/ })).toBeVisible()
  }
  const album = card.getByRole('list', { name: '지난달까지 모은 그림' })
  await expect(album.getByRole('listitem')).toHaveCount(1)
  await expect(album.getByRole('img', { name: /^\d+월 눈꽃 연주자, 30조각 중 3조각을 모은 그림$/ })).toBeVisible()
})
