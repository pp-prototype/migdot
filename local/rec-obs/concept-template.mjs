// Draws 1920x1080 layout templates for concept-art generation from the Studio presets.
// Usage: node local/rec-obs/concept-template.mjs [outDir]   (default art/rec-obs/journal/templates)
// Writes <preset>.png (colour zones only, attach to the image generator) and <preset>-labeled.png (for people).
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { CANVAS, PRESETS } from './studio/layout.mjs'

// Zone colours are named in docs/documentations/rec-obs/journal-concept-prompts.md. Change both together.
const COLOR = { background: '#e8d9b5', ui: '#ffffff', scene: '#9fd39a', sticker: '#ff4fd8', keep: '#808080' }

/** Splits a preset into template zones. Rects are [x, y, width, height]. */
function zones(p) {
  const [gx, gy, gw, gh] = p.game
  const [lx, ly, lw, lh] = p.log
  const [cx, cy, cw] = p.chatBox
  const sceneH = Math.round(lh * 0.4)
  const footY = gy + gh + 4
  return {
    keep: [['GAME (keep empty)', p.game], ['CHAT SOURCE', p.chat]],
    ui: [['TOP BAR', p.head], ['BOTTOM BAR', p.foot], ['STATUS WINDOW', [lx, ly, lw, lh - sceneH]], ['CHAT WINDOW', p.chatBox]],
    scene: [['SCENE: mascot + sign', [lx, ly + lh - sceneH, lw, sceneH]]],
    // Stickers may overhang panels and bars, never the game or the chat source.
    sticker: [
      ['STICKER', [0, 0, 200, gy - 4]],
      ['STICKER', [cx + cw - 220, cy - 70, 200, 140]],
      ['STICKER', [gx + gw - 220, footY, 220, CANVAS.height - footY]],
    ],
    event: [['EVENT ONLY (a few seconds)', [gx, gy, gw, 72]]],
  }
}

function html(p, labeled) {
  const z = zones(p)
  const box = (kind, [label, [x, y, w, h]]) => {
    const style = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`
    const text = labeled ? `<span>${label}${kind === 'keep' && label.startsWith('GAME') ? ` ${w}×${h}` : ''}</span>` : ''
    return `<div class="${kind}" style="${style}">${text}</div>`
  }
  const kinds = labeled ? ['ui', 'scene', 'keep', 'event', 'sticker'] : ['ui', 'scene', 'keep', 'sticker']
  return `<!doctype html><style>
    body{margin:0;width:${CANVAS.width}px;height:${CANVAS.height}px;background:${COLOR.background};position:relative;overflow:hidden;font:700 28px sans-serif}
    div{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;box-sizing:border-box}
    .keep{background:${COLOR.keep};color:#fff}
    .ui{background:${COLOR.ui};border:3px solid #7a8ca3;border-radius:8px;color:#4a5a70}
    .scene{background:${COLOR.scene};color:#2f5a2c}
    .sticker{background:${COLOR.sticker}${labeled ? '99' : ''};border-radius:50%;color:#fff;font-size:22px}
    .event{border:4px dashed #ffd23f;align-items:flex-start;padding-top:18px;color:#ffd23f}
  </style>${kinds.flatMap(k => z[k].map(e => box(k, e))).join('')}`
}

const out = resolve(process.argv[2] ?? 'art/rec-obs/journal/templates')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: CANVAS })
  for (const [name, preset] of Object.entries(PRESETS)) {
    for (const labeled of [false, true]) {
      await page.setContent(html(preset, labeled))
      const file = resolve(out, `${name}${labeled ? '-labeled' : ''}.png`)
      await page.screenshot({ path: file })
      console.log(file)
    }
  }
} finally {
  await browser.close()
}
