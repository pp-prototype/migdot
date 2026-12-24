import { expect, test } from '@playwright/test'
import { shiftDay, validDay } from '../src/modules/execution-tracker/data'
import { goHome, openSwitcher } from './helpers/shell'

test('좁은 화면에서 넘치지 않고 메인으로 돌아가는 길이 있다', async ({ page }) => {
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    for (const path of ['/execution-tracker', '/execution-tracker/records']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: '익스큐셔너', exact: true, level: 1 })).toHaveCount(1)
      await expect(page.getByRole('navigation', { name: '익스큐셔너 메뉴' }).getByRole('link')).toHaveText(['오늘', '기록', '알림 설정'])
      await expect(page.locator('main')).toHaveCSS('background-color', 'rgb(23, 22, 26)')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  // The app owns the screen: no hub header or tab row, only the gold dot.
  await expect(page.locator('.site-header')).toHaveCount(0)
  await openSwitcher(page)
  await page.keyboard.press('Escape')
  await goHome(page)
  await page.locator('.apps-section').getByRole('link', { name: /포스트잇 러너/ }).click()
  await expect(page.getByRole('heading', { name: '포스트잇 러너', exact: true })).toBeVisible()
})

test('날짜 경계', () => {
  expect(shiftDay('2026-01-01', -1)).toBe('2025-12-31')
  expect(shiftDay('2024-02-28', 1)).toBe('2024-02-29')
  expect(validDay('2026-02-30')).toBe(false)
  expect(validDay('not-a-date')).toBe(false)
})

test('알림 설정은 메인 알림 화면에서 오후 5시를 보여 주고 뒤로 가면 익스큐셔너로 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/execution-tracker')
  await page.getByRole('navigation', { name: '익스큐셔너 메뉴' }).getByRole('link', { name: '알림 설정' }).click()
  await expect(page).toHaveURL('/notifications')
  await expect(page.getByRole('combobox', { name: '익스큐셔너 봉인 전 마감 시' })).toHaveValue('17')
  await expect(page.getByRole('button', { name: '알림 켜기' })).toBeDisabled()
  await page.getByText('홈 화면에 추가하는 방법', { exact: true }).click()
  await expect(page.getByText('iPhone·iPad', { exact: true })).toBeVisible()
  await expect(page.getByText('Android', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.goBack()
  await expect(page).toHaveURL('/execution-tracker')
  await expect(page.getByRole('heading', { name: '익스큐셔너', exact: true, level: 1 })).toBeVisible()
})

test('익스큐셔너에 들어오면 탭 아이콘과 제목이 바뀌고 나가면 돌아온다', async ({ page }) => {
  const icon = page.locator('link[rel="icon"]')
  await page.goto('/')
  await expect(page).toHaveTitle('MIG DOT')
  await expect(icon).toHaveAttribute('href', '/favicon-64.png')
  await page.goto('/execution-tracker/records')
  await expect(page).toHaveTitle('익스큐셔너 · MIG DOT')
  await expect(icon).toHaveAttribute('href', '/executioner/favicon.png')
  expect((await page.request.get('/executioner/favicon.png')).headers()['content-type']).toContain('image/png')
  expect((await page.request.get('/executioner/icon-192.png')).headers()['content-type']).toContain('image/png')
  await page.goto('/habit-ninja')
  await expect(page).toHaveTitle('Habit Ninja · MIG DOT')
  await expect(icon).toHaveAttribute('href', '/icons/habit-ninja-64.png')
  await goHome(page)
  await expect(page).toHaveTitle('MIG DOT')
  await expect(icon).toHaveAttribute('href', '/favicon-64.png')
})
