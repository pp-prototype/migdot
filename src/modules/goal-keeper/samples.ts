import { addDays, type Day, type Design } from '../../../supabase/functions/_shared/plan.ts'

/** Moments of the studio a visitor to the local preview can step into. */
export const sampleStages = [
  { id: 'desk', label: '설계 중' },
  { id: 'ended', label: '기한 끝' },
  { id: 'empty', label: '처음' },
] as const
export type SampleStage = typeof sampleStages[number]['id']

export function sampleDesigns(today: Day, stage: SampleStage): Design[] {
  if (stage === 'empty') return []
  const at = (days: number) => addDays(today, days)
  const past: Design[] = [
    { id: 'portfolio', createdAt: at(-240), title: '포트폴리오 사이트 새로 열기', metric: { kind: 'thing', name: '대표 작업 다섯 개가 실린 사이트가 열려 있다' }, drift: '', act: { what: '작업 정리', hours: 0, total: 32 }, slots: [{ day: 6, part: 0, hours: 4 }], giveUp: '토요일 늦잠', due: at(-184), confirmedAt: at(-240), verdict: { result: 'done', why: '사진 고르는 데 예상보다 오래 걸렸다', endedAt: at(-162), at: at(-162) } },
    { id: 'run', createdAt: at(-150), title: '쉬지 않고 10km 달리기', metric: { kind: 'number', name: '한 번에 달린 거리', unit: 'km', from: 3, to: 10 }, drift: '무릎이 아프면 거리를 늘리지 않는다', act: { what: '저녁 달리기', hours: 3, amount: 1 }, slots: [{ day: 2, part: 2, hours: 1 }, { day: 4, part: 2, hours: 1 }, { day: 7, part: 0, hours: 1 }], giveUp: '퇴근 뒤 게임', due: at(-101), confirmedAt: at(-150), verdict: { result: 'part', why: '장마에 2주를 쉬었다', value: 8, endedAt: at(-101), at: at(-100) } },
    { id: 'cook', createdAt: at(-90), title: '도시락 싸는 사람 되기', metric: { kind: 'number', name: '직접 싼 도시락', unit: '개', from: 0, to: 24 }, drift: '', act: { what: '전날 밤 준비', hours: 0.5, amount: 1 }, slots: [{ day: 1, part: 2, hours: 1 }, { day: 3, part: 2, hours: 1 }], giveUp: '배달 앱 구경', due: at(-48), confirmedAt: at(-90), verdict: { result: 'done', why: '반찬을 일요일에 몰아 만든 것이 컸다', endedAt: at(-50), at: at(-50) } },
  ]
  const novel: Design = {
    id: 'novel', createdAt: at(-1), title: '단편 소설 초고 끝내기', metric: { kind: 'number', name: '초고', unit: '쪽', from: 0, to: 120 }, drift: '', act: { what: '초고 쓰기', hours: 2, amount: 4 },
    slots: [{ day: 2, part: 2, hours: 2 }, { day: 4, part: 2, hours: 2 }, { day: 6, part: 0, hours: 2 }], giveUp: '평일 밤 유튜브', due: at(56),
  }
  const guitar: Design = {
    id: 'guitar', createdAt: at(-21), title: '친구 결혼식에서 축가 연주', metric: { kind: 'thing', name: '한 곡을 멈추지 않고 두 번 연속 친 녹음이 있다' }, drift: '빠르기를 원곡에 맞춘다', act: { what: '기타 연습', hours: 0, total: 24 },
    slots: [{ day: 1, part: 2, hours: 1.5 }, { day: 7, part: 2, hours: 1.5 }], giveUp: '월요일 드라마', due: at(35), confirmedAt: at(-21),
  }
  if (stage === 'desk') return [...past, guitar, novel]
  return [...past, guitar, { ...novel, createdAt: at(-71), confirmedAt: at(-71), due: at(-1) }]
}
