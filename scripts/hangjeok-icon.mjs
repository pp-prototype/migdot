/* global URL, console */
// Draws 1일 1극기's picture: the trainer's red circle on a gym whiteboard. Run: node scripts/hangjeok-icon.mjs, then node scripts/app-art.mjs
// A painted illustration in the other apps' style can replace art/icons/hangjeok.png (docs/meetings/2026-12-23-app-icon-art.md).
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
  await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#aab3b8"/><stop offset="1" stop-color="#7f8a90"/></linearGradient></defs>
    <path fill="url(#g)" d="M0 0h1024v1024H0z"/><path fill="#fbfcfc" d="M72 72h880v800H72z"/><path fill="#eef3f5" d="M600 72h200L480 872H280z"/>
    <path fill="#8b969c" d="M72 872h880v36H72z"/><path stroke="#1c4fa8" stroke-width="40" d="M620 904h180"/><path stroke="#c42421" stroke-width="40" d="M800 904h24"/>
    <path stroke="#1c4fa8" stroke-width="74" d="M352 486 474 610 690 344"/>
    <path stroke="#c42421" stroke-width="50" d="M262 640C120 420 270 176 540 178s386 206 330 382-262 250-448 206S140 560 214 374 470 104 690 178"/>
  </svg>`)
  writeFileSync(new URL('../art/icons/hangjeok.png', import.meta.url), await page.screenshot())
  console.log('art/icons/hangjeok.png')
} finally {
  await browser.close()
}
