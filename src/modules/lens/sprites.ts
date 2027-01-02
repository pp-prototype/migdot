import type { LensType } from '../../../supabase/functions/_shared/lens.ts'

/** A pixel drawing from rows of palette letters, as an SVG data URL. Drawn here; no game art is used. */
function sprite(rows: string[], palette: Record<string, string>) {
  const width = Math.max(...rows.map(row => row.length))
  let rects = ''
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (palette[c]) rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${palette[c]}"/>`
  }))
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${rows.length}" shape-rendering="crispEdges">${rects}</svg>`)
}

const ICONS = {
  demon: sprite(['..w............w..', '.ww............ww.', '.wkw..........wkw.', '..wkkkkkkkkkkkkw..', '...krrrrrrrrrrk...', '..krrrrrrrrrrrrk..', '..krryyyrrryyyrk..', '..krrykkrrrkkyrk..', '..krrrrrrrrrrrrk..', '..kdrrrkkkkrrrdk..', '..kdrrkwkwkkrrdk..', '...kdrrrrrrrrdk...', '.kk.kddddddddk.kk.', 'krrk.kkkkkkkk.krrk', 'kdrrkkrrrrrrkkrrdk', '.kdrrrrddddrrrrdk.', '..kkkdrk..krdkkk..', '.....kk....kk.....'], { k: '#16090c', r: '#c8343a', d: '#6e1824', y: '#ffe14d', w: '#efe4cf' }),
  moth: sprite(['..kk..........kk..', '.kppk...kk...kppk.', 'kpllpk..kk..kpllpk', 'kplllpk.kk.kplllpk', 'kpllpppkyykpppllpk', 'kppppppkkkkppppppk', '.kpppppkyykpppppk.', '..kkkppkkkkppkkk..', '...kpllkkkkllpk...', '..kplllpkkplllpk..', '..kplllpk.kplllpk.', '...kpppk...kpppk..', '....kkk.....kkk...'], { k: '#140b22', p: '#8a5cf0', l: '#d6c4ff', y: '#ffe14d' }),
  gem: sprite(['...kkkk...', '..kbbbbk..', '.kbllbbbk.', 'kbllbbbbbk', 'kbbbbbbbdk', '.kbbbbbdk.', '..kbbbdk..', '...kbdk...', '....kk....'], { k: '#081624', b: '#3d8fe0', l: '#bfe3ff', d: '#1d4f86' }),
  shield: sprite(['kkkkkkkk.', 'kggggggk.', 'kgyyyygk.', 'kgyggygk.', 'kgyyyygk.', '.kggggk..', '..kggk...', '...kk....'], { k: '#1a1206', g: '#c9a13a', y: '#fff1b0' }),
  trophy: sprite(['..kkkkkkkk..', 'kkkyyyyyykkk', 'kyklyyyyykyk', 'kykyyyyyykyk', '.kkyyyyyykk.', '...kyyyyk...', '....kyyk....', '.....kk.....', '....kyyk....', '...kkkkkk...', '..kddddddk..', '..kkkkkkkk..'], { k: '#1a1206', y: '#f0c45a', l: '#fff6d0', d: '#6b4628' }),
  guitar: sprite(['............kk..', '...........kwwk.', '..........kwwk..', '.........kbbk...', '........kbbk....', '.......kbbk.....', '..kkk.kbbk......', '.krrrkbbk.......', 'krrrrrbk........', 'krryyrrk........', 'krryyrrrk.......', '.krrrrrrk.......', '..krrrrk........', '...kkkk.........'], { k: '#140808', w: '#e9e2d0', b: '#7a5233', r: '#d23c3c', y: '#ffe9a8' }),
  amp: sprite(['kkkkkkkkkkkk', 'kggggggggggk', 'kgwgwgwgwggk', 'kkkkkkkkkkkk', 'kddddddddddk', 'kdkkkkkkkkdk', 'kdkllllllkdk', 'kdklkllklkdk', 'kdkllllllkdk', 'kdkkkkkkkkdk', 'kddddddddddk', 'kkkkkkkkkkkk'], { k: '#0d0d0d', g: '#c9a13a', w: '#fff6d0', d: '#3a3a3a', l: '#5a5a5a' }),
  note: sprite(['....kkk...', '....kyykk.', '....kyyyyk', '....kyk.kk', '....kyk...', '....kyk...', '.kkkkyk...', 'kyyyyyk...', 'kyyyyyk...', '.kkkkk....'], { k: '#101010', y: '#5fb8f0' }),
  book: sprite(['kkkkkkkkkk', 'kwwwwkwwwk', 'kwkkwkwkkk', 'kwwwwkwwwk', 'kwkkwkwkkk', 'kwwwwkwwwk', 'kkkkkkkkkk', '.kbbbbbbk.'], { k: '#141018', w: '#efe6d6', b: '#7a4ad0' }),
  brush: sprite(['.......kk', '......kwk', '.....kwk.', '....kwk..', '...kbk...', '..kppk...', '.kpppk...', 'kppk.....', 'kk.......'], { k: '#120c16', w: '#d9b98a', b: '#8a8a8a', p: '#a05cff' }),
  flag: sprite(['kkkkkkk..', 'kgggggk..', 'kggwggk..', 'kgggggk..', 'kkkkkkk..', 'k........', 'k........', 'k........', 'kk.......'], { k: '#0b1a10', g: '#39b36b', w: '#d8f5e2' }),
  star: sprite(['....k....', '...kyk...', 'kkkkyykkk', 'kyyyyyyyk', '.kyyyyyk.', '..kyyyk..', '.kyk.kyk.', 'kk.....kk'], { k: '#1d1406', y: '#e8b53a' }),
  moon: sprite(['..kkk...', '.kyyk...', 'kyyk....', 'kyyk....', 'kyyk....', 'kyyyk...', '.kyyykk.', '..kkkk..'], { k: '#1a1630', y: '#ffe27a' }),
  key: sprite(['.kkk.....', 'kyyyk....', 'ky.yk....', 'kyyykkkkk', '.kkkyyyyk', '....k.k.k'], { k: '#1d1406', y: '#f0c45a' }),
  sword: sprite(['......kk', '.....kwk', '....kwk.', '...kwk..', 'k.kwk...', 'kkgk....', '.kgk....', 'k.kk....'], { k: '#10141c', w: '#dfe8f2', g: '#c9a13a' }),
  skull: sprite(['.kkkkk.', 'kwwwwwk', 'kwkwkwk', 'kwwwwwk', '.kwkwk.', '.kkkkk.'], { k: '#12090c', w: '#f2e8dc' }),
  flame: sprite(['...k....', '..kok...', '..koyk..', '.koyyok.', 'koyyyyok', 'koywwyok', '.kooook.', '..kkkk..'], { k: '#200806', o: '#ff6a2a', y: '#ffd24a', w: '#fff6d0' }),
  metro: sprite(['...kk...', '..kyyk..', '..kykyk.', '.kykkyk.', '.kyykyk.', 'kyyyykyk', 'kyyyyyyk', 'kkkkkkkk'], { k: '#140e06', y: '#c98a3a' }),
  hand: sprite(['.k.k.k..', 'kwkwkwk.', 'kwkwkwk.', 'kwwwwwkk', 'kwwwwwwk', 'kwwwwwk.', '.kwwwk..', '..kkk...'], { k: '#1a1010', w: '#f2c9a8' }),
  loop: sprite(['..kkkk..', '.kb..bk.', 'kb....bk', 'kb..kkkk', 'kb...bk.', '.kb..k..', '..kkkk..'], { k: '#081624', b: '#5fb8f0' }),
  ear: sprite(['..kkkk..', '.kwwwwk.', 'kwwkkwwk', 'kwk..kwk', 'kwwk.kwk', '.kkwwwk.', '...kwk..', '...kk...'], { k: '#1a1010', w: '#f2c9a8' }),
  tree: sprite(['..kkkk..', '.kggggk.', 'kgglgggk', 'kggggglk', '.kggggk.', '...kk...', '...kk...', '.kkkkkk.'], { k: '#0b1a0e', g: '#3c9a4a', l: '#9be07a' }),
} as const

export const ICON_KEYS = Object.keys(ICONS) as (keyof typeof ICONS)[]

function scene(top: string, mid: string, bottom: string, star: string) {
  const w = 64, h = 24
  const stars = [[3, 2], [11, 5], [19, 1], [27, 4], [36, 2], [44, 6], [51, 1], [60, 3], [15, 7], [40, 0]]
    .map(([x, y]) => `<rect x="${x}" y="${y}" width="0.5" height="0.5" fill="${star}"/>`).join('')
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" preserveAspectRatio="none">
  <rect width="${w}" height="${h}" fill="${top}"/><rect y="${h * .4}" width="${w}" height="${h * .3}" fill="${mid}"/><rect y="${h * .62}" width="${w}" height="${h * .38}" fill="${bottom}"/>${stars}
  <rect x="${w * .06}" y="${h * .42}" width="3" height="${h * .45}" fill="#0006"/><rect x="${w * .88}" y="${h * .38}" width="4" height="${h * .5}" fill="#0006"/><rect y="${h * .85}" width="${w}" height="${h * .15}" fill="#0007"/></svg>`)
}

export const TYPE_STYLE: Record<LensType, { color: string; label: string; name: string; scene: string; dark?: boolean; icon: keyof typeof ICONS }> = {
  BOSS: { color: '#ff3b3b', label: 'BOSS', name: '콘텐츠 격파', scene: scene('#2a0b14', '#3d1020', '#551525', '#ff9a9a'), icon: 'demon' },
  SKILL: { color: '#3f8cff', label: 'SKILL', name: '역량 검증', scene: scene('#0b1630', '#10224a', '#163066', '#9fc4ff'), icon: 'note' },
  CREATE: { color: '#a05cff', label: 'CREATE', name: '결과물 생성', scene: scene('#170d2e', '#22144a', '#2c1a5e', '#d6c4ff'), icon: 'brush' },
  AREA: { color: '#52d6cc', label: 'AREA', name: '지역 입장', scene: scene('#102334', '#14404a', '#235558', '#afffe3'), icon: 'star' },
  PLAY: { color: '#bf99ff', label: 'PLAY', name: '플레이 탐구', scene: scene('#211a38', '#352451', '#493373', '#e1ccff'), icon: 'gem' },
  FIRST: { color: '#e8b53a', label: 'FIRST', name: '최초 경험', scene: scene('#24190a', '#33240e', '#463214', '#ffe6a0'), dark: true, icon: 'star' },
  FINISH: { color: '#39b36b', label: 'FINISH', name: '완결', scene: scene('#0a2016', '#0f2e1f', '#15402b', '#a8f0c4'), icon: 'trophy' },
  REACH: { color: '#e07a2a', label: 'REACH', name: '수치 도달', scene: scene('#26130a', '#38200f', '#4c2c14', '#ffc79a'), icon: 'gem' },
}

/** The picked icon, else the type's own, else a plain note. */
export function iconSrc(key: string | undefined, type?: LensType): string {
  if (key && key in ICONS) return ICONS[key as keyof typeof ICONS]
  return ICONS[type ? TYPE_STYLE[type].icon : 'note']
}
