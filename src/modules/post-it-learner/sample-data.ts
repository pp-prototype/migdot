/*
 * Sample boards for the local preview (npm run dev:local), shown in the real screens.
 * They follow the service card's real uses: a game's failures that ended in a clear, passages from a book,
 * a game's growth that stalled, and a topic let go. Dates are relative to now so the states hold.
 */
import type { NoteRecord, TopicRecord } from './records'
import { seoulDay } from './topic-state'
import runCover from './assets/run.svg'
import waldenCover from './assets/walden.svg'
import farmCover from './assets/farm.svg'
import guitarCover from './assets/guitar.svg'

type SampleNote = [daysAgo: number, title: string, body: string, tag?: string]
type SampleTopic = {
  id: string
  name: string
  description: string
  cover: string
  createdDaysAgo: number
  closed?: { outcome: 'success' | 'released'; daysAgo: number; note: string }
  notes: SampleNote[]
}

/** `hour` o'clock in Seoul, `daysAgo` Seoul days before today. */
const at = (daysAgo: number, hour = 21) => {
  const day = seoulDay(Date.now() - daysAgo * 86_400_000)
  const minute = String((daysAgo * 7) % 60).padStart(2, '0')
  return new Date(`${day}T${String(hour).padStart(2, '0')}:${minute}:00+09:00`).toISOString()
}

const topics: SampleTopic[] = [
  {
    id: '5a1e0000-0000-4000-8000-000000000001', name: '『월든』 천천히 읽기', description: '하루 몇 쪽, 밑줄 그은 곳만', cover: waldenCover, createdDaysAgo: 24,
    notes: [
      [22, '숲으로 간 이유', '삶을 의도한 대로 살아 보고 싶어서 숲으로 갔다고 한다.\n나는 무엇을 의도하고 이 책을 집었나.', '구절'],
      [19, '', '집을 짓는 데 든 돈을 1센트 단위까지 적어 둔 장. 소로도 가계부를 썼다.'],
      [15, '단순하게, 단순하게', '같은 말을 두 번 쓰는 사람이 단순함을 말한다. 웃겼다.', '구절'],
      [9, '호수의 깊이', '사람들은 호수에 바닥이 없다고 믿었는데, 직접 재 보니 있었다.\n소문보다 재 보는 쪽.'],
      [2, '', '겨울 장. 얼음을 깨서 물을 긷는 아침. 읽다가 창문을 열었다.', '구절'],
    ],
  },
  {
    id: '5a1e0000-0000-4000-8000-000000000002', name: '스타듀밸리 1년차', description: '농장 하나 키우는 동안 배운 것들', cover: farmCover, createdDaysAgo: 52,
    notes: [
      [51, '첫 주는 파스닙', '씨앗 값이 싸고 4일이면 자란다. 돈이 모이면 그때 감자.', '봄'],
      [44, '', '비 오는 날은 물 안 줘도 된다. 그날은 광산에 간다.', '봄'],
      [36, '여름 블루베리', '한 번 심으면 계속 열린다. 여름 돈은 여기서 나온다.', '여름'],
      [29, '광산 40층', '사다리가 안 보이면 돌을 더 캐 본다. 음식은 넉넉히.', '광산'],
      [18, '', '가을 전에 크랜베리 씨앗 사 두기. 첫날 심어야 두 번 거둔다.', '가을'],
    ],
  },
  {
    id: '5a1e0000-0000-4000-8000-000000000003', name: '포케로그 클래식런', description: '실패할 때마다 한 장씩', cover: runCover, createdDaysAgo: 63,
    closed: { outcome: 'success', daysAgo: 20, note: '열두 번째 런에서 클리어. 실패 메모가 그대로 공략이 됐다.' },
    notes: [
      [62, '1층에서 끝', '스타터 하나만 키웠다. 둘째를 빨리 잡을 것.', '실패'],
      [58, '3층 보스에서 전멸', '회복 아이템을 상점마다 다 써 버림.', '실패'],
      [55, '', '보스 전에 회복 아이템 두 개는 남겨 두기.', '규칙'],
      [49, '타입이 겹쳤다', '물 타입이 둘. 같은 약점으로 둘이 같이 쓰러진다.', '실패'],
      [44, '상점에서는 볼보다 상처약', '잡는 건 길에서도 된다. 살리는 건 상점에서만.', '규칙'],
      [38, '드디어 5층', '선두에 빠른 포켓몬. 먼저 때리면 덜 맞는다.'],
      [33, '', '도박성 아이템은 안 산다. 이긴 판은 다 지루하게 이겼다.', '규칙'],
      [27, '7층, 한 끗 차이', '마지막 보스 2단계에서 회복이 모자랐다. 규칙을 지켰으면 됐다.', '실패'],
      [20, '클리어!', '열두 번째 런. 규칙 세 개만 지켰다.', '클리어'],
    ],
  },
  {
    id: '5a1e0000-0000-4000-8000-000000000004', name: '기타 독학', description: '코드 다섯 개까지 가 보기', cover: guitarCover, createdDaysAgo: 120,
    closed: { outcome: 'released', daysAgo: 70, note: '코드 다섯 개까지. 손끝이 단단해진 걸로 충분하다.' },
    notes: [
      [118, 'C 코드', '세 손가락이 다 다른 줄에 있다. 넷째 줄 소리가 안 난다.'],
      [110, '', '손끝이 아프다. 하루 10분만.'],
      [97, 'G로 바꾸기', 'C에서 G까지 2초. 노래는 1초를 기다려 주지 않는다.'],
      [84, 'Am, Em, D', '다섯 개를 다 잡았다. 바꾸는 게 아직 느리다.'],
      [72, '', '두 주 만에 잡았는데 손이 기억하고 있었다.'],
    ],
  },
]

/** Fresh sample records; each preview visit starts from these. */
export function sampleRecords(): { topics: TopicRecord[]; notes: NoteRecord[] } {
  return {
    topics: topics.map(topic => ({
      id: topic.id, version: 1, created_at: at(topic.createdDaysAgo, 20), name: topic.name, description: topic.description,
      thumbnail_jpeg: null, cover: topic.cover,
      outcome: topic.closed?.outcome ?? null, closed_at: topic.closed ? at(topic.closed.daysAgo, 23) : null,
      reopened_at: null, closing_note: topic.closed?.note ?? '',
    })),
    notes: topics.flatMap((topic, topicIndex) => topic.notes.map(([daysAgo, title, body, tag], index) => ({
      id: `5b1e000${topicIndex + 1}-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      version: 1, created_at: at(daysAgo), topic_id: topic.id, registration_number: index + 1,
      title, body, tag: tag ?? '', photo_jpeg: null,
    }))),
  }
}
