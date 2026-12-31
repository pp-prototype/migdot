import { useEffect, useState } from 'react'
import { daysSince, type Entry } from './records'
import s from './records.module.css'

const sizes = { 정사각형: [1080, 1080], 스토리: [1080, 1920], 가로형: [1200, 630] } as const
type Card = { width: number; height: number; title: string; photo?: string; nickname: string; date: string; stats: string }

async function renderCard(data: Card) {
  const { width: w, height: h } = data
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#334569')
  bg.addColorStop(.6, '#171c39')
  bg.addColorStop(1, '#281c38')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  const gold = '#ffdb91'
  const wide = w > h
  const x = wide ? 90 : w / 2
  const y = wide ? h / 2 : h * .33
  const r = wide ? 184 : Math.min(350, h * .21)
  const cx = wide ? w - r - 110 : w / 2
  ctx.save()
  ctx.translate(cx, y)
  ctx.strokeStyle = gold
  for (let i = 0; i < 72; i++) {
    ctx.rotate(Math.PI / 36)
    ctx.fillStyle = gold
    ctx.fillRect(-1, r + 10, 2, i % 6 ? 7 : 22)
  }
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, 2 * Math.PI)
  ctx.stroke()
  ctx.clip()
  if (data.photo) {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.src = data.photo
    await image.decode()
    const scale = 2 * r / Math.min(image.naturalWidth, image.naturalHeight)
    const iw = image.naturalWidth * scale, ih = image.naturalHeight * scale
    ctx.drawImage(image, -iw / 2, -ih / 2, iw, ih)
  } else {
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = i % 2 ? '#bc8550' : gold
      ctx.beginPath()
      ctx.moveTo(-r * .18, 0)
      ctx.lineTo(0, -r * (i % 2 ? .8 : .55))
      ctx.lineTo(r * .18, 0)
      ctx.fill()
    }
  }
  ctx.restore()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#ffdb9177'
  ctx.strokeRect(32, 32, w - 64, h - 64)
  ctx.textAlign = wide ? 'left' : 'center'
  ctx.fillStyle = gold
  ctx.font = 'bold 28px sans-serif'
  ctx.fillText('L E N S    /    달성 기록', x, wide ? 112 : 96)
  const max = wide ? 565 : w - 160
  let lines: string[] = []
  for (let size = wide ? 54 : 68; size >= 32; size -= 2) {
    ctx.font = 'bold ' + size + 'px sans-serif'
    lines = ['']
    for (const ch of data.title) {
      const index = lines.length - 1
      if (ctx.measureText(lines[index] + ch).width > max) lines.push(ch)
      else lines[index] += ch
    }
    if (lines.length <= 3) break
  }
  const baseline = wide ? h * .43 : h * .69
  ctx.fillStyle = '#fffcf4'
  lines.slice(0, 3).forEach((line, i) => ctx.fillText(line.trim() + (i === 2 && lines.length > 3 ? '…' : ''), x,
    baseline + (i - (Math.min(lines.length, 3) - 1) / 2) * (wide ? 64 : 80), max))
  ctx.font = 'bold 30px sans-serif'
  ctx.fillStyle = gold
  ctx.fillText(data.stats, x, h - 180, max)
  ctx.fillStyle = '#d4dff5'
  ctx.font = '26px sans-serif'
  ctx.fillText([data.nickname, data.date].filter(Boolean).join('   ·   '), x, h - 98, max)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('PNG')
  return new File([blob], 'lens-card.png', { type: 'image/png' })
}

export function ShareCard({ entry, photo }: { entry: Entry; photo?: string }) {
  const [size, setSize] = useState<keyof typeof sizes>('정사각형')
  const [nickname, setNickname] = useState('')
  const [includePhoto, setIncludePhoto] = useState(false)
  const [date, setDate] = useState(false)
  const [duration, setDuration] = useState(false)
  const [tier, setTier] = useState(false)
  const [points, setPoints] = useState(false)
  const [width, height] = sizes[size]
  const { mission, clear, project } = entry
  const stats = [duration && '시작 ' + daysSince(project, clear.day) + '일째', tier && clear.snapshot?.tier,
    points && clear.snapshot && '+' + clear.snapshot.points.toLocaleString('ko-KR') + '점'].filter(Boolean).join('  ·  ')
  const data = { title: mission.title, width, height, photo: includePhoto ? photo : undefined, date: date ? clear.day : '', nickname, stats }
  return <section className={s.panel}>
    <h2>기념 카드</h2>
    <div className={s.split}>
      <fieldset>
        <p>업적 제목은 항상 들어갑니다. 사진과 기록은 선택한 것만 이미지에 포함됩니다.</p>
        <label>비율<select value={size} onChange={e => setSize(e.target.value as keyof typeof sizes)}>
          {Object.entries(sizes).map(([key, dims]) => <option key={key} value={key}>{key} · {dims.join(' × ')}</option>)}
        </select></label>
        <label>닉네임 (선택)<input value={nickname} maxLength={24} onChange={e => setNickname(e.target.value)} /></label>
        {photo && <label><input type="checkbox" checked={includePhoto} onChange={e => setIncludePhoto(e.target.checked)} /> 선택한 사진 포함</label>}
        <label><input type="checkbox" checked={date} onChange={e => setDate(e.target.checked)} /> 달성 날짜</label>
        <label><input type="checkbox" checked={duration} onChange={e => setDuration(e.target.checked)} /> 시작 후 경과일</label>
        {clear.snapshot && <>
          <label><input type="checkbox" checked={tier} onChange={e => setTier(e.target.checked)} /> 달성 당시 티어</label>
          <label><input type="checkbox" checked={points} onChange={e => setPoints(e.target.checked)} /> 획득 점수</label>
        </>}
      </fieldset>
      <Preview key={JSON.stringify(data)} data={data} />
    </div>
  </section>
}

function Preview({ data }: { data: Card }) {
  const [result, setResult] = useState<{ url: string; file: File }>()
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    let url = ''
    const timer = window.setTimeout(() => {
      renderCard(data).then(file => {
        if (!live) return
        url = URL.createObjectURL(file)
        setResult({ file, url })
      }).catch(() => {
        if (live) setError('카드를 만들지 못했습니다. 사진을 제외하고 다시 시도해 주세요.')
      })
    }, 120)
    return () => { live = false; clearTimeout(timer); if (url) URL.revokeObjectURL(url) }
  }, [data])
  const payload = result && { files: [result.file] }
  return <div className={s.preview}>
    {result && payload ? <>
      <img src={result.url} alt="기념 카드 미리보기" />
      <nav><a className={s.primary} href={result.url} download={result.file.name}>PNG 저장</a>
        {navigator.canShare?.(payload) ? <button onClick={async () => {
          try { await navigator.share(payload) } catch (err) {
            if (!(err instanceof DOMException && err.name === 'AbortError')) setError('공유할 수 없습니다. PNG를 저장해 주세요.')
          }
        }}>공유하기</button> : <small>PNG를 저장해 공유하세요.</small>}
      </nav>
    </> : !error && '카드를 만드는 중…'}
    {error && <p role="alert">{error}</p>}
  </div>
}
