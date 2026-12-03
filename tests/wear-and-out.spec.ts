import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const photo = fileURLToPath(new URL('../public/wear-and-out/graphic-tee.webp', import.meta.url))

test('웨어 앤 아웃: 링크 없이 사진 파일만으로 옷을 등록하고 옷장 그리드에서 입혀 본다', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 860 })
  await page.goto('/wear-and-out')
  await expect(page.getByRole('heading', { name: /Wear & Out/ })).toBeVisible()

  const wardrobe = page.getByRole('region', { name: '옷장' })
  await expect(wardrobe.getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
  for (const name of ['그래픽 반팔 티셔츠', '블루 스트레이트 데님', '다크 블레이저', '화이트 스니커즈']) {
    await expect(wardrobe.getByText(name, { exact: true })).toBeVisible()
  }

  await wardrobe.getByRole('button', { name: '+ 옷 추가' }).click()
  const dialog = page.getByRole('dialog', { name: '옷 추가' })
  await dialog.getByLabel('사진 선택').setInputFiles(photo)
  await expect(dialog.getByRole('img', { name: '선택한 사진' })).toBeVisible()
  await dialog.getByLabel('옷 이름').fill('내 검정 티셔츠')
  await dialog.getByRole('button', { name: '저장' }).click()
  await expect(dialog).toBeHidden()

  const myTee = wardrobe.getByRole('button', { name: '내 검정 티셔츠 내 검정 티셔츠' })
  await myTee.click()
  await expect(myTee).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#wear-fitting').getByText('내 검정 티셔츠')).toBeVisible()

  await wardrobe.getByRole('button', { name: '상의' }).click()
  await expect(wardrobe.getByText('블루 스트레이트 데님', { exact: true })).toBeHidden()
  await expect(wardrobe.getByText('내 검정 티셔츠', { exact: true })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('region', { name: '옷장' }).getByText('내 검정 티셔츠', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('웨어 앤 아웃: 사진 없이 저장하면 사진 선택을 안내한다', async ({ page }) => {
  await page.goto('/wear-and-out')
  await page.getByRole('button', { name: '+ 옷 추가' }).click()
  const dialog = page.getByRole('dialog', { name: '옷 추가' })
  await dialog.getByLabel('옷 이름').fill('사진 없는 옷')
  await dialog.getByRole('button', { name: '저장' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('옷 사진을 선택해 주세요.')
})

test('웨어 앤 아웃: 조합을 저장하고, 입은 날을 기준으로 겹치지 않게 고른다', async ({ page }) => {
  await page.goto('/wear-and-out')
  const wardrobe = page.getByRole('region', { name: '옷장' })
  const fitting = page.locator('#wear-fitting')
  const catalog = page.getByRole('region', { name: '카탈로그' })

  await wardrobe.getByRole('button', { name: '그래픽 반팔 티셔츠 그래픽 반팔 티셔츠' }).click()
  await wardrobe.getByRole('button', { name: '블루 스트레이트 데님 블루 스트레이트 데님' }).click()
  await expect(fitting.getByText('아직 입은 적 없는 조합이에요.')).toBeVisible()

  await fitting.getByRole('button', { name: '조합 저장' }).click()
  await expect(fitting.getByRole('button', { name: '저장한 조합' })).toBeDisabled()
  await expect(catalog.getByRole('button', { name: '저장한 조합 1' })).toHaveAttribute('aria-pressed', 'true')
  await expect(catalog.getByText('아직 입지 않은 조합')).toBeVisible()

  await fitting.getByRole('button', { name: '오늘 입었어요' }).click()
  await page.getByRole('dialog', { name: '착용 기록' }).getByRole('button', { name: '기록 저장' }).click()
  await expect(fitting.getByText('이 조합 1회 착용 · 마지막 오늘')).toBeVisible()
  await expect(fitting.getByText('최근 7일 안에 입은 조합이에요. 한두 벌을 바꿔 보세요.')).toBeVisible()
  await expect(catalog.getByRole('button', { name: '착용 기록 1' })).toHaveAttribute('aria-pressed', 'true')

  await catalog.getByRole('button', { name: '저장한 조합 1' }).click()
  await expect(catalog.getByText(/마지막 착용 .* \(오늘\)/)).toBeVisible()

  await wardrobe.getByLabel('정렬').selectOption('rest')
  const names = await wardrobe.locator('article strong').allTextContents()
  expect(names.slice(0, 2).sort()).toEqual(['다크 블레이저', '화이트 스니커즈'])
  await expect(wardrobe.locator('article').filter({ hasText: '다크 블레이저' }).getByText(/아직 안 입음/)).toBeVisible()

  const jacket = wardrobe.locator('article').filter({ hasText: '다크 블레이저' })
  await jacket.getByRole('button', { name: '지난 조합' }).click()
  await expect(jacket.getByRole('button', { name: '지난 조합' })).toHaveAttribute('aria-pressed', 'true')
  await expect(catalog.getByText('이 들어간 조합만 보는 중')).toBeVisible()
  await expect(catalog.getByText('이 옷이 들어간 저장 조합이 없어요.')).toBeVisible()
  await catalog.getByRole('button', { name: '전체 보기' }).click()

  await wardrobe.getByRole('button', { name: '그래픽 반팔 티셔츠 그래픽 반팔 티셔츠' }).click()
  await expect(fitting.getByText('그래픽 반팔 티셔츠')).toBeHidden()
  await catalog.getByRole('button', { name: '입혀보기' }).click()
  await expect(fitting.getByText('그래픽 반팔 티셔츠 · 블루 스트레이트 데님')).toBeVisible()

  await catalog.getByRole('button', { name: '삭제' }).click()
  await catalog.getByRole('button', { name: '삭제 확인' }).click()
  await expect(catalog.getByRole('button', { name: '저장한 조합 0' })).toBeVisible()
  await expect(fitting.getByRole('button', { name: '조합 저장' })).toBeEnabled()
})

test('웨어 앤 아웃: 배경이 있는 옷 사진은 올리자마자 배경을 지우고 옷만 잘라 마네킹에 입힌다', async ({ page }) => {
  await page.goto('/wear-and-out')
  const backdrop = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 400
    canvas.height = 500
    const ctx = canvas.getContext('2d')!
    const gradient = ctx.createLinearGradient(0, 0, 0, 500)
    gradient.addColorStop(0, '#f1f0ec')
    gradient.addColorStop(1, '#dcdad4')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 400, 500)
    ctx.fillStyle = '#853c49'
    ctx.fillRect(100, 100, 200, 250)
    return canvas.toDataURL('image/png').split(',')[1]
  })

  await page.getByRole('button', { name: '+ 옷 추가' }).click()
  const dialog = page.getByRole('dialog', { name: '옷 추가' })
  await dialog.getByLabel('사진 선택').setInputFiles({ name: 'shirt.png', mimeType: 'image/png', buffer: Buffer.from(backdrop, 'base64') })
  const preview = dialog.getByRole('img', { name: '선택한 사진' })
  await expect(preview).toBeVisible()
  const cutout = await preview.evaluate(async (image: HTMLImageElement) => {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    return { width: image.naturalWidth, height: image.naturalHeight, center: ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] }
  })
  expect(cutout).toEqual({ width: 200, height: 250, center: 255 })

  await dialog.getByLabel('옷 이름').fill('버건디 셔츠')
  await dialog.getByRole('button', { name: '저장' }).click()
  await page.getByRole('button', { name: /버건디 셔츠/ }).first().click()
  const mannequin = page.getByRole('button', { name: '마네킹 보기' })
  if (await mannequin.getAttribute('aria-pressed') !== 'true') await mannequin.click()
  await expect(page.locator('#wear-fitting').getByRole('img', { name: '버건디 셔츠' })).toHaveCSS('object-fit', 'contain')
})

test('웨어 앤 아웃: 기본 옷장을 불러오고, 구매 예정인 옷은 입혀 보되 입은 기록은 막는다', async ({ page }) => {
  await page.goto('/wear-and-out')
  const wardrobe = page.getByRole('region', { name: '옷장' })
  await wardrobe.getByRole('button', { name: '기본 옷장 불러오기' }).click()
  await expect(wardrobe.getByRole('button', { name: '기본 옷장 불러오기' })).toBeHidden()
  await expect(wardrobe.getByText('네이비 크루넥 니트', { exact: true })).toBeVisible()

  const wore = page.getByRole('button', { name: '오늘 입었어요' })
  await wardrobe.getByRole('button', { name: '소라색 옥스포드 셔츠 소라색 옥스포드 셔츠' }).click()
  await wardrobe.getByRole('button', { name: '베이지 치노 팬츠 베이지 치노 팬츠' }).click()
  await expect(wore).toBeEnabled()

  await wardrobe.getByRole('button', { name: '네이비 크루넥 니트 네이비 크루넥 니트' }).click()
  await expect(wore).toBeDisabled()
  await expect(page.locator('#wear-fitting')).toContainText('구매 예정인 옷이 있어 입은 기록은 남길 수 없어요(네이비 크루넥 니트)')

  await wardrobe.getByRole('button', { name: '네이비 크루넥 니트 편집' }).click()
  const dialog = page.getByRole('dialog', { name: '옷 편집' })
  await dialog.getByLabel('상태').selectOption('owned')
  await dialog.getByRole('button', { name: '저장' }).click()
  await expect(wore).toBeEnabled()

  await page.reload()
  await expect(page.getByRole('button', { name: '기본 옷장 불러오기' })).toBeHidden()
})

test('웨어 앤 아웃: 상의 아래에 이너 상의를 겹쳐 입히고 조합으로 저장한다', async ({ page }) => {
  await page.goto('/wear-and-out')
  const wardrobe = page.getByRole('region', { name: '옷장' })
  await wardrobe.getByRole('button', { name: '기본 옷장 불러오기' }).click()

  await wardrobe.getByRole('button', { name: '소라색 옥스포드 셔츠 이너로 입기' }).click()
  await wardrobe.getByRole('button', { name: '그레이 맨투맨 그레이 맨투맨' }).click()
  await wardrobe.getByRole('button', { name: '베이지 치노 팬츠 베이지 치노 팬츠' }).click()
  const fitting = page.locator('#wear-fitting')
  await expect(fitting).toContainText('그레이 맨투맨 · 소라색 옥스포드 셔츠 · 베이지 치노 팬츠')
  await expect(fitting.getByText('이너 상의')).toBeVisible()

  await page.getByRole('button', { name: '마네킹 보기' }).click()
  const layers = fitting.locator('img[data-slot]')
  await expect(layers).toHaveCount(3)
  expect(await layers.evaluateAll(images => images.map(image => image.getAttribute('data-slot')))).toEqual(['bottom', 'inner', 'top'])

  await page.getByRole('button', { name: '조합 저장' }).click()
  await wardrobe.getByRole('button', { name: '소라색 옥스포드 셔츠 이너로 입기' }).click()
  await expect(fitting).not.toContainText('소라색 옥스포드 셔츠')
  await page.getByRole('region', { name: '저장한 조합' }).getByRole('button', { name: '입혀보기' }).click()
  await expect(fitting).toContainText('그레이 맨투맨 · 소라색 옥스포드 셔츠 · 베이지 치노 팬츠')
  await expect(page.getByRole('button', { name: '오늘 입었어요' })).toBeEnabled()
})
