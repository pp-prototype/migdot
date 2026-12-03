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
