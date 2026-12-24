/* global URL, console */
// Draws 목표 설계실's picture: a staircase on a blueprint. Run: node scripts/goal-keeper-icon.mjs, then node scripts/app-art.mjs
// A painted illustration in the other apps' style can replace art/icons/goal-keeper.png (docs/meetings/2026-12-23-app-icon-art.md).
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
  const grid = Array.from({ length: 9 }, (_, i) => `M${(i + 1) * 102.4} 0V1024M0 ${(i + 1) * 102.4}H1024`).join('')
  await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none" stroke="#f1f5ee">
    <path fill="#123a7a" stroke="none" d="M0 0h1024v1024H0z"/><path stroke-width="5" opacity=".2" d="${grid}"/>
    <path stroke-width="22" stroke-dasharray="58 38" d="M150 236h724"/>
    <path stroke-width="64" stroke-linejoin="miter" d="M182 800V640h164V506h164V372h164V236h170"/><path stroke-width="40" d="M130 812h764"/>
  </svg>`)
  writeFileSync(new URL('../art/icons/goal-keeper.png', import.meta.url), await page.screenshot())
  console.log('art/icons/goal-keeper.png')
} finally {
  await browser.close()
}
