import type { Category, Item, Placement } from './wardrobe'

// The basic wardrobe plan (기본 옷장 구축 계획, 2026-12-03): owned items plus the
// core and optional purchases. Illustrations come from scripts/wear-basics-art.mjs.
type Basic = [id: string, name: string, category: Category, color: string, fit: string, warmth: string, status: Item['status'], placement?: Placement]

const basics: Basic[] = [
  ['gray-sweatshirt', '그레이 맨투맨', 'top', '#9b9b99', '레귤러', '보통', 'owned'],
  ['sky-oxford-shirt', '소라색 옥스포드 셔츠', 'top', '#b8cfe5', '레귤러', '보통', 'owned'],
  ['beige-chino', '베이지 치노 팬츠', 'bottom', '#cdb791', '스트레이트', '보통', 'owned'],
  ['plain-padding', '무지 패딩', 'outer', '#2d3036', '레귤러', '따뜻함', 'owned'],
  ['silver-sneakers', '실버 뉴발란스 운동화', 'shoes', '#c3c6cb', '', '보통', 'owned'],
  ['charcoal-slacks', '차콜 세미와이드 슬랙스', 'bottom', '#46484c', '와이드', '보통', 'planned'],
  ['navy-knit', '네이비 크루넥 니트', 'top', '#283a5b', '레귤러', '따뜻함', 'planned'],
  ['indigo-denim', '진청 스트레이트 데님', 'bottom', '#26365a', '스트레이트', '보통', 'planned'],
  ['white-heavy-tee', '화이트 헤비웨이트 반팔티', 'top', '#f5f3ee', '레귤러', '시원함', 'planned'],
  ['oatmeal-cardigan', '오트밀 가디건', 'outer', '#ddd0b6', '레귤러', '보통', 'planned'],
  ['white-oxford-shirt', '화이트 옥스포드 셔츠', 'top', '#f3f3ef', '레귤러', '보통', 'planned'],
  ['navy-blazer', '네이비 비정형 블레이저', 'outer', '#263552', '레귤러', '보통', 'planned'],
  ['black-derby', '블랙 더비슈즈', 'shoes', '#1f1e1f', '', '보통', 'planned'],
  ['khaki-work-jacket', '카키 워크 재킷', 'outer', '#7c7850', '레귤러', '보통', 'planned'],
  ['black-tee', '블랙 무지 반팔', 'top', '#232427', '레귤러', '시원함', 'planned'],
  ['white-long-tee', '화이트 긴팔티', 'top', '#f4f2ed', '레귤러', '보통', 'planned'],
  ['charcoal-cardigan', '차콜 가디건', 'outer', '#4a4b4f', '레귤러', '보통', 'planned'],
  ['black-blouson', '블랙 블루종', 'outer', '#25272b', '레귤러', '보통', 'planned'],
  ['charcoal-coat', '차콜 발마칸 코트', 'outer', '#4b4c50', '레귤러', '따뜻함', 'planned', { x: 50, y: 15, width: 60, height: 54 }],
]

export const basicItems: Item[] = basics.map(([id, name, category, color, fit, warmth, status, placement]) => ({
  id: `basic-${id}`, name, category, color, fit, warmth, status, placement,
  min: null, max: null, photo: `/wear-and-out/basics/${id}.svg`, photoEdited: true,
}))
