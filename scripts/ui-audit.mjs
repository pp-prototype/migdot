// UI audit: captures the hub and every app at desktop and mobile width, measures what can be measured,
// and writes a report the ui-audit skill judges against docs/development/mig-dot/design-criteria.md.
//
//   npm run ui:audit                      start a local-preview server, audit everything
//   npm run ui:audit -- --only galpi,stilla
//   npm run ui:audit -- --base http://127.0.0.1:5173   reuse a running server
//
// Output: temp/ui-audit/<stamp>/ (report.md, report.json, contact-desktop.png, contact-mobile.png, shots/)
/* global process, console, fetch, setTimeout -- Node */
/* global document, getComputedStyle, innerWidth, innerHeight, scrollY, scrollTo -- used inside page.evaluate, which runs in the browser */
import { spawn, execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const arg = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const root = resolve(import.meta.dirname, '..')
const port = 5191
const base = arg('--base') ?? `http://127.0.0.1:${port}`
const only = arg('--only')?.split(',').map(s => s.trim()).filter(Boolean)

const VIEWPORTS = [{ tag: 'desktop', width: 1440, height: 900 }, { tag: 'mobile', width: 400, height: 860 }]

function routes() {
  const source = readFileSync(join(root, 'src/shell/modules.ts'), 'utf8')
  // Retired apps (`retired: true, id: …`) do not match and are left out.
  const apps = [...source.matchAll(/kind: 'app', id: '([^']+)', (?:accessId: '[^']+', )?title: '([^']+)'.*?path: '([^']+)'/g)]
    .map(([, id, title, path]) => ({ id, title: title.split(' · ')[0], path }))
  const all = [{ id: 'hub', title: 'MIG DOT 허브', path: '/' }, { id: 'apps', title: '앱 둘러보기', path: '/apps' }, ...apps]
  return only ? all.filter(r => only.includes(r.id)) : all
}

async function waitFor(url, ms = 60000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 400))
  }
  throw new Error(`server did not start: ${url}`)
}

function startServer() {
  const child = spawn('npx', ['vite', '--mode', 'local-preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: root, shell: true, stdio: 'ignore',
    env: { ...process.env, VITE_SUPABASE_URL: 'https://preview-must-ignore.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_preview_must_ignore', VITE_KAKAO_MAP_APP_KEY: '', KAKAO_REST_API_KEY: '' },
  })
  return () => {
    if (process.platform === 'win32') { try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }) } catch { /* already gone */ } }
    else child.kill('SIGTERM')
  }
}

// Runs in the page. Everything here must be self-contained.
function measure() {
  const vw = innerWidth, vh = innerHeight
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const rgba = color => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255] }
  const transparent = c => c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c)
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b) }
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05) }
  const bgOf = el => {
    for (let n = el; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor
      if (!transparent(c)) { const v = rgba(c); if (v[3] > .5) return v }
    }
    return rgba(getComputedStyle(document.body).backgroundColor)
  }
  const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 }
  const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim()
  const short = t => (t.length > 40 ? t.slice(0, 40) + '…' : t)
  const launcher = document.querySelector('.launcher')
  const inLauncher = el => launcher?.contains(el)
  const all = [...document.querySelectorAll('body *')].filter(el => !inLauncher(el) && !el.closest('dialog:not([open])') && visible(el))
  const texts = all.filter(el => ownText(el).length > 0)

  // Screen-reader-only text is clipped on purpose.
  const srOnly = el => { const r = el.getBoundingClientRect(); return r.width <= 2 || r.height <= 2 || getComputedStyle(el).clip.startsWith('rect(0') }
  const truncated = []
  for (const el of texts) {
    if (srOnly(el)) continue
    const s = getComputedStyle(el)
    const clipped = s.textOverflow === 'ellipsis' || /hidden|clip/.test(s.overflowX)
    if (clipped && el.scrollWidth > el.clientWidth + 1) truncated.push(short(el.textContent.trim()))
  }

  const wrapped = []
  for (const el of texts) {
    // A short label (own text, icons allowed beside it) that breaks onto two lines.
    const t = ownText(el)
    if (t.length < 2 || t.length > 14 || srOnly(el)) continue
    // Only a break inside a word counts ("데 / 님"); a break at a space is the browser doing its job.
    let midWord = false
    for (const node of el.childNodes) {
      if (node.nodeType !== 3 || !node.textContent.trim()) continue
      const text = node.textContent, range = document.createRange()
      let lastTop = null
      for (let i = 0; i < text.length && !midWord; i++) {
        if (/\s/.test(text[i])) continue
        range.setStart(node, i); range.setEnd(node, i + 1)
        const box = range.getClientRects()[0]; if (!box) continue
        const top = Math.round(box.top)
        if (lastTop !== null && top > lastTop + 2 && i > 0 && !/[\s\-·/]/.test(text[i - 1])) midWord = true
        lastTop = top
      }
    }
    if (midWord) wrapped.push(t)
  }

  const lowContrast = []
  for (const el of all.filter(e => e.matches('button, a[role=button], [type=submit]') && !e.disabled && e.getAttribute('aria-disabled') !== 'true')) {
    const t = el.textContent.replace(/\s+/g, ' ').trim(); if (!t) continue
    const s = getComputedStyle(el)
    const fg = rgba(s.color), bg = bgOf(el)
    const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700)
    const ratio = contrast(fg, bg)
    if (ratio < (big ? 3 : 4.5)) lowContrast.push(`${short(t)} (${ratio.toFixed(1)}:1)`)
  }

  const smallText = texts.filter(el => parseFloat(getComputedStyle(el).fontSize) < 12).map(el => short(ownText(el)))
  const capsLabels = texts.filter(el => { const s = getComputedStyle(el); const t = ownText(el); return (s.textTransform === 'uppercase' && parseFloat(s.letterSpacing) > 0) || /^[A-Z][A-Z0-9 ·-]{5,}$/.test(t) }).map(el => short(ownText(el)))

  const notices = texts.filter(el => /체험|예시 데이터/.test(el.textContent) && el.textContent.length < 140 && el.getBoundingClientRect().height < 120)
    .filter((el, _, list) => !list.some(o => o !== el && el.contains(o)))
    .map(el => ({ text: short(el.textContent.replace(/\s+/g, ' ').trim()), y: Math.round(el.getBoundingClientRect().top + scrollY) }))

  const radii = new Set(), fonts = new Set()
  for (const el of all) {
    const s = getComputedStyle(el)
    const box = el.getBoundingClientRect(), raw = s.borderTopLeftRadius
    const r = raw.endsWith('%') ? parseFloat(raw) * box.width / 100 : parseFloat(raw)
    // Pictures (role=img: the dot picture, drawings) are artwork, not UI shape. A small square icon is one shape at
    // several sizes, so it counts as its ratio (30% at 32px and at 56px is the same step).
    if (!(r > 0 && r < 100 && box.width > 24) || el.closest('[role=img]')) continue
    const icon = Math.abs(box.width - box.height) < 1 && box.width <= 64 && r < box.width / 2 - 0.5
    radii.add(icon ? `${Math.round(r / box.width * 20) * 5}%` : Math.round(r))
  }
  for (const el of texts) fonts.add(getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim())

  // First screen in reading order: what kind of block comes first, second, ...
  const kind = el => {
    if (el.matches('h1, h2, [role=heading]')) return '제목'
    if (el.matches('[role=tablist], nav') || (el.matches('[role=tab]'))) return '탭'
    if (/체험|예시 데이터/.test(el.textContent) && el.textContent.length < 140 && ownText(el)) return '안내'
    if (el.matches('img, canvas, svg, video, picture') && el.getBoundingClientRect().width * el.getBoundingClientRect().height > vw * vh * 0.06) return '그림'
    if (el.matches('input, textarea, select')) return '입력'
    if (el.matches('button, a') && !transparent(getComputedStyle(el).backgroundColor) && contrast(rgba(getComputedStyle(el).backgroundColor), bgOf(el.parentElement ?? document.body)) > 1.6) return '주 행동'
    return null
  }
  const seq = []
  for (const el of all) {
    const r = el.getBoundingClientRect(); if (r.top < 0 || r.top > vh) continue
    const k = kind(el); if (!k) continue
    if (k === '탭' && el.closest('[role=tablist], nav') !== el && el.matches('[role=tab]')) continue
    seq.push({ k, top: r.top, left: r.left })
  }
  seq.sort((a, b) => a.top - b.top || a.left - b.left)
  const firstScreen = seq.map(s => s.k).filter((k, i, list) => k !== list[i - 1]).slice(0, 6)

  const body = document.body.innerText
  return {
    overflowX: document.scrollingElement.scrollWidth > vw + 1,
    deadEnd: /ACCESS REQUIRED|이용 권한이 필요|권한이 없/.test(body),
    truncated: [...new Set(truncated)], wrapped: [...new Set(wrapped)], lowContrast: [...new Set(lowContrast)],
    smallText: smallText.length, smallTextSample: [...new Set(smallText)].slice(0, 5), capsLabels: [...new Set(capsLabels)],
    notices, radii: [...radii].sort((a, b) => parseFloat(a) - parseFloat(b)), fonts: [...fonts],
    firstScreen,
    primaryInView: seq.some(s => s.k === '주 행동'),
  }
}

/*
 * B1: what the launcher sits on. The launcher hides while the page scrolls down, so a chance overlap on the first
 * screen goes away with one flick. It stays put on a page that cannot scroll, and it comes back at the end of the
 * page when the reader scrolls up a little, so those two places are the defects. `at` is 'first' or 'end'.
 */
function launcherCheck(at) {
  const launcher = document.querySelector('.launcher')
  if (!launcher) return { scrolls: false, covers: [] }
  const scrolls = document.scrollingElement.scrollHeight > innerHeight + 8
  if (at === 'end') { scrollTo(0, document.scrollingElement.scrollHeight); launcher.style.transition = 'none'; launcher.removeAttribute('data-hidden') }
  const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()
  const r = launcher.getBoundingClientRect()
  const hits = new Set()
  const s = getComputedStyle(launcher)
  if (r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none') {
    for (let x = r.left + 4; x < r.right - 2; x += 8) for (let y = r.top + 4; y < r.bottom - 2; y += 8) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (launcher.contains(el)) continue
        if (el.matches('button, a, input, textarea, select') || ownText(el)) hits.add(el.textContent.replace(/\s+/g, ' ').trim().slice(0, 30) || el.tagName.toLowerCase())
        break
      }
    }
  }
  if (at === 'end') { scrollTo(0, 0); launcher.style.transition = '' }
  return { scrolls, covers: [...hits] }
}

async function main() {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})/, '$1-')
  const out = join(root, 'temp/ui-audit', stamp)
  mkdirSync(join(out, 'shots'), { recursive: true })
  const stop = arg('--base') ? () => {} : startServer()
  const browser = await chromium.launch({ channel: 'chrome' })
  const results = []
  try {
    await waitFor(base)
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
      const page = await context.newPage()
      for (const route of routes()) {
        const errors = []
        const onError = e => errors.push(String(e.message ?? e).split('\n')[0])
        page.on('pageerror', onError)
        await page.goto(base + route.path, { waitUntil: 'networkidle', timeout: 30000 }).catch(e => errors.push(e.message.split('\n')[0]))
        await page.waitForTimeout(700)
        const shot = `shots/${route.id}-${vp.tag}.png`
        await page.screenshot({ path: join(out, shot) })
        const m = await page.evaluate(measure).catch(e => ({ error: e.message }))
        const first = await page.evaluate(launcherCheck, 'first').catch(() => ({ scrolls: false, covers: [] }))
        const end = first.scrolls ? await page.evaluate(launcherCheck, 'end').catch(() => ({ covers: [] })) : { covers: [] }
        m.launcherCovers = first.scrolls ? end.covers : first.covers
        m.launcherFirstOnly = first.scrolls ? first.covers.filter(c => !end.covers.includes(c)) : []
        page.off('pageerror', onError)
        results.push({ ...route, viewport: vp.tag, shot, errors, ...m })
        process.stdout.write(`${vp.tag} ${route.id}\n`)
      }
      await context.close()
    }
    await contactSheets(browser, out, results)
  } finally {
    await browser.close()
    stop()
  }
  writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2))
  writeFileSync(join(out, 'report.md'), report(results, stamp))
  console.log(`\nreport: ${join(out, 'report.md')}`)
}

async function contactSheets(browser, out, results) {
  for (const vp of VIEWPORTS) {
    const items = results.filter(r => r.viewport === vp.tag)
    const cols = vp.tag === 'desktop' ? 4 : 8, w = vp.tag === 'desktop' ? 400 : 200
    const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;padding:16px;background:#222;font:13px sans-serif;color:#eee;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:14px}figure{margin:0}img{width:${w}px;display:block;border:1px solid #444}figcaption{padding:4px 0}</style>` +
      items.map(r => `<figure><img src="${r.shot}"><figcaption>${r.title}</figcaption></figure>`).join('')
    writeFileSync(join(out, `contact-${vp.tag}.html`), html)
    const page = await browser.newPage({ viewport: { width: cols * (w + 14) + 32, height: 400 } })
    await page.goto('file:///' + join(out, `contact-${vp.tag}.html`).replace(/\\/g, '/'))
    await page.waitForLoadState('load')
    await page.screenshot({ path: join(out, `contact-${vp.tag}.png`), fullPage: true })
    await page.close()
  }
}

function report(results, stamp) {
  const lines = [`# UI 점검 자동 측정 ${stamp}`, '', '판정 기준: `docs/development/mig-dot/design-criteria.md`. 이 파일은 측정값이며 판정이 아니다.', '']
  const flag = (r) => [
    r.error && `측정 실패: ${r.error}`,
    r.errors?.length && `페이지 오류 ${r.errors.length}: ${r.errors[0]}`,
    r.deadEnd && '막다른 화면(권한 안내)',
    r.overflowX && '가로 넘침',
    r.truncated?.length && `잘린 글자 ${r.truncated.length}: ${r.truncated.slice(0, 3).join(' / ')}`,
    r.wrapped?.length && `단어 중간 줄바꿈 ${r.wrapped.length}: ${r.wrapped.slice(0, 3).join(' / ')}`,
    r.lowContrast?.length && `버튼 대비 부족 ${r.lowContrast.length}: ${r.lowContrast.slice(0, 3).join(' / ')}`,
    r.launcherCovers?.length && `런처가 가림: ${r.launcherCovers.slice(0, 3).join(' / ')}`,
    r.viewport === 'mobile' && r.primaryInView === false && r.id !== 'hub' && r.id !== 'apps' && '모바일 첫 화면에 주 행동 없음',
  ].filter(Boolean)

  lines.push('## 1. 결함 후보 (자동)', '', '| 화면 | 폭 | 후보 |', '|---|---|---|')
  for (const r of results) { const f = flag(r); if (f.length) lines.push(`| ${r.title} | ${r.viewport} | ${f.join('<br>')} |`) }

  const firstOnly = results.filter(r => r.launcherFirstOnly?.length)
  if (firstOnly.length) {
    lines.push('', '### 관찰: 첫 화면에서만 런처와 겹침', '', '스크롤하면 런처가 숨으므로 결함이 아니다. 핵심 숫자나 주 행동이 늘 그 자리에 오도록 짠 화면이면 판단에 쓴다.', '')
    for (const r of firstOnly) lines.push(`- ${r.title} (${r.viewport}): ${r.launcherFirstOnly.slice(0, 3).join(' / ')}`)
  }

  lines.push('', '## 2. 첫 화면 순서 (데스크톱) — 앞 세 블록이 같은 앱끼리 묶음', '', '앱마다 자율이므로 순서가 같다고 결함은 아니다. 같은 묶음에 많은 앱이 있으면 "템플릿처럼 보임" 판정의 근거로 쓴다. 비교 시트와 함께 본다.', '')
  const groups = {}
  for (const r of results.filter(r => r.viewport === 'desktop' && r.firstScreen && !['hub', 'apps'].includes(r.id)))
    (groups[r.firstScreen.slice(0, 3).join(' → ') || '(감지 없음)'] ??= []).push(`${r.title} (${r.firstScreen.join('→')})`)
  for (const [seq, names] of Object.entries(groups).sort((a, b) => b[1].length - a[1].length)) lines.push(`- **${seq}** ×${names.length} — ${names.join(', ')}`)

  lines.push('', '## 3. 앱 안의 일관성 (데스크톱)', '', '| 화면 | 둥글기 값 | 글꼴 | 작은 글자(<12px) | 영문 대문자 레이블 |', '|---|---|---|---|---|')
  for (const r of results.filter(r => r.viewport === 'desktop' && r.radii)) lines.push(`| ${r.title} | ${r.radii.length}개 (${r.radii.join(', ')}) | ${r.fonts.join(', ')} | ${r.smallText} | ${r.capsLabels.join(' / ') || '-'} |`)

  lines.push('', '## 4. 체험 안내 (데스크톱)', '', '| 화면 | 위치(y) | 문구 |', '|---|---|---|')
  for (const r of results.filter(r => r.viewport === 'desktop' && r.notices)) for (const n of r.notices) lines.push(`| ${r.title} | ${n.y} | ${n.text} |`)

  lines.push('', '## 5. 화면', '', '- 비교 시트: `contact-desktop.png`, `contact-mobile.png`', '- 개별: `shots/<id>-desktop.png`, `shots/<id>-mobile.png`', '')
  return lines.join('\n')
}

main().catch(e => { console.error(e); process.exit(1) })
