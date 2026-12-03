import { test } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
const OUT = process.env.SPRITE_OUT!
test('sprite', async ({ page }) => {
  const data = 'data:image/png;base64,' + readFileSync('src/modules/execution-tracker/executioner_sprite.png').toString('base64')
  await page.setContent('<canvas id=c></canvas>')
  const files: Record<string, string> = await page.evaluate(async src => {
    const img = new Image(); img.src = src; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0)
    const src0 = g.getImageData(0, 0, c.width, c.height), d = src0.data, W = c.width
    const names = ['idle', 'question', 'stamp-ready', 'stamp', 'rest', 'emblem']
    const boxes = [[100,62,446,499],[571,93,955,499],[1056,20,1383,499],[119,570,470,993],[571,618,982,966],[1151,668,1354,871]]
    // k-means palette over opaque pixels
    const sample: number[][] = []
    for (let i = 0; i < d.length; i += 4 * 7) if (d[i+3] >= 200) sample.push([d[i], d[i+1], d[i+2]])
    let centers = Array.from({ length: 16 }, (_, k) => sample[Math.floor(k * sample.length / 16)].slice())
    const nearest = (p: number[]) => { let b = 0, bd = 1e9; centers.forEach((q, k) => { const dd = (p[0]-q[0])**2 + (p[1]-q[1])**2 + (p[2]-q[2])**2; if (dd < bd) { bd = dd; b = k } }); return b }
    for (let it = 0; it < 12; it++) { const sum = centers.map(() => [0,0,0,0]); for (const p of sample) { const k = nearest(p); sum[k][0]+=p[0]; sum[k][1]+=p[1]; sum[k][2]+=p[2]; sum[k][3]++ } centers = sum.map((s, k) => s[3] ? [s[0]/s[3], s[1]/s[3], s[2]/s[3]] : centers[k]) }
    centers = centers.map(q => q.map(Math.round))
    const out: Record<string, string> = { palette: JSON.stringify(centers) }
    const S = 8
    const frames: { name: string; w: number; h: number; px: (number | null)[] }[] = []
    boxes.forEach(([x0, y0, x1, y1], f) => {
      // choose phase with fewest mixed blocks
      let best: { ox: number; oy: number; mixed: number } = { ox: 0, oy: 0, mixed: 1e9 }
      for (let ox = 0; ox < S; ox += 2) for (let oy = 0; oy < S; oy += 2) {
        let mixed = 0
        for (let by = y0 - oy; by <= y1; by += S) for (let bx = x0 - ox; bx <= x1; bx += S) {
          const seen = new Set<number>()
          for (let y = by + 1; y < by + S - 1; y += 3) for (let x = bx + 1; x < bx + S - 1; x += 3) { const i = (y*W+x)*4; if (d[i+3] >= 200) seen.add(nearest([d[i],d[i+1],d[i+2]])) }
          if (seen.size > 1) mixed++
        }
        if (mixed < best.mixed) best = { ox, oy, mixed }
      }
      const bx0 = x0 - best.ox, by0 = y0 - best.oy
      const w = Math.ceil((x1 - bx0 + 1) / S), h = Math.ceil((y1 - by0 + 1) / S)
      const px: (number | null)[] = []
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const votes = new Map<number, number>(); let opaque = 0, total = 0
        for (let y = by0 + j*S; y < by0 + j*S + S; y++) for (let x = bx0 + i*S; x < bx0 + i*S + S; x++) { total++; const k = (y*W+x)*4; if (d[k+3] >= 200) { opaque++; const n = nearest([d[k],d[k+1],d[k+2]]); votes.set(n, (votes.get(n) ?? 0) + 1) } }
        px.push(opaque * 2 > total ? [...votes].sort((a, b) => b[1] - a[1])[0][0] : null)
      }
      frames.push({ name: names[f], w, h, px })
    })
    // common canvas for the five poses, bottom-aligned and centred; emblem on its own
    const poses = frames.slice(0, 5), CW = Math.max(...poses.map(p => p.w)) + 2, CH = Math.max(...poses.map(p => p.h)) + 2
    const render = (fr: typeof frames[0], cw: number, ch: number, scale: number) => {
      const o = document.createElement('canvas'); o.width = cw * scale; o.height = ch * scale
      const og = o.getContext('2d')!; const ox = Math.floor((cw - fr.w) / 2), oy = ch - 1 - fr.h
      fr.px.forEach((k, n) => { if (k === null) return; const q = centers[k]; og.fillStyle = `rgb(${q[0]},${q[1]},${q[2]})`; og.fillRect((ox + n % fr.w) * scale, (oy + Math.floor(n / fr.w)) * scale, scale, scale) })
      return o
    }
    for (const fr of frames) {
      const isEmblem = fr.name === 'emblem'
      out[`grid/${fr.name}.png`] = render(fr, isEmblem ? fr.w + 2 : CW, isEmblem ? fr.h + 2 : CH, 1).toDataURL()
    }
    // preview sheet: grid versions x4 on dark and light
    const sheet = document.createElement('canvas'); sheet.width = CW * 4 * 6; sheet.height = CH * 4 * 2
    const sg = sheet.getContext('2d')!; sg.imageSmoothingEnabled = false
    sg.fillStyle = '#17161a'; sg.fillRect(0, 0, sheet.width, CH * 4); sg.fillStyle = '#f7f6f3'; sg.fillRect(0, CH * 4, sheet.width, CH * 4)
    frames.forEach((fr, n) => { const r = render(fr, CW, CH, 4); sg.drawImage(r, n * CW * 4, 0); sg.drawImage(r, n * CW * 4, CH * 4) })
    out['preview-grid.png'] = sheet.toDataURL()
    // hi-res clean: hard alpha, cropped into common canvas, then shown at ~ 1/3 smooth
    const hi = document.createElement('canvas'); const HW = Math.max(...boxes.slice(0,5).map(b => b[2]-b[0]+1)) + 8, HH = Math.max(...boxes.slice(0,5).map(b => b[3]-b[1]+1)) + 8
    const hiSheet = document.createElement('canvas'); hiSheet.width = Math.round(HW / 3) * 6; hiSheet.height = Math.round(HH / 3) * 2
    const hg = hiSheet.getContext('2d')!; hg.fillStyle = '#17161a'; hg.fillRect(0, 0, hiSheet.width, hiSheet.height / 2); hg.fillStyle = '#f7f6f3'; hg.fillRect(0, hiSheet.height / 2, hiSheet.width, hiSheet.height / 2)
    boxes.forEach(([x0, y0, x1, y1], f) => {
      hi.width = HW; hi.height = HH; const hctx = hi.getContext('2d')!
      const part = g.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1)
      for (let i = 3; i < part.data.length; i += 4) part.data[i] = part.data[i] >= 200 ? 255 : 0
      hctx.putImageData(part, Math.floor((HW - (x1 - x0 + 1)) / 2), HH - 4 - (y1 - y0 + 1))
      out[`hires/${names[f]}.png`] = hi.toDataURL()
      for (const row of [0, 1]) hg.drawImage(hi, f * Math.round(HW / 3), row * hiSheet.height / 2, Math.round(HW / 3), Math.round(HH / 3))
    })
    out['preview-hires.png'] = hiSheet.toDataURL()
    out.sizes = JSON.stringify({ grid: [CW, CH], frames: frames.map(f => [f.name, f.w, f.h]), hires: [HW, HH] })
    return out
  }, data)
  for (const [name, value] of Object.entries(files)) {
    if (!name.endsWith('.png')) { console.log('INFO', name, value); continue }
    const path = `${OUT}/${name}`; mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, Buffer.from(value.split(',')[1], 'base64'))
  }
})
