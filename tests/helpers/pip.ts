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

/** Stand-in for the Idle Detection API, already granted. Drive it with `setIdle(page, 'idle')`. */
export async function stubIdle(page: Page) {
  await page.addInitScript(() => {
    type Fake = EventTarget & { userState: string; screenState: string }
    const detectors = new Set<Fake>()
    class FakeIdleDetector extends EventTarget {
      userState = 'active'; screenState = 'unlocked'
      constructor() { super(); detectors.add(this) }
      start() { return Promise.resolve() }
      static requestPermission() { return Promise.resolve('granted') }
    }
    Object.defineProperty(window, 'IdleDetector', { configurable: true, value: FakeIdleDetector })
    const query = navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query = (descriptor: PermissionDescriptor) => descriptor.name === ('idle-detection' as PermissionName)
      ? Promise.resolve(Object.assign(new EventTarget(), { state: 'granted', name: 'idle-detection', onchange: null }) as unknown as PermissionStatus)
      : query(descriptor)
    ;(window as unknown as { __setIdle: (user: string, screen: string) => void }).__setIdle = (user, screen) => {
      for (const detector of detectors) { detector.userState = user; detector.screenState = screen; detector.dispatchEvent(new Event('change')) }
    }
  })
}
export async function setIdle(page: Page, user: 'active' | 'idle', screen: 'locked' | 'unlocked' = 'unlocked') {
  await page.evaluate(([u, s]) => (window as unknown as { __setIdle: (user: string, screen: string) => void }).__setIdle(u, s), [user, screen])
}
