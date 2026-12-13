import { expect, test, type Page } from '@playwright/test'
import { passJudgment, removePip, setIdle, stubIdle, stubPip } from './helpers/pip'
import { GROW_CEILING, GROW_PRESSED, formatElapsed, growthProgress, growthShape, nextWatchStep, watchLevel, type WatchAction } from '../src/modules/execution-tracker/watchBehavior'

/** Small deterministic PRNG so behaviour statistics are repeatable. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const MIN = 60_000
const moves: WatchAction[] = ['run', 'jump']
const PEEK = /^peek-(raise|left|center|right|glint)$/

test('집행 창 동작은 같은 동작을 연달아 고르지 않는다', () => {
  const random = mulberry32(1)
  let previous: WatchAction | null = null
  let x = 0.5
  for (let i = 0; i < 2000; i++) {
    const step = nextWatchStep({ elapsedMs: (i % 3) * 30 * MIN, previous, x, random })
    expect(step.action).not.toBe(previous)
    previous = step.action
    x = step.toX
  }
})

test('경과 시간에 따라 단계가 나뉜다', () => {
  expect(watchLevel(0)).toBe(0)
  expect(watchLevel(25 * MIN - 1)).toBe(0)
  expect(watchLevel(25 * MIN)).toBe(1)
  expect(watchLevel(50 * MIN - 1)).toBe(1)
  expect(watchLevel(50 * MIN)).toBe(2)
})

test('경과 시간이 길수록 쉬는 틈이 짧아진다', () => {
  const random = mulberry32(2)
  for (const [elapsedMs, lo, hi] of [[0, 800, 1500], [30 * MIN, 400, 1000], [60 * MIN, 0, 500]]) {
    for (let i = 0; i < 500; i++) {
      const { pauseMs } = nextWatchStep({ elapsedMs, previous: 'polish', x: 0.5, random })
      expect(pauseMs).toBeGreaterThanOrEqual(lo)
      expect(pauseMs).toBeLessThanOrEqual(hi)
    }
  }
})

test('오래 집행할수록 째려보기가 늘어난다', () => {
  const share = (elapsedMs: number) => {
    const random = mulberry32(3)
    let glare = 0
    for (let i = 0; i < 3000; i++) if (nextWatchStep({ elapsedMs, previous: 'run', x: 0.5, random }).action === 'glare') glare++
    return glare / 3000
  }
  expect(share(60 * MIN)).toBeGreaterThan(share(0) * 1.8)
})

test('제자리 동작 뒤에는 절반 이상 위치를 옮긴다', () => {
  const random = mulberry32(4)
  let moved = 0
  for (let i = 0; i < 3000; i++) {
    const x = random()
    const step = nextWatchStep({ elapsedMs: 0, previous: 'polish', x, random })
    if (moves.includes(step.action)) moved++
    if (step.action === 'run') {
      expect(Math.abs(step.toX - x)).toBeGreaterThanOrEqual(0.3)
      expect(step.toX).toBeGreaterThanOrEqual(0.05)
      expect(step.toX).toBeLessThanOrEqual(0.95)
      expect(step.durationMs).toBeCloseTo(Math.abs(step.toX - x) * 2500, 5)
    } else expect(step.toX).toBe(x)
  }
  expect(moved / 3000).toBeGreaterThanOrEqual(0.5)
})

test('이동한 다음에는 제자리 동작을 한다', () => {
  const random = mulberry32(5)
  for (let i = 0; i < 500; i++) {
    expect(moves).not.toContain(nextWatchStep({ elapsedMs: 0, previous: 'run', x: 0.5, random }).action)
    expect(moves).not.toContain(nextWatchStep({ elapsedMs: 0, previous: 'jump', x: 0.5, random }).action)
  }
})

test('제자리 동작의 길이', () => {
  const random = mulberry32(6)
  const ranges: Partial<Record<WatchAction, [number, number]>> = { polish: [2000, 3000], breathe: [1500, 2000], glare: [1500, 2500], ledger: [2000, 3000], stamp: [1500, 1500], jump: [500, 500] }
  for (let i = 0; i < 2000; i++) {
    const step = nextWatchStep({ elapsedMs: 0, previous: i % 2 ? 'run' : 'polish', x: 0.5, random })
    const range = ranges[step.action]
    if (!range) continue
    expect(step.durationMs).toBeGreaterThanOrEqual(range[0])
    expect(step.durationMs).toBeLessThanOrEqual(range[1])
  }
})

test('30분에 걸쳐 자란다', () => {
  expect(growthProgress(0)).toBe(0)
  expect(growthProgress(15 * MIN)).toBe(0.5)
  expect(growthProgress(45 * MIN)).toBe(1)
  expect(growthProgress(-5)).toBe(0)
})

test('천장에 닿을 때까지 고르게 자라고, 그 뒤로는 눌려 납작해지다가 창 너비를 채운다', () => {
  const [w, h] = [220, 170]
  expect(growthShape(0, w, h)).toEqual({ x: 1, y: 1, phase: 0 })
  const ceiling = growthShape(GROW_CEILING - 1e-9, w, h)
  expect(ceiling.x).toBeCloseTo(h / 112, 5)
  expect(ceiling.y).toBeCloseTo(h / 112, 5)
  const squashed = growthShape((GROW_CEILING + GROW_PRESSED) / 2, w, h)
  expect(squashed.phase).toBe(1)
  expect(squashed.x).toBeGreaterThan(squashed.y)
  const full = growthShape(1, w, h)
  expect(full.phase).toBe(2)
  expect(full.x * 108).toBeGreaterThanOrEqual(w)
  for (let p = 0; p <= 1; p += 0.01) {
    const shape = growthShape(p, w, h)
    // The drawn part (112 px of the 126 px sprite) stays within the window until it reaches the ceiling, then stays pressed against it.
    if (p < GROW_CEILING) expect(shape.y * 112).toBeLessThanOrEqual(h + 0.5)
    else expect(shape.y * 112).toBeGreaterThanOrEqual(h - 0.5)
    expect(shape.x).toBeGreaterThanOrEqual(shape.y - 1e-9)
  }
})

test('경과 시간 표시', () => {
  expect(formatElapsed(0)).toBe('00:00:00')
  expect(formatElapsed(3_723_000)).toBe('01:02:03')
  expect(formatElapsed(59_999)).toBe('00:00:59')
  expect(formatElapsed(-5)).toBe('00:00:00')
})

async function addTask(page: Page, title: string) {
  await page.getByRole('button', { name: '과업 등록', exact: true }).first().click()
  const add = page.getByRole('dialog', { name: '작은 과업 하나 등록' })
  await add.getByLabel('과업 이름').fill(title)
  await add.getByRole('button', { name: '과업 등록', exact: true }).click()
  return page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
}
async function startWatched(page: Page, title: string) {
  await page.goto('/execution-tracker')
  await passJudgment(page)
  const task = await addTask(page, title)
  const popup = page.waitForEvent('popup')
  await task.getByRole('button', { name: '시작하기', exact: false }).click()
  const watch = await popup
  await expect(watch.getByText(title, { exact: true })).toBeVisible()
  return { task, watch }
}

test.describe('집행 창 (체험 모드)', () => {
  test.beforeEach(async ({ page }) => { await stubPip(page) })

  test('시작하면 집행 창이 열리고 창에서 완료하면 메인에 반영되고 닫힌다', async ({ page }) => {
    const { task, watch } = await startWatched(page, '보고서 초안 쓰기')
    await expect(watch.getByLabel('집행 시간')).toHaveText(/^00:00:0\d$/)
    await expect(watch.locator('[data-action]')).toHaveCount(1)
    const closed = watch.waitForEvent('close')
    await watch.getByRole('button', { name: '완료', exact: true }).click()
    await expect(watch.getByText('집행 완료', { exact: true })).toBeVisible()
    await closed
    await expect(task.getByText('집행 완료', { exact: true }).first()).toBeVisible()
  })

  test('창에서 멈추면 메인의 실행이 해제되고 창이 닫힌다', async ({ page }) => {
    const { task, watch } = await startWatched(page, '메일 정리')
    await expect(task.getByText('지금 실행하는 일')).toBeVisible()
    const closed = watch.waitForEvent('close')
    await watch.getByRole('button', { name: '멈춤', exact: true }).click()
    await closed
    await expect(task.getByText('지금 실행하는 일')).toHaveCount(0)
  })

  test('창을 직접 닫으면 시간이 멈추고 집행 창 열기로 다시 흐른다', async ({ page }) => {
    await page.context().clock.install()
    const { task, watch } = await startWatched(page, '자료 읽기')
    await page.context().clock.fastForward('05:00')
    await watch.close()
    await expect(task.getByText('지금 실행하는 일')).toBeVisible()
    await expect(task.getByText('집행 창이 닫혀 시간이 멈췄습니다', { exact: false })).toBeVisible()
    await page.context().clock.fastForward('10:00')
    const reopen = page.waitForEvent('popup')
    await task.getByRole('button', { name: '집행 창 열기', exact: true }).click()
    const again = await reopen
    await expect(again.getByText('자료 읽기', { exact: true })).toBeVisible()
    await expect(again.getByLabel('집행 시간')).toHaveText(/^00:05:0\d$/)
    await expect(task.getByText('집행 창이 닫혀 시간이 멈췄습니다', { exact: false })).toHaveCount(0)
    await expect(task.getByRole('button', { name: '집행 창 열기', exact: true })).toHaveCount(0)
  })

  test('자리를 비우면 비운 시각부터 기록을 멈추고 집행관이 돋보기로 날뛴다', async ({ page }, testInfo) => {
    await stubIdle(page)
    await page.context().clock.install()
    const { task, watch } = await startWatched(page, '자리 비움')
    await page.context().clock.fastForward('10:00')
    await expect(watch.locator('[data-action="peek"]')).toHaveCount(0)
    await setIdle(page, 'idle')
    await expect(watch.getByText('자리 비움 · 기록 멈춤')).toBeVisible()
    await expect(watch.getByLabel('집행 시간')).toHaveText(/^00:07:0\d$/)
    await expect(watch.locator('[data-away]')).toHaveCount(1)
    await expect(watch.locator('[data-action="peek"]')).toHaveCount(1)
    await expect(watch.locator('[data-hunt]')).toHaveCount(1)
    await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', PEEK)
    await expect(task.getByText('자리를 비워 시간이 멈췄습니다', { exact: false })).toBeVisible()
    await watch.setViewportSize({ width: 320, height: 220 })
    await page.context().clock.runFor(1500)
    await watch.screenshot({ path: testInfo.outputPath('watch-hunting.png') })
    await page.context().clock.fastForward('20:00')
    await expect(watch.getByLabel('집행 시간')).toHaveText(/^00:07:0\d$/)
    await setIdle(page, 'active')
    await expect(watch.locator('[data-action="calm"]')).toHaveCount(1)
    await expect(watch.getByText('자리 비움 · 기록 멈춤')).toHaveCount(0)
    await expect(task.getByText('자리를 비워 시간이 멈췄습니다', { exact: false })).toHaveCount(0)
    await page.context().clock.runFor(2000)
    await expect(watch.locator('[data-action="peek"], [data-action="calm"]')).toHaveCount(0)
  })

  test('화면이 잠기면 자리 비움이다', async ({ page }) => {
    await stubIdle(page)
    const { watch } = await startWatched(page, '잠금')
    await setIdle(page, 'active', 'locked')
    await expect(watch.getByText('자리 비움 · 기록 멈춤')).toBeVisible()
  })

  test('자리에 있으면 30분이 지나도 돋보기를 들지 않는다', async ({ page }) => {
    await stubIdle(page)
    await page.context().clock.install()
    const { watch } = await startWatched(page, '자리 지킴')
    await page.context().clock.fastForward('31:00')
    await expect(watch.locator('[data-action="peek"]')).toHaveCount(0)
  })

  test('창이 열린 채 다른 과업을 시작하면 창 내용만 바뀐다', async ({ page }) => {
    const { watch } = await startWatched(page, '첫 과업')
    const second = await addTask(page, '둘째 과업')
    let popups = 0
    page.on('popup', () => { popups++ })
    await second.getByRole('button', { name: '시작하기', exact: false }).click()
    await expect(watch.getByText('둘째 과업', { exact: true })).toBeVisible()
    await page.waitForTimeout(500)
    expect(popups).toBe(0)
  })

  test('도장 연출 중에 창을 닫아도 완료한 과업이 창에 되살아나지 않는다', async ({ page }) => {
    const { watch } = await startWatched(page, '첫 집행')
    await watch.getByRole('button', { name: '완료', exact: true }).click()
    await watch.close()
    const second = await addTask(page, '다음 집행')
    const popup = page.waitForEvent('popup')
    await second.getByRole('button', { name: '시작하기', exact: false }).click()
    const next = await popup
    await expect(next.getByText('다음 집행', { exact: true })).toBeVisible()
    const closed = next.waitForEvent('close')
    await second.getByRole('button', { name: '잠시 멈추기', exact: false }).click()
    await closed
  })

  test('도장 연출 중에 다른 과업을 시작하면 창이 그 과업을 계속 보여준다', async ({ page }) => {
    const { watch } = await startWatched(page, '먼저 끝낼 일')
    const second = await addTask(page, '이어서 할 일')
    await watch.getByRole('button', { name: '완료', exact: true }).click()
    await second.getByRole('button', { name: '시작하기', exact: false }).click()
    await expect(watch.getByText('이어서 할 일', { exact: true })).toBeVisible()
    await watch.waitForTimeout(1800)
    expect(watch.isClosed()).toBe(false)
    await expect(watch.getByText('이어서 할 일', { exact: true })).toBeVisible()
  })

  test('90분이 지나면 카드와 집행 창이 계속 집행 중인지 묻고 계속하면 사라진다', async ({ page }, testInfo) => {
    await page.context().clock.install()
    const { task, watch } = await startWatched(page, '오래 걸리는 일')
    await expect(task.getByText('아직 집행 중인가?')).toHaveCount(0)
    await page.context().clock.fastForward('01:30:05')
    await expect(task.getByText('아직 집행 중인가?')).toBeVisible()
    await expect(watch.getByText('아직 집행 중인가?')).toBeVisible()
    await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', 'glare')
    await watch.setViewportSize({ width: 220, height: 170 })
    await watch.screenshot({ path: testInfo.outputPath('watch-asking.png') })
    await watch.getByRole('button', { name: '계속 집행', exact: true }).click()
    await expect(watch.getByText('아직 집행 중인가?')).toHaveCount(0)
    await expect(task.getByText('아직 집행 중인가?')).toHaveCount(0)
    expect(watch.isClosed()).toBe(false)
  })

  test('창 크기에서 캐릭터가 2배 크기로 무대 안에 보인다', async ({ page }) => {
    const { watch } = await startWatched(page, '레이아웃 확인')
    await watch.setViewportSize({ width: 220, height: 170 })
    const stage = await watch.locator('[data-action]').boundingBox()
    const sprite = await watch.locator('img[data-frame]').boundingBox()
    const actions = await watch.getByRole('button', { name: '완료', exact: true }).boundingBox()
    expect(stage!.height).toBeGreaterThanOrEqual(126)
    expect(sprite!.height).toBe(126)
    expect(sprite!.y + sprite!.height).toBeLessThanOrEqual(stage!.y + stage!.height + 0.5)
    expect(actions!.y + actions!.height).toBeLessThanOrEqual(170)
  })

  test('평소에는 캐릭터와 시간만 보이고 마우스를 올리면 제목과 버튼이 나타난다', async ({ page }) => {
    const { watch } = await startWatched(page, '캐릭터만 보기')
    await watch.setViewportSize({ width: 220, height: 170 })
    await expect(watch.locator('[class*="header"]')).toHaveCSS('opacity', '0')
    await expect(watch.locator('[class*="actions"]')).toHaveCSS('opacity', '0')
    await expect(watch.getByLabel('집행 시간')).not.toHaveCSS('opacity', '0')
    await watch.mouse.move(110, 85)
    await expect(watch.locator('[class*="header"]')).toHaveCSS('opacity', '1')
    await expect(watch.locator('[class*="actions"]')).toHaveCSS('opacity', '1')
  })

  test('자리를 비우면 감시하고 다른 동작으로 바뀌지 않는다', async ({ page }) => {
    await stubIdle(page)
    await page.context().clock.install()
    const { watch } = await startWatched(page, '감시 유지')
    await setIdle(page, 'idle')
    await expect(watch.locator('[data-action="peek"]')).toHaveCount(1)
    await expect(watch.locator('img[data-frame]')).toHaveAttribute('src', /peek-[a-z]+\.png$/)
    for (let i = 0; i < 12; i++) {
      await page.context().clock.runFor(250)
      await expect(watch.locator('[data-action]')).toHaveAttribute('data-action', 'peek')
      await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', PEEK)
    }
  })

  test('자리를 비운 채 잡으면 진정했다가 다시 감시한다', async ({ page }) => {
    await stubIdle(page)
    await page.context().clock.install()
    const { watch } = await startWatched(page, '잡기')
    await setIdle(page, 'idle')
    await watch.getByRole('button', { name: '집행관 진정시키기', exact: true }).click()
    await expect(watch.locator('[data-action="calm"]')).toHaveCount(1)
    await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', /^(peek-lower|calm-nod)$/)
    await page.context().clock.runFor(2000)
    await expect(watch.locator('[data-action="peek"]')).toHaveCount(1)
  })

  test('키보드로 진정시킬 수 있다', async ({ page }) => {
    await stubIdle(page)
    const { watch } = await startWatched(page, '키보드 진정')
    await setIdle(page, 'idle')
    const calm = watch.getByRole('button', { name: '집행관 진정시키기', exact: true })
    await calm.focus()
    await watch.keyboard.press('Enter')
    await expect(watch.locator('[data-action="calm"]')).toHaveCount(1)
  })

  test('오른쪽 끝에서 감시해도 집행관 아래쪽을 누르면 버튼이 아니라 집행관을 잡는다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await stubIdle(page)
    const { watch } = await startWatched(page, '버튼 위 집행관')
    await watch.emulateMedia({ reducedMotion: 'reduce' })
    await watch.setViewportSize({ width: 320, height: 220 })
    await setIdle(page, 'idle')
    const actor = watch.locator('[data-pose^="peek"]')
    await actor.evaluate(el => { (el as HTMLElement).style.left = 'calc(100% - 108px)' })
    await watch.mouse.move(160, 110)
    await expect(watch.locator('[class*="actions"]')).toHaveCSS('opacity', '1')
    const calm = watch.getByRole('button', { name: '집행관 진정시키기', exact: true })
    const box = (await calm.boundingBox())!
    for (const [dx, dy] of [[0.5, 0.92], [0.85, 0.92], [0.2, 0.85]]) {
      const hit = await watch.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('aria-label') ?? null,
        [box.x + box.width * dx, box.y + box.height * dy])
      expect(hit, `${dx},${dy}`).toBe('집행관 진정시키기')
    }
  })

  test('넘침 질문 중에 자리를 비우면 시간이 멈추고 감시로 바뀐다', async ({ page }) => {
    await stubIdle(page)
    await page.context().clock.install()
    const { watch } = await startWatched(page, '넘침과 감시')
    await page.context().clock.fastForward('01:30:05')
    await expect(watch.getByText('아직 집행 중인가?')).toBeVisible()
    await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', 'glare')
    await expect(watch.getByRole('button', { name: '집행관 줄이기', exact: true })).toHaveCount(0)
    await setIdle(page, 'idle')
    await expect(watch.getByText('아직 집행 중인가?')).toHaveCount(0)
    await expect(watch.locator('[data-action]')).toHaveAttribute('data-action', 'peek')
  })

  test('움직임 줄이기에서도 감시하고 잡으면 진정한다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await stubIdle(page)
    await page.context().clock.install()
    const { watch } = await startWatched(page, '조용한 감시')
    await watch.emulateMedia({ reducedMotion: 'reduce' })
    await setIdle(page, 'idle')
    for (let i = 0; i < 4; i++) {
      await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', 'peek-center')
      await page.context().clock.runFor(500)
    }
    await expect(watch.locator('[data-hunt]')).toHaveCount(0)
    await watch.getByRole('button', { name: '집행관 진정시키기', exact: true }).click()
    await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', 'calm-nod')
  })

  test('집중하는 동안 자라다가 창에 눌려 납작해지고, 누르면 처음 크기로 돌아온다', async ({ page }, testInfo) => {
    await page.context().clock.install()
    const { watch } = await startWatched(page, '자라는 집행관')
    await watch.setViewportSize({ width: 220, height: 170 })
    const actor = watch.locator('[data-grow]')
    const scale = async () => Number(await actor.evaluate(el => getComputedStyle(el).getPropertyValue('--gx')))
    await expect(actor).toHaveAttribute('data-grow', '0')
    await page.context().clock.fastForward('10:00')
    await expect(actor).toHaveAttribute('data-grow', '0')
    expect(await scale()).toBeGreaterThan(1.1)
    await page.context().clock.fastForward('05:00')
    await expect(actor).toHaveAttribute('data-grow', '1')
    await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', 'glare')
    await page.context().clock.fastForward('10:00')
    await expect(actor).toHaveAttribute('data-grow', '2')
    await page.context().clock.runFor(1500)
    await watch.screenshot({ path: testInfo.outputPath('watch-pressed.png') })
    await watch.mouse.click(110, 100)
    await expect(watch.locator('[data-growth]')).toHaveAttribute('data-growth', '0.00')
    await expect(actor).toHaveAttribute('data-grow', '0')
    await page.context().clock.fastForward('10:00')
    expect(await scale()).toBeGreaterThan(1.1)
  })

  test('자리를 비운 동안은 자라지 않는다', async ({ page }) => {
    await stubIdle(page)
    await page.context().clock.install()
    const { watch } = await startWatched(page, '멈춘 성장')
    await page.context().clock.fastForward('09:00')
    const growth = async () => Number(await watch.locator('[data-growth]').getAttribute('data-growth'))
    await expect.poll(growth).toBeGreaterThanOrEqual(0.29)
    await setIdle(page, 'idle')
    await expect(watch.locator('[data-growth]')).toHaveCount(0)
    await page.context().clock.fastForward('15:00')
    await setIdle(page, 'active')
    await page.context().clock.runFor(2000)
    await expect.poll(growth).toBeLessThanOrEqual(0.32)
  })

  test('과업이 바뀌면 처음 크기부터 다시 자란다', async ({ page }) => {
    await page.context().clock.install()
    const { watch } = await startWatched(page, '첫 성장 과업')
    await page.context().clock.fastForward('20:00')
    await expect(watch.locator('[data-grow]')).toHaveAttribute('data-grow', '1')
    const second = await addTask(page, '둘째 성장 과업')
    await second.getByRole('button', { name: '시작하기', exact: false }).click()
    await expect(watch.getByText('둘째 성장 과업', { exact: true })).toBeVisible()
    await expect(watch.locator('[data-grow]')).toHaveAttribute('data-grow', '0')
  })

  test('창의 타이머는 창 객체의 것을 쓴다', async ({ page }) => {
    const { watch } = await startWatched(page, '긴 집행')
    await page.evaluate(() => {
      const stop = (() => 0) as unknown as typeof window.setTimeout
      window.setTimeout = stop; window.setInterval = stop as unknown as typeof window.setInterval
      window.requestAnimationFrame = () => 0
    })
    const seconds = async () => (await watch.getByLabel('집행 시간').innerText()).split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
    const actions = new Set<string>()
    const before = await seconds()
    for (let i = 0; i < 12; i++) { actions.add(await watch.locator('[data-action]').getAttribute('data-action') ?? ''); await watch.waitForTimeout(250) }
    expect(await seconds() - before).toBeGreaterThanOrEqual(2)
    expect(actions.size).toBeGreaterThanOrEqual(2)
  })

  test('움직임 줄이기면 idle만 보인다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const { watch } = await startWatched(page, '조용한 집행')
    await watch.emulateMedia({ reducedMotion: 'reduce' })
    await expect(watch.locator('[data-reduced]')).toHaveCount(1)
    for (let i = 0; i < 6; i++) { await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', 'idle'); await watch.waitForTimeout(400) }
  })
})

test('PiP를 지원하지 않으면 페이지 구석에 집행 창을 띄우고 화면을 벗어나면 시간이 멈춘다', async ({ page }) => {
  await removePip(page)
  await page.goto('/execution-tracker')
  await passJudgment(page)
  const task = await addTask(page, '창 없는 집행')
  let popups = 0
  page.on('popup', () => { popups++ })
  await task.getByRole('button', { name: '시작하기', exact: false }).click()
  await expect(task.getByText('지금 실행하는 일')).toBeVisible()
  await expect(task.getByRole('button', { name: '집행 창 열기', exact: true })).toHaveCount(0)
  const inline = page.getByRole('region', { name: '집행 창' })
  await expect(inline.getByText('창 없는 집행', { exact: true })).toBeAttached()
  expect(popups).toBe(0)
  const hide = (state: 'hidden' | 'visible') => page.evaluate(value => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
  await hide('hidden')
  await expect(task.getByText('이 화면을 벗어나 시간이 멈췄습니다', { exact: false })).toBeVisible()
  await hide('visible')
  await expect(task.getByText('이 화면을 벗어나 시간이 멈췄습니다', { exact: false })).toHaveCount(0)
  await task.getByRole('button', { name: '잠시 멈추기', exact: false }).click()
  await expect(inline).toHaveCount(0)
})
