/*
 * What each app is for, in the words its introduction page (/apps/:id) uses to win someone over: one line, the moments
 * it helps with, three steps to start and the apps that go well with it. Keep it to what the app really does today;
 * the full manual lives in docs/documentations and opens at /apps/:id/guide (docPart: the heading it starts at).
 */
export type AppGroup = 'day' | 'life' | 'learn' | 'make'
export type AppIntro = { group: AppGroup; tagline: string; goodFor: string[]; steps: [string, string, string]; pairs: string[]; doc?: string; docPart?: string }

export const groups: { id: AppGroup; title: string; description: string }[] = [
  { id: 'day', title: '하루를 움직이기', description: '할 일, 루틴, 목표를 오늘의 행동으로' },
  { id: 'life', title: '돈과 몸 돌보기', description: '생활비, 건강, 옷장을 가볍게 기록' },
  { id: 'learn', title: '배우고 남기기', description: '배운 것과 플레이를 다시 꺼내 보기' },
  { id: 'make', title: '나가고 만들기', description: '갈 곳을 모으고 방송을 꾸미기' },
]

export const intros: Record<string, AppIntro> = {
  'execution-tracker': {
    group: 'day',
    tagline: '출근해서 마감을 잠그고, 막히면 유예를 받고, 퇴근 때 판결받는 근태 관리',
    goodFor: ['5분만 쉬려다 한두 시간이 지나갈 때', '막히면 계획만 늘리다 회피하게 될 때', '출퇴근과 마감을 숫자로 보고 싶을 때'],
    steps: ['오늘 마감을 1~3개 적고 출근합니다. 적은 것은 뺄 수 없습니다.', '하나를 골라 시작 선고를 받고, 막히면 방안을 적고 복귀하거나 유예를 받습니다.', '끝낸 마감은 봉인하고, 퇴근할 때 오늘을 판결받습니다.'],
    pairs: ['habit-ninja', 'goal-keeper'],
    doc: '/docs/documentations/execution-tracker/overview.md',
  },
  'habit-ninja': {
    group: 'day',
    tagline: '작은 루틴을 실천할 때마다 닌자와 한 걸음씩 나아가는 습관 앱',
    goodFor: ['거창한 계획보다 매일 조금씩이 필요할 때', '루틴을 몇 번 했는지 눈으로 보고 싶을 때', '익스큐셔너의 과업과 루틴을 나눠 보고 싶을 때'],
    steps: ['건강한 한 끼처럼 아주 작은 루틴을 등록합니다.', '실천한 날 체크하면 닌자가 표창을 던집니다.', '실천 기록에서 날짜별로 지난 실천을 돌아봅니다.'],
    pairs: ['execution-tracker', 'hangjeok'],
    doc: '/docs/documentations/execution-tracker/overview.md',
    docPart: 'habit-ninja-루틴',
  },
  lens: {
    group: 'day',
    tagline: '좋아하는 것과 이루고 싶은 것을 레벨과 업적의 보드로 바꾸는 앱',
    goodFor: ['큰 목표가 너무 멀어 중간 성장이 안 보일 때', '게임처럼 누르고 깨는 맛으로 이어 가고 싶을 때', '해낸 순간을 사진으로 모아 두고 싶을 때'],
    steps: ['대상과 목표, 한 주에 쓸 시간을 적고 숙제와 업적 카드를 만듭니다.', '한 일은 숙제 카드를, 이룬 것은 업적 카드를 누릅니다.', '깬 업적에 사진을 붙이면 카드가 내 사진으로 바뀝니다.'],
    pairs: ['execution-tracker', 'post-it-learner'],
    doc: '/docs/documentations/lens/overview.md',
  },
  'goal-keeper': {
    group: 'day',
    tagline: '이루고 싶은 것을 질문에 답하며 할 수 있는 계획으로 바꾸는 설계실',
    goodFor: ['목표는 세웠는데 정말 할 수 있는지 모를 때', '늘 생각보다 오래 걸릴 때', '무엇을 해야 목표에 닿는지 막막할 때'],
    steps: ['이루고 싶은 것을 한 줄로 적고, 코치의 질문에 하나씩 답합니다.', '지표, 여유, 기간이 모두 맞으면 설계도를 확정합니다.', '기한이 지나면 달성, 일부, 미달 가운데 하나와 이유를 한 줄 적습니다.'],
    pairs: ['execution-tracker', 'resolve-launch'],
    doc: '/docs/documentations/goal-keeper/goal-keeper.md',
  },
  'resolve-launch': {
    group: 'day',
    tagline: '사고 싶고 하고 싶은 순간, 내가 정한 조건을 확인하고 출격을 정하는 관제실',
    goodFor: ['충동구매나 야식 주문을 한 번 더 생각하고 싶을 때', '미리 정한 기준대로 결정하고 싶을 때', '기다렸다가 다시 보면 마음이 바뀔 때'],
    steps: ['다시 생각하고 싶은 행동과 확인 조건을 적습니다.', '결정 직전에 조건을 하나씩 확인하고, 필요하면 기다립니다.', '조건을 다 통과하면 출격, 아니면 보류로 결정합니다.'],
    pairs: ['meta-wallet', 'goal-keeper'],
    doc: '/docs/documentations/resolve-launch/overview.md',
  },
  'meta-wallet': {
    group: 'life',
    tagline: '생활비와 저축을 얼마로 할지 첫날 정해 주고, 매주 보고받아 고치는 돈 훈련 단말기',
    goodFor: ['생활비가 고정비 통장까지 샐 때', '생활비와 저축을 얼마로 할지 모를 때', '가계부는 실패했지만 돈은 모으고 싶을 때'],
    steps: ['월급, 고정비, 모임 회비, 빚, 필수 생활비에 답하면 배분표가 나옵니다. 쓰던 배분을 그대로 넣어도 됩니다.', '한 주에 한 번 생활비 잔액을 찍고, 나머지 통장은 계획대로인지 확인합니다.', '4주 뒤 판정에 맞춰 배분을 고치고, 월급날마다 지시대로 이체합니다.'],
    pairs: ['goal-keeper', 'execution-tracker'],
    doc: '/docs/documentations/meta-wallet/overview.md',
  },
  hangjeok: {
    group: 'life',
    tagline: '2주 동안 재고 처방을 받아, 어긋난 날도 그날 안에 되찾는 식사와 운동 훈련',
    goodFor: ['많이 먹은 날 그대로 놓아 버리게 될 때', '무엇부터 해야 할지 정해 주는 사람이 필요할 때', '회식이나 여행 뒤에 돌아오기 어려울 때'],
    steps: ['네 가지에 답하고 이름을 적어 입소합니다.', '2주 동안 끼니마다 사진과 양을 남기면 교관이 처방합니다.', '많이 먹으면 교관이 남은 하루를 다시 짜 줍니다. 그대로 마치면 완료입니다.'],
    pairs: ['execution-tracker', 'meta-wallet'],
    doc: '/docs/documentations/hangjeok/hangjeok.md',
  },
  'wear-and-out': {
    group: 'life',
    tagline: '내 옷을 마네킹에 입혀 조합하고, 오늘 착장을 날씨와 함께 남기는 옷장',
    goodFor: ['옷은 많은데 입을 옷이 없다고 느낄 때', '오늘 기온에 뭘 입었었는지 기억하고 싶을 때', '오래 안 입은 옷과 위시리스트를 정리하고 싶을 때'],
    steps: ['옷 사진을 올리면 배경을 지우고 가이드 틀에 맞춥니다.', '마네킹에 입혀 보며 조합을 저장합니다.', '오늘 입은 착장과 체감을 남기면 비슷한 날씨에 추천해 줍니다.'],
    pairs: ['meta-wallet', 'galpi'],
    doc: '/docs/documentations/wear-and-out/overview.md',
  },
  'post-it-learner': {
    group: 'learn',
    tagline: '게임, 책, 공부를 하는 도중의 깨달음을 붙여 두고 나중에 이어 보는 발자취 보드',
    goodFor: ['하던 일을 멈추지 않고 떠오른 것을 잠깐 내려놓고 싶을 때', '게임 실패 원인이나 책 구절을 주제별로 모으고 싶을 때', '처음부터 지금까지 어떻게 왔는지 다시 훑어보고 싶을 때'],
    steps: ['지금 하고 있는 게임, 책, 공부를 주제로 만듭니다.', '도중에 떠오른 것이나 캡처를 포스트잇 한 장으로 붙입니다.', '보드에서 최근 순으로 훑거나 검색해서 다시 봅니다.'],
    pairs: ['stilla', 'exp-essay'],
    doc: '/docs/documentations/post-it-learner/overview.md',
  },
  stilla: {
    group: 'learn',
    tagline: '배운 단어로 엽서를 보내는 펜팔 친구와, 막힐 때 도와주는 선생님이 있는 어학 앱',
    goodFor: ['외운 단어를 실제 글에서 만나고 싶을 때', '외국어로 편지를 써 보고 싶은데 상대가 없을 때', '하루 1분이라도 외국어를 읽고 싶을 때'],
    steps: ['몇 가지 질문에 답하고 세 사람 중 펜팔 친구를 고릅니다.', '교재에서 배운 단어를 담습니다.', '날마다 엽서 한 장을 읽고, 쓰고 싶은 날 답장합니다.'],
    pairs: ['post-it-learner'],
    doc: '/docs/documentations/stilla/overview.md',
  },
  'exp-essay': {
    group: 'learn',
    tagline: '플레이 메모를 모아 게임을 분석하고, 위키처럼 기획서를 쓰는 게임 노트',
    goodFor: ['게임을 하며 느낀 점을 흘려보내기 아까울 때', '좋아하는 게임의 구조를 분석해 보고 싶을 때', '기획 포트폴리오를 차곡차곡 쌓고 싶을 때'],
    steps: ['플레이하면서 짧은 메모를 남깁니다.', '메모를 모아 시스템과 재미 요소를 분석합니다.', '위키 형식의 기획서로 정리합니다.'],
    pairs: ['post-it-learner', 'rec-obs'],
    doc: '/docs/documentations/exp-essay/overview.md',
  },
  'reverse-frame-diver': {
    group: 'learn',
    tagline: '앱이 내는 질문에 답하며 게임·웹·앱의 구조를 논문 같은 연구서로 쌓는 제품 연구 기록',
    goodFor: ['써 본 제품이 왜 잘 만들어졌는지 말로 설명하고 싶을 때', '현업 지식 없이도 기획자처럼 구조를 뜯어보고 싶을 때', '여러 제품의 같은 장치를 나란히 비교하고 싶을 때'],
    steps: ['탐사할 제품을 만들고 질문 묶음을 고릅니다.', '오늘의 질문에 답하고, 본 화면을 사진으로 붙입니다.', '답과 작업 도식이 10장짜리 연구서로 쌓입니다.'],
    pairs: ['exp-essay', 'post-it-learner'],
    doc: '/docs/documentations/reverse-frame-diver/reverse-frame-diver.md',
  },
  galpi: {
    group: 'make',
    tagline: '갈까? 싶은 곳을 지도에 꽂아 두고, 맛·볼·놀·쉼 갈피로 함께 모으는 장소 앱',
    goodFor: ['가 보고 싶은 곳이 메모와 캡처에 흩어져 있을 때', '친구나 연인과 같이 갈 곳을 모으고 싶을 때', '다녀온 곳의 후기와 사진을 남기고 싶을 때'],
    steps: ['카카오 지도에서 장소를 찾아 갈피로 꽂습니다.', '갈피를 코스로 묶고 같이 갈 사람과 공유합니다.', '다녀온 뒤 후기와 사진을 남깁니다.'],
    pairs: ['wear-and-out', 'meta-wallet'],
    doc: '/docs/documentations/galpi/galpi.md',
  },
  'rec-obs': {
    group: 'make',
    tagline: '방송 기록판을 MIG DOT에서 고치면 OBS 오버레이에 바로 뜨는 방송 도구',
    goodFor: ['도전 방송의 회차와 기록을 화면에 보여 주고 싶을 때', '여러 게임을 오가도 지난 기록판을 그대로 되살리고 싶을 때', '방송 중에도 휴대폰으로 기록을 고치고 싶을 때'],
    steps: ['방송 컴퓨터에 로컬 서버를 한 번 설치합니다.', '게임을 고르고 Launch를 누르면 그 게임의 마지막 기록판과 지난 메모가 돌아옵니다.', '같은 화면에서 회차와 기록을 고치면 OBS 오버레이에 몇 초 안에 반영됩니다.'],
    pairs: ['exp-essay'],
    doc: '/docs/documentations/rec-obs/overview.md',
  },
}
