import { expect, type Page } from '@playwright/test'

/* The shell's one navigation: the app switcher sheet, opened from the hub header button or the gold dot in apps. */
export async function openSwitcher(page: Page) {
  const button = page.getByRole('button', { name: 'MIG DOT 앱 전환' })
  // Inside apps the dot steps aside while scrolling down; like a person, scroll up a little to bring it back.
  if (await button.getAttribute('data-hidden') !== null) await page.mouse.wheel(0, -400)
  await expect(button).not.toHaveAttribute('data-hidden')
  await button.click()
  const sheet = page.getByRole('dialog', { name: 'MIG DOT' })
  await expect(sheet).toBeVisible()
  return sheet
}

export async function openApp(page: Page, name: string | RegExp) {
  const sheet = await openSwitcher(page)
  await sheet.getByRole('navigation', { name: '내 앱' }).getByRole('link', { name, exact: typeof name === 'string' }).click()
  await expect(sheet).toHaveCount(0)
}

export async function goHome(page: Page) {
  const sheet = await openSwitcher(page)
  await sheet.getByRole('link', { name: 'MIG DOT 메인' }).click()
  await expect(page).toHaveURL('/')
}
