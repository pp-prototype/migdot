import type { ReactNode } from 'react'
import type { Scene } from '../../../supabase/functions/_shared/penpal.ts'

/*
 * The picture side: flat shapes like a two- or three-colour print, drawn from the scene the friend chose.
 * Six places, four kinds of weather, four times of day. Colours come only from the time of day.
 */
type Ink = { sky: string; low: string; far: string; mid: string; near: string; wall: string; lamp: string; red: string; orb: string }
const inks: Record<Scene['time'], Ink> = {
  morning: { sky: '#f0d3bd', low: '#f8e8d5', far: '#a8bfc0', mid: '#7199a0', near: '#35555c', wall: '#f7efe2', lamp: '#fff6df', red: '#d1603f', orb: '#fffaf0' },
  day: { sky: '#a9cfda', low: '#d6e7e4', far: '#8fb5ad', mid: '#4f8a94', near: '#28504f', wall: '#f8f4e8', lamp: '#dfeceb', red: '#cf4f36', orb: '#fff6d8' },
  evening: { sky: '#e08d62', low: '#f3c48c', far: '#a96a6b', mid: '#7a5169', near: '#38304b', wall: '#e9b98f', lamp: '#ffe08a', red: '#b03a35', orb: '#fff0c4' },
  night: { sky: '#1b2a48', low: '#2c4163', far: '#24385a', mid: '#2d4a68', near: '#0f182b', wall: '#51607c', lamp: '#f7cf6b', red: '#8f4048', orb: '#f3ead0' },
}
const box = (x: number, y: number, width: number, height: number, fill: string) => <rect key={`${x}-${y}-${width}-${fill}`} x={x} y={y} width={width} height={height} fill={fill} />
const windows = (list: [number, number][], fill: string, width = 4, height = 5) => list.map(([x, y]) => box(x, y, width, height, fill))

/** `back` is behind the rain, `front` before it: a café stays dry. */
const places: Record<Scene['place'], (c: Ink) => { back: ReactNode; front: ReactNode }> = {
  harbor: c => ({
    back: <>
      <path fill={c.far} d="M0 48q20-15 42-6t40-9 66 11v16H0z" /><path fill={c.mid} opacity=".6" d="M62 54q24-17 50-9t36 2v13H62z" />
      {box(0, 58, 148, 42, c.mid)}
      {[[8, 66, 40], [70, 72, 52], [44, 81, 46], [100, 88, 36]].map(([x, y, w]) => box(x, y, w, .9, c.low))}
      <path fill={c.wall} d="M88 59h36l-5 8H93z" /><path fill={c.red} d="M88 59h36l-1.3 2.2H89.3z" />{box(96, 50, 17, 9, c.wall)}{box(103, 44, 4, 6, c.red)}{windows([[98, 52.5], [104, 52.5]], c.near, 3, 3)}
    </>,
    front: <>
      <path fill={c.near} d="M0 82h36v18H0z" /><path fill={c.red} d="M-3 82 15 69l24 13z" />{windows([[8, 87], [21, 87]], c.lamp, 6, 7)}
      {box(118, 80, 1.4, 20, c.near)}{box(134, 80, 1.4, 20, c.near)}{box(110, 85, 38, 1.6, c.near)}
    </>,
  }),
  street: c => ({
    back: <>
      <path fill={c.far} d="M40 52q18-12 34-4t36-5v22H40z" /><path fill={c.mid} d="M58 60h34l46 40H10z" />
      <path fill={c.low} d="M74 64h2l1 6h-4zM72.6 75h5l1.4 9h-8zM70 89h10l1.6 11H68z" />
      <path fill={c.wall} d="M0 22l34 14v34L0 96z" /><path fill={c.red} d="M0 14l38 18v6L0 24z" /><path fill={c.wall} d="M34 42l22 8v12L34 70z" opacity=".85" /><path fill={c.near} d="M34 37l25 11v4L34 43z" />
      <path fill={c.wall} d="M148 18l-36 17v36l36 24z" /><path fill={c.near} d="M148 9l-40 21v6l40-17z" /><path fill={c.wall} d="M112 43l-20 8v11l20 8z" opacity=".85" /><path fill={c.red} d="M112 37l-23 11v4l23-9z" />
    </>,
    front: <>
      <path fill={c.lamp} d="M7 38l7 2.4v11L7 50zM20 43l6 2v9l-6-1zM141 34l-8 3v12l8-2zM126 40l-6 2.4v10l6-1.6z" /><path fill={c.near} d="M7 62l10-1.6V83L7 89zM141 60l-10-2v25l10 6z" />
      {box(102, 40, 1.6, 46, c.near)}<path fill={c.near} d="M96 38h9v2.4h-9z" /><circle cx="98" cy="42.4" r="2.6" fill={c.lamp} />
    </>,
  }),
  station: c => ({
    back: <>
      <path fill={c.far} d="M0 50q26-14 52-5t50-6 46 8v18H0z" />{box(0, 62, 148, 38, c.mid)}
      {box(0, 76, 148, 1.2, c.near)}{box(0, 80, 148, 1.2, c.near)}{Array.from({ length: 13 }, (_, i) => box(4 + i * 12, 75, 3, 7, c.near))}
      <path fill={c.wall} d="M30 46h118v27H34q-4 0-4-4z" /><path fill={c.red} d="M30 62h118v5H30z" />{windows([[36, 50], [52, 50], [64, 50], [76, 50], [96, 50], [108, 50], [120, 50], [140, 50]], c.lamp, 9, 9)}{box(87, 49, 7, 23, c.near)}{box(131, 49, 7, 23, c.near)}
    </>,
    front: <>
      <path fill={c.near} d="M0 84h148v16H0z" />{box(0, 84, 148, 1.6, c.lamp)}<path fill={c.near} d="M0 0h148v13L0 20z" />{box(16, 15, 3, 70, c.near)}{box(108, 12, 3, 73, c.near)}
      {box(61, 16, 1, 8, c.near)}<circle cx="61.5" cy="30" r="6.6" fill={c.near} /><circle cx="61.5" cy="30" r="5.2" fill={c.wall} /><path stroke={c.near} strokeWidth=".9" fill="none" d="M61.5 26.5V30l2.6 1.8" />
    </>,
  }),
  cafe: c => ({
    back: <>
      <path fill={c.far} d="M10 52q30-16 62-5t66-6v32H10z" /><path fill={c.wall} d="M24 48h24v26H24zM84 42h30v32H84z" /><path fill={c.red} d="M20 48l16-9 16 9zM80 42l19-10 19 10z" />{windows([[29, 54], [39, 54], [90, 49], [103, 49], [90, 60], [103, 60]], c.lamp, 5, 6)}
    </>,
    front: <>
      <path fill={c.near} fillRule="evenodd" d="M0 0h148v100H0zM12 12v58h58V12zM76 12v58h60V12z" />
      <path fill={c.red} d="M0 0h148v9l-9 5-9-5-9 5-9-5-9 5-9-5-9 5-9-5-9 5-9-5-9 5-9-5-9 5-9-5-9 5-9-5-4 2z" />
      <path fill={c.wall} d="M0 84h148v16H0z" />
      <ellipse cx="96" cy="87" rx="17" ry="3.4" fill={c.mid} /><path fill={c.lamp} d="M85 71h22v7q0 9-11 9t-11-9z" /><path fill="none" stroke={c.lamp} strokeWidth="2.2" d="M107 74q7 0 5 5t-7 3" /><path fill="none" stroke={c.lamp} strokeWidth=".9" opacity=".8" d="M92 67q-3-4 0-7t0-7M99 67q-3-4 0-7t0-7" />
      <path fill={c.lamp} d="M26 86l30-3 5 8-31 4z" /><path stroke={c.near} strokeWidth=".7" d="M33 88l19-2M35 91l19-2.4" />
    </>,
  }),
  hill: c => ({
    back: <>
      <path fill={c.far} d="M0 46q30-20 60-8t88-12v40H0z" /><path fill={c.mid} d="M0 62q38-16 78-6t70-8v52H0z" />
      {[[84, 57], [98, 54], [111, 58], [124, 53]].map(([x, y]) => <g key={x}>{box(x, y, 9, 6, c.wall)}<path fill={c.red} d={`M${x - 1.6} ${y}l6-4.6 6 4.6z`} />{box(x + 3, y + 2, 2.4, 2.4, c.near)}</g>)}
    </>,
    front: <>
      <path fill={c.near} d="M0 84q34-22 72-10t76 16v10H0z" /><path fill={c.low} d="M58 100q14-9 8-15t4-13l3 .6q-3 6 5 12t2 15z" />
      {box(29, 44, 3, 34, c.near)}<circle cx="30" cy="38" r="13" fill={c.near} /><circle cx="20" cy="45" r="8" fill={c.near} /><circle cx="41" cy="46" r="8" fill={c.near} />
      <path fill={c.red} d="M46 74h15v2H46z" /><path fill={c.wall} d="M48 76h1.4v5H48zM57.600 75.500h1.400v4h-1.400z" />
    </>,
  }),
  room: c => ({
    back: <><path fill={c.far} d="M40 46q24-14 46-4t34-4v28H40z" /><path fill={c.mid} d="M40 58q30-9 80 0v12H40z" /></>,
    front: <>
      <path fill={c.wall} fillRule="evenodd" d="M0 0h148v78H0zM46 12v50h62V12z" /><path fill={c.near} fillRule="evenodd" d="M43 9h68v56H43zM46 12v50h62V12z" />{box(76, 12, 2, 50, c.near)}{box(46, 36, 62, 1.6, c.near)}
      <path fill={c.red} d="M34 6h14q2 32-7 60h-7zM120 6h-14q-2 32 7 60h7z" />
      {box(0, 78, 148, 22, c.near)}{box(0, 78, 148, 2, c.mid)}
      <path fill={c.lamp} d="M14 48h16l5 13H9z" />{box(21, 61, 2, 17, c.near)}<ellipse cx="22" cy="78" rx="9" ry="2" fill={c.near} />
      {box(124, 58, 5, 20, c.red)}{box(129, 62, 4, 16, c.mid)}{box(133, 56, 6, 22, c.near)}
      <path fill={c.lamp} d="M58 86l32-2 6 8-34 3z" /><path stroke={c.near} strokeWidth=".7" d="M65 88.500l20-1.300M67 91.300l20-1.600" />
    </>,
  }),
}

// An even scatter without chance (the R2 sequence), so the same postcard always looks the same.
const spots = Array.from({ length: 44 }, (_, i) => [Math.round((i * .7549 % 1) * 148), Math.round((i * .5698 % 1) * 96)] as const)

export default function Picture({ scene, className }: { scene: Scene; className?: string }) {
  const c = inks[scene.time], { back, front } = places[scene.place](c)
  const dull = scene.weather !== 'clear'
  return <svg className={className} viewBox="0 0 148 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {box(0, 0, 148, 100, c.sky)}{box(0, 30, 148, 70, c.low)}
    {dull ? <path fill={c.wall} opacity={scene.time === 'night' ? .25 : .7} d="M0 14q14-9 28-1 10-8 24 0 14-10 30 1 12-8 26 0 14-9 40-2v11q-22 8-44 1-20 7-40 0-22 7-40 0-14 5-24 1z" />
      : <circle cx="112" cy="22" r={scene.time === 'night' ? 7 : 10} fill={c.orb} />}
    {back}
    {scene.weather === 'rain' && <path stroke={c.wall} strokeWidth=".5" opacity=".8" d={spots.map(([x, y]) => `M${x} ${y}l-3 11`).join('')} />}
    {scene.weather === 'snow' && <g fill="#fff">{spots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={.7 + (i % 3) * .35} />)}</g>}
    {front}
  </svg>
}
