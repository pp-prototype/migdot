import type { Profile } from './wardrobe'

export function drawMannequin(canvas: HTMLCanvasElement, profile: Profile) {
  const context = canvas.getContext('2d')
  if (!context) return
  const ctx = context
  ctx.setTransform(canvas.width / 220, 0, 0, canvas.height / 400, 0, 0)
  ctx.clearRect(0, 0, 220, 400)

  const scale = { straight: 1, soft: 1.07, broad: 1.16 }[profile.shape]
  const surface = ctx.createLinearGradient(59, 0, 158, 0)
  surface.addColorStop(0, '#958475')
  surface.addColorStop(.35, '#d7c9b9')
  surface.addColorStop(.58, '#f2e9dc')
  surface.addColorStop(1, '#a99a8b')

  function draw(path: string, fill: string | CanvasGradient, line = '#4a382b30') {
    const shape = new Path2D(path)
    ctx.fillStyle = fill
    ctx.fill(shape)
    ctx.strokeStyle = line
    ctx.lineJoin = 'round'
    ctx.lineWidth = .7
    ctx.stroke(shape)
  }

  function torso(path: string, color: string | CanvasGradient, width = 1, line?: string) {
    ctx.save()
    ctx.translate(110, 0)
    ctx.scale(scale * width, 1)
    ctx.translate(-110, 0)
    draw(path, color, line)
    ctx.restore()
  }

  const floor = ctx.createRadialGradient(110, 384, 1, 110, 384, 57)
  floor.addColorStop(0, '#57413346')
  floor.addColorStop(1, '#57413300')
  ctx.save()
  ctx.translate(0, 384)
  ctx.scale(1, .19)
  ctx.translate(0, -384)
  ctx.fillStyle = floor
  ctx.fillRect(51, 326, 118, 116)
  ctx.restore()

  draw('M81 188 Q74 223 80 255 L85 283 Q83 303 89 325 L93 363 Q91 370 85 374 Q79 379 82 382 L101 382 Q106 381 105 372 L104 357 L107 315 Q110 294 105 283 L111 219 L115 283 Q110 299 113 315 L117 357 L115 374 Q113 381 119 382 L139 382 Q143 379 136 374 Q130 370 129 363 L133 325 Q138 302 135 283 L142 248 Q147 220 138 188 Z', surface)

  torso('M90 61 Q82 66 73 69 Q61 73 59 88 L55 122 L52 153 L48 187 Q43 197 45 212 Q46 218 49 212 L51 202 L53 205 L53 214 Q56 219 58 212 L60 199 L58 187 L65 156 L71 132 L77 107 Q79 127 84 142 Q88 156 83 174 Q78 193 79 207 Q96 221 110 219 Q126 221 141 207 Q142 190 137 174 Q132 156 136 142 Q141 125 143 107 L149 132 L155 156 L162 187 L160 199 L162 212 Q164 219 167 214 L167 205 L169 202 L171 212 Q174 218 175 212 Q177 197 172 187 L168 153 L165 122 L161 88 Q159 73 147 69 Q138 66 130 61 Z', surface)

  draw('M99 47 L98 57 Q98 65 91 67 Q97 76 110 77 Q123 76 129 67 Q122 64 122 57 L121 47 Z', surface)
  const round = profile.face === 'round'
  draw(round
    ? 'M89 27 Q89 9 110 9 Q131 9 131 27 Q133 42 124 52 Q118 58 110 58 Q101 58 95 52 Q87 42 89 27 Z'
    : 'M91 26 Q91 9 110 9 Q129 9 129 26 Q130 41 123 51 Q118 58 110 59 Q102 58 97 51 Q90 41 91 26 Z', surface)
  draw('M92 29 C88 25 87 33 90 40 L94 42 M128 29 C132 25 133 33 130 40 L126 42', surface)
  draw('M96 30 Q101 27 105 30 M115 30 Q119 27 124 30 M110 31 L108 40 L112 41 M105 47 Q110 48 115 47', '#0000', '#74625260')

}
