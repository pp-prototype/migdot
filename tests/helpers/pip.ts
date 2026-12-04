import { expect, type Page } from '@playwright/test'

/** Stand-in for Chrome's Document Picture-in-Picture: a same-origin popup Playwright can drive. */
export async function stubPip(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'documentPictureInPicture', {
      configurable: true,
      value: { requestWindow: ({ width, height }: { width: number; height: number }) => Promise.resolve(window.open('', '_blank', `popup,width=${width},height=${height}`)) },
    })
  })
}

/** Preview starts at the judgment gate: send every retrial back to the roster and keep today's sentence. */
export async function passJudgment(page: Page) {
  const judgment = page.getByRole('region', { name: '오늘의 판결' })
  await expect(judgment).toBeVisible()
  while (await judgment.getByRole('button', { name: '명부로', exact: true }).count()) {
    await judgment.getByRole('button', { name: '명부로', exact: true }).click()
  }
  await judgment.getByRole('button', { name: '선고 확정', exact: true }).click()
  await judgment.getByRole('button', { name: '집행 시작', exact: true }).click()
  await expect(judgment).toHaveCount(0)
}

/** Chrome ships Document Picture-in-Picture; remove it to stand in for Safari/Firefox. */
export async function removePip(page: Page) {
  await page.addInitScript(() => { delete (window as { documentPictureInPicture?: unknown }).documentPictureInPicture })
}
