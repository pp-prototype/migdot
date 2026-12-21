import type { TargetKind } from './model'

/**
 * The question bank. Every question can be answered by using the product, with no trade knowledge.
 * Answers fill the research paper: the topic is its chapter, the section its heading, and `says` the sentence it reads.
 * New questions go at the end of their pack or right after the question that opens them; the bank test checks the links.
 */

export const topics = [
  { id: 1, name: '제품 구성', ask: '제품은 어떤 하위 시스템으로 이루어져 있는가?' },
  { id: 2, name: '사용자 행동', ask: '사용자는 무엇을, 어떤 순서로 하는가?' },
  { id: 3, name: '규칙과 상태', ask: '어떤 조건에서 어떤 변화가 일어나는가?' },
  { id: 4, name: '데이터', ask: '변하는 정보를 어떻게 나타내고 남기는가?' },
  { id: 5, name: 'UI 구조', ask: '화면의 요소와 배치 규칙은 무엇인가?' },
  { id: 6, name: '인터랙션', ask: '행동에 어떻게 반응하는가?' },
  { id: 7, name: '시각적 제작', ask: '그래픽과 에셋은 어떤 방식으로 만들어졌는가?' },
  { id: 8, name: '소프트웨어 구현', ask: '관찰한 기능을 어떤 구조로 구현할 수 있는가?' },
  { id: 9, name: '품질 검증', ask: '무엇을 재야 좋은 제품이라고 판단할 수 있는가?' },
  { id: 10, name: '제품 운영', ask: '업데이트와 유지보수는 어떻게 이루어지는가?' },
] as const
export type TopicId = (typeof topics)[number]['id']

export type Option = { value: string; label: string; says: string }
export type Answer =
  | { kind: 'yesno'; yes: string; no: string }
  | { kind: 'choice'; options: Option[] }
  /** `lead` starts the paper's sentence: "<lead>: <answer>". */
  | { kind: 'text'; placeholder: string; lead: string }

export type Question = {
  id: string
  topic: TopicId
  section: string
  ask: string
  /** What to look at and how, so the answer comes from seeing rather than knowing. */
  how: string
  answer: Answer
  /** A picture makes this answer checkable later. */
  photo?: boolean
  /** Shown only after this earlier question was answered (확인 or 추론), with one of these values when given. */
  opensWhen?: { question: string; is?: string[] }
  /** Concepts this answer points to; with `when`, only for those answer values. */
  concepts?: { id: string; when?: string[] }[]
}

export type Pack = { id: string; title: string; about: string; kinds: TargetKind[]; questions: Question[] }

const yesno = (yes: string, no: string): Answer => ({ kind: 'yesno', yes, no })
const choice = (...options: [string, string, string][]): Answer => ({ kind: 'choice', options: options.map(([value, label, says]) => ({ value, label, says })) })
const text = (lead: string, placeholder: string): Answer => ({ kind: 'text', lead, placeholder })
const steps = (subject: string) => choice(
  ['few', '1~3번', `${subject} 1~3번 누르면 된다.`],
  ['some', '4~7번', `${subject} 4~7번 눌러야 한다.`],
  ['many', '8번 이상', `${subject} 8번 이상 눌러야 한다.`],
)

const runner: Pack = {
  id: 'runner',
  title: '러너 게임 핵심 루프',
  about: '한 판을 시작해서 달리고, 부딪히고, 모으고, 끝난 뒤 무엇이 남는지까지',
  kinds: ['game'],
  questions: [
    { id: 'run.start.steps', topic: 2, section: '한 판의 시작', ask: '첫 화면에서 달리기가 시작되기까지 몇 번 눌러야 하는가?',
      how: '앱을 켜고 달리기가 시작될 때까지 누른 곳을 순서대로 셉니다. 화면이 바뀔 때마다 캡처해 두면 흐름도가 됩니다.',
      answer: steps('달리기를 시작하려면'), photo: true, concepts: [{ id: 'task-flow' }] },
    { id: 'run.start.prep', topic: 2, section: '한 판의 시작', ask: '시작하기 전에 고를 수 있는 것이 있는가? (캐릭터, 아이템 등)',
      how: '시작 버튼을 누르기 직전 화면을 캡처하고, 누를 수 있는 것을 모두 눌러 봅니다.',
      answer: yesno('시작 전에 한 판의 조건을 고르는 단계가 있다.', '시작 전에 고르는 것 없이 바로 달린다.'), photo: true, concepts: [{ id: 'loadout', when: ['yes'] }] },
    { id: 'run.start.prepWhat', topic: 2, section: '한 판의 시작', ask: '시작 전에 고르는 것은 무엇이고, 고르면 판 안에서 무엇이 달라지는가?',
      how: '하나를 바꿔 두 판을 해 보고 달라진 점을 적습니다.',
      answer: text('시작 전에 고르는 것', '예: 캐릭터 — 점프 모양이 다르다'), opensWhen: { question: 'run.start.prep', is: ['yes'] }, concepts: [{ id: 'loadout' }] },

    { id: 'run.input.actions', topic: 3, section: '조작', ask: '직접 조작할 수 있는 동작은 무엇인가?',
      how: '화면의 버튼과 터치할 수 있는 곳을 모두 눌러 보고, 캐릭터가 하는 동작을 이름 붙여 적습니다.',
      answer: text('직접 조작할 수 있는 동작', '예: 점프, 슬라이드'), photo: true, concepts: [{ id: 'input' }] },
    { id: 'run.move.auto', topic: 3, section: '조작', ask: '아무것도 누르지 않아도 캐릭터가 앞으로 나아가는가?',
      how: '시작한 뒤 손을 떼고 몇 초 기다려 봅니다.',
      answer: yesno('아무것도 누르지 않아도 캐릭터는 앞으로 나아간다. 이동은 게임이 맡고 플레이어는 타이밍을 고른다.', '누르지 않으면 캐릭터는 멈춰 있다. 이동도 플레이어가 조작한다.'),
      concepts: [{ id: 'game-loop' }, { id: 'auto-move', when: ['yes'] }] },
    { id: 'run.move.speed', topic: 3, section: '조작', ask: '달리는 빠르기가 한 판 안에서 바뀌는가?',
      how: '시작 직후와 1분 뒤를 각각 녹화해, 배경의 같은 무늬가 화면을 지나가는 시간을 비교합니다.',
      answer: choice(['faster', '점점 빨라진다', '한 판 안에서 달리는 빠르기가 점점 빨라진다.'], ['zones', '구간마다 달라진다', '달리는 빠르기는 구간마다 달라진다.'], ['steady', '일정하다', '달리는 빠르기는 한 판 내내 일정하다.']),
      opensWhen: { question: 'run.move.auto', is: ['yes'] }, concepts: [{ id: 'difficulty', when: ['faster', 'zones'] }] },

    { id: 'run.jump.exists', topic: 3, section: '점프', ask: '점프 동작이 있는가?',
      how: '조작 버튼을 하나씩 눌러 캐릭터가 위로 뜨는 동작이 있는지 봅니다.',
      answer: yesno('점프 동작이 있다.', '점프 동작은 없다.'), concepts: [{ id: 'jump-arc', when: ['yes'] }] },
    { id: 'run.jump.when', topic: 3, section: '점프', ask: '버튼을 누르는 순간 뛰는가, 손을 뗄 때 뛰는가?',
      how: '화면 녹화를 켜고 점프를 해 본 뒤, 녹화를 한 프레임씩 넘겨 손가락이 닿은 프레임과 캐릭터가 뜬 프레임을 찾습니다.',
      answer: choice(['press', '누르는 순간', '점프는 버튼을 누르는 순간 시작된다.'], ['release', '손을 뗄 때', '점프는 버튼에서 손을 뗄 때 시작된다.']),
      photo: true, opensWhen: { question: 'run.jump.exists', is: ['yes'] }, concepts: [{ id: 'input' }, { id: 'input-latency' }] },
    { id: 'run.jump.hold', topic: 3, section: '점프', ask: '버튼을 길게 누르면 더 높이 뛰는가?',
      how: '같은 자리에서 짧게 누른 점프와 길게 누른 점프를 녹화하고, 가장 높이 올라간 프레임을 나란히 캡처해 비교합니다.',
      answer: yesno('버튼을 길게 누르면 더 높이 뛴다. 점프 높이는 누른 시간에 따라 달라진다.', '점프 높이는 누른 시간과 관계없이 같다.'),
      photo: true, opensWhen: { question: 'run.jump.exists', is: ['yes'] }, concepts: [{ id: 'variable-jump', when: ['yes'] }] },
    { id: 'run.jump.air', topic: 3, section: '점프', ask: '공중에서 한 번 더 누르면 다시 뛰는가?',
      how: '점프한 뒤 올라가는 중, 가장 높은 곳, 내려오는 중에 각각 한 번 더 눌러 봅니다.',
      answer: yesno('공중에서 한 번 더 누르면 다시 뛴다.', '공중에서는 다시 뛸 수 없다.'),
      opensWhen: { question: 'run.jump.exists', is: ['yes'] }, concepts: [{ id: 'multi-jump', when: ['yes'] }, { id: 'state-machine' }] },
    { id: 'run.jump.airCount', topic: 3, section: '점프', ask: '공중에서 몇 번까지 더 뛸 수 있는가?',
      how: '공중에서 버튼을 빠르게 여러 번 눌러 몇 번째부터 반응이 없는지 셉니다.',
      answer: choice(['one', '1번', '공중에서는 한 번 더 뛸 수 있다.'], ['more', '2번 이상', '공중에서 두 번 이상 더 뛸 수 있다.'], ['unlimited', '제한 없음', '공중 점프 횟수에 제한이 없다.']),
      opensWhen: { question: 'run.jump.air', is: ['yes'] }, concepts: [{ id: 'multi-jump' }] },
    { id: 'run.jump.buffer', topic: 3, section: '점프', ask: '착지 직전에 누른 점프가 착지하자마자 실행되는가?',
      how: '내려오는 중 땅에 닿기 바로 전에 눌러 봅니다. 여러 번 시도하고 녹화로 누른 프레임을 확인합니다.',
      answer: yesno('착지 직전에 누른 점프는 착지하자마자 실행된다. 이르게 누른 입력을 잠깐 보관해 둔다.', '착지 전에 누른 점프는 무시된다. 땅에 닿은 뒤에 눌러야 뛴다.'),
      opensWhen: { question: 'run.jump.exists', is: ['yes'] }, concepts: [{ id: 'input-buffer', when: ['yes'] }] },
    { id: 'run.jump.coyote', topic: 3, section: '점프', ask: '발판 끝을 막 벗어난 순간에 눌러도 점프가 되는가?',
      how: '발판이 끊기는 곳에서 일부러 늦게 눌러 봅니다. 녹화로 발판을 벗어난 프레임과 누른 프레임을 비교합니다.',
      answer: yesno('발판을 막 벗어난 뒤에 눌러도 점프가 된다.', '발판을 벗어나면 바로 점프할 수 없다.'),
      opensWhen: { question: 'run.jump.exists', is: ['yes'] }, concepts: [{ id: 'coyote-time', when: ['yes'] }] },
    { id: 'run.jump.arc', topic: 3, section: '점프', ask: '올라갈 때와 내려올 때 빠르기가 같아 보이는가?',
      how: '점프 한 번을 녹화하고, 뜬 프레임부터 가장 높은 프레임까지, 가장 높은 프레임부터 착지까지의 프레임 수를 셉니다.',
      answer: choice(['same', '같다', '점프는 올라갈 때와 내려올 때 빠르기가 같다.'], ['fallFaster', '내려올 때가 빠르다', '점프는 올라갈 때보다 내려올 때가 빠르다.'], ['riseFaster', '올라갈 때가 빠르다', '점프는 내려올 때보다 올라갈 때가 빠르다.']),
      photo: true, opensWhen: { question: 'run.jump.exists', is: ['yes'] }, concepts: [{ id: 'jump-arc' }] },

    { id: 'run.slide.exists', topic: 3, section: '슬라이드', ask: '몸을 낮추는 동작(슬라이드)이 있는가?',
      how: '조작 버튼을 하나씩 눌러 캐릭터가 낮아지는 동작이 있는지 봅니다.',
      answer: yesno('몸을 낮추는 슬라이드 동작이 있다.', '몸을 낮추는 동작은 없다.') },
    { id: 'run.slide.hold', topic: 3, section: '슬라이드', ask: '버튼을 누르고 있는 동안만 슬라이드가 유지되는가?',
      how: '슬라이드 버튼을 짧게 한 번 눌렀을 때와 계속 누르고 있을 때를 비교합니다.',
      answer: yesno('슬라이드는 버튼을 누르고 있는 동안만 유지된다.', '슬라이드는 한 번 누르면 정해진 시간만큼 이어진다.'),
      opensWhen: { question: 'run.slide.exists', is: ['yes'] }, concepts: [{ id: 'state-machine' }] },
    { id: 'run.slide.air', topic: 3, section: '슬라이드', ask: '공중에서 슬라이드 버튼을 누르면 어떻게 되는가?',
      how: '점프한 뒤 공중에서 슬라이드 버튼을 눌러 봅니다.',
      answer: choice(['nothing', '아무 일도 없다', '공중에서 누른 슬라이드는 무시된다.'], ['drop', '빨리 떨어진다', '공중에서 슬라이드를 누르면 빠르게 떨어진다.'], ['stored', '착지하면 슬라이드한다', '공중에서 누른 슬라이드는 착지하자마자 실행된다.']),
      opensWhen: { question: 'run.slide.exists', is: ['yes'] }, concepts: [{ id: 'state-machine' }, { id: 'input-buffer', when: ['stored'] }] },

    { id: 'run.hit.result', topic: 3, section: '장애물과 충돌', ask: '장애물에 부딪히면 무슨 일이 생기는가?',
      how: '일부러 장애물에 한 번 부딪혀 보고, 부딪히기 전후 화면을 캡처합니다.',
      answer: choice(['hp', '체력이 준다', '장애물에 부딪히면 체력이 준다.'], ['over', '바로 끝난다', '장애물에 부딪히면 한 판이 바로 끝난다.'], ['slow', '느려지거나 밀린다', '장애물에 부딪히면 속도가 느려지거나 뒤로 밀린다.']),
      photo: true, concepts: [{ id: 'collision' }, { id: 'resource', when: ['hp'] }] },
    { id: 'run.hit.iframes', topic: 3, section: '장애물과 충돌', ask: '부딪힌 직후 잠깐은 다시 부딪혀도 괜찮은가? (깜빡임 등)',
      how: '장애물이 연달아 나오는 곳에서 두 번 연속 부딪혀 보고, 체력이 두 번 줄었는지 봅니다.',
      answer: yesno('부딪힌 직후 잠깐은 다시 부딪혀도 피해를 받지 않는다.', '연달아 부딪히면 그때마다 피해를 받는다.'),
      photo: true, opensWhen: { question: 'run.hit.result', is: ['hp', 'slow'] }, concepts: [{ id: 'iframes', when: ['yes'] }] },
    { id: 'run.hit.box', topic: 3, section: '장애물과 충돌', ask: '캐릭터 그림이 장애물에 살짝 겹쳤는데도 안 부딪힌 것으로 처리된 적이 있는가?',
      how: '아슬아슬하게 피한 장면을 녹화에서 찾아 그 프레임을 캡처합니다.',
      answer: yesno('그림이 살짝 겹쳐도 부딪힌 것으로 처리되지 않는다. 충돌 영역이 그림보다 작다.', '그림이 닿는 순간 부딪힌 것으로 처리된다.'),
      photo: true, concepts: [{ id: 'hitbox' }] },
    { id: 'run.hit.feedback', topic: 6, section: '부딪힘의 연출', ask: '부딪힌 순간 화면과 소리에서 어떤 반응이 나오는가?',
      how: '소리를 켜고 부딪히는 장면을 녹화한 뒤, 그 순간 앞뒤 몇 프레임을 넘겨 보며 달라지는 것을 모두 적습니다.',
      answer: text('부딪힌 순간의 반응', '예: 화면 흔들림, 붉은 번쩍임, 둔탁한 효과음'), photo: true, concepts: [{ id: 'game-feel' }] },

    { id: 'run.hp.drain', topic: 3, section: '체력과 끝', ask: '부딪히지 않아도 시간이 지나면 체력(에너지)이 줄어드는가?',
      how: '장애물을 모두 피하면서 체력 표시를 10초 간격으로 캡처합니다.',
      answer: yesno('부딪히지 않아도 시간이 지나면 체력이 줄어든다.', '부딪히지 않으면 체력은 줄지 않는다.'), photo: true, concepts: [{ id: 'drain', when: ['yes'] }, { id: 'resource' }] },
    { id: 'run.hp.refill', topic: 3, section: '체력과 끝', ask: '줄어든 체력을 판 안에서 채울 방법이 있는가?',
      how: '달리는 중에 체력 표시가 올라가는 순간을 찾고, 그때 무엇을 했는지 적습니다.',
      answer: yesno('한 판 안에서 줄어든 체력을 다시 채울 수 있다.', '한 판 안에서는 체력을 다시 채울 수 없다.'),
      opensWhen: { question: 'run.hp.drain', is: ['yes'] }, concepts: [{ id: 'resource' }] },
    { id: 'run.end.when', topic: 3, section: '체력과 끝', ask: '한 판은 언제 끝나는가?',
      how: '여러 판을 하면서 끝나는 순간을 캡처하고, 끝나기 직전에 무슨 일이 있었는지 적습니다.',
      answer: choice(['hp', '체력이 0이 될 때', '체력이 0이 되면 한 판이 끝난다.'], ['fall', '떨어지거나 부딪힐 때', '떨어지거나 장애물에 부딪히면 한 판이 끝난다.'], ['goal', '정해진 거리나 시간에', '정해진 거리나 시간에 이르면 한 판이 끝난다.'], ['several', '여러 가지', '한 판이 끝나는 조건이 여러 가지다.']),
      photo: true, concepts: [{ id: 'end-condition' }] },

    { id: 'run.collect.what', topic: 3, section: '수집과 점수', ask: '달리면서 모으는 것은 무엇인가?',
      how: '달리는 화면을 캡처하고, 닿으면 사라지거나 숫자가 오르는 것을 모두 표시합니다.',
      answer: text('달리면서 모으는 것', '예: 작은 젤리, 큰 젤리, 코인'), photo: true },
    { id: 'run.collect.how', topic: 3, section: '수집과 점수', ask: '모으는 물건은 닿기만 하면 얻는가, 따로 눌러야 하는가?',
      how: '아무것도 누르지 않고 물건 위를 지나가 봅니다.',
      answer: choice(['touch', '닿으면 얻는다', '모으는 물건은 닿기만 하면 얻는다.'], ['press', '눌러야 얻는다', '모으는 물건은 따로 눌러야 얻는다.']),
      opensWhen: { question: 'run.collect.what' }, concepts: [{ id: 'collision', when: ['touch'] }] },
    { id: 'run.score.live', topic: 5, section: '점수 표시', ask: '점수가 달리는 동안 화면에 계속 보이는가?',
      how: '달리는 화면을 캡처하고, 화면 가장자리에 늘 떠 있는 숫자와 표시를 모두 적습니다.',
      answer: yesno('점수는 달리는 동안 화면에 계속 보인다.', '점수는 달리는 동안 보이지 않고 끝난 뒤에 나온다.'), photo: true, concepts: [{ id: 'hud' }] },
    { id: 'run.score.sources', topic: 4, section: '점수 계산', ask: '점수는 무엇으로 오르는가?',
      how: '점수 숫자를 보면서 아무것도 안 할 때, 물건을 모을 때, 장애물을 넘을 때 숫자가 오르는지 각각 봅니다.',
      answer: text('점수가 오르는 행동', '예: 젤리를 먹을 때, 멀리 달릴수록'), concepts: [{ id: 'score' }] },
    { id: 'run.score.combo', topic: 4, section: '점수 계산', ask: '연달아 모으거나 피하면 점수가 더 크게 오르는가?',
      how: '한 개만 모았을 때와 여러 개를 이어서 모았을 때 오른 점수를 비교합니다.',
      answer: yesno('연달아 성공하면 점수가 더 크게 오른다.', '연달아 성공해도 하나당 오르는 점수는 같다.'),
      opensWhen: { question: 'run.score.sources' }, concepts: [{ id: 'combo', when: ['yes'] }, { id: 'score' }] },

    { id: 'run.item.exists', topic: 3, section: '아이템', ask: '달리는 중에 잠깐 효과가 생기는 아이템이 나오는가? (자석, 거대화 등)',
      how: '여러 판을 하며 먹었을 때 캐릭터나 화면이 달라지는 물건을 찾습니다.',
      answer: yesno('달리는 중에 잠깐 규칙을 바꾸는 아이템이 나온다.', '달리는 중에 효과가 생기는 아이템은 없다.'), photo: true, concepts: [{ id: 'buff', when: ['yes'] }] },
    { id: 'run.item.timer', topic: 5, section: '아이템', ask: '아이템 효과가 얼마나 남았는지 화면에 보이는가?',
      how: '아이템 효과가 있는 동안 화면을 캡처하고, 남은 시간을 알려 주는 표시를 찾습니다.',
      answer: yesno('아이템 효과가 얼마나 남았는지 화면에 표시된다.', '아이템 효과가 언제 끝나는지 화면에 표시되지 않는다.'),
      photo: true, opensWhen: { question: 'run.item.exists', is: ['yes'] }, concepts: [{ id: 'buff' }, { id: 'hud' }] },

    { id: 'run.view.parallax', topic: 7, section: '배경과 화면', ask: '배경의 먼 것과 가까운 것이 서로 다른 빠르기로 움직이는가?',
      how: '달리는 화면을 녹화해 두 프레임을 나란히 놓고, 먼 산과 가까운 땅이 얼마나 움직였는지 비교합니다.',
      answer: yesno('먼 배경은 느리게, 가까운 배경은 빠르게 움직인다. 배경이 여러 겹이다.', '배경은 한 장처럼 같은 빠르기로 움직인다.'), photo: true, concepts: [{ id: 'parallax', when: ['yes'] }] },
    { id: 'run.view.camera', topic: 7, section: '배경과 화면', ask: '높이 뛰면 화면(카메라)도 캐릭터를 따라 위아래로 움직이는가?',
      how: '높이 뛰는 장면을 녹화해, 땅이 화면 안에서 위아래로 움직이는지 봅니다.',
      answer: yesno('높이 뛰면 화면도 캐릭터를 따라 위아래로 움직인다.', '화면은 위아래로 움직이지 않고 앞으로만 흐른다.'), concepts: [{ id: 'camera' }] },
    { id: 'run.view.anim', topic: 7, section: '캐릭터 움직임', ask: '달리는 캐릭터의 모습은 그림 몇 장이 바뀌는 것처럼 보이는가, 부드럽게 이어지는가?',
      how: '녹화를 한 프레임씩 넘기며 캐릭터 모습이 바뀌는 순간을 캡처합니다. 같은 모습이 몇 프레임 동안 유지되는지 봅니다.',
      answer: choice(['frames', '그림 몇 장이 바뀐다', '캐릭터의 움직임은 그림 여러 장을 차례로 바꿔 보여 준다.'], ['smooth', '부드럽게 이어진다', '캐릭터의 움직임은 부위가 따로 움직이듯 부드럽게 이어진다.']),
      photo: true, concepts: [{ id: 'sprite-anim', when: ['frames'] }, { id: 'skeletal-anim', when: ['smooth'] }] },

    { id: 'run.level.repeat', topic: 1, section: '레벨 구성', ask: '같은 장애물 배치가 판마다 다시 나오는가?',
      how: '같은 단계를 세 판 하며 처음 30초를 녹화하고, 장애물 순서를 비교합니다.',
      answer: choice(['same', '늘 같은 순서다', '장애물 배치는 판마다 같은 순서로 나온다.'], ['shuffled', '묶음은 같고 순서가 바뀐다', '장애물 묶음은 같지만 묶음의 순서는 판마다 바뀐다.'], ['new', '매번 다르다', '장애물 배치는 판마다 다르다.']),
      concepts: [{ id: 'handmade-level', when: ['same'] }, { id: 'level-chunk', when: ['shuffled'] }, { id: 'procedural', when: ['new'] }, { id: 'difficulty' }] },

    { id: 'run.result.shows', topic: 4, section: '결과와 남는 것', ask: '한 판이 끝나면 결과 화면에 무엇이 나오는가?',
      how: '결과 화면을 캡처하고 크게 보이는 것부터 순서대로 적습니다.',
      answer: text('결과 화면에 나오는 것', '예: 점수, 최고 기록, 얻은 코인'), photo: true, concepts: [{ id: 'session-result' }] },
    { id: 'run.result.keeps', topic: 4, section: '결과와 남는 것', ask: '판이 끝난 뒤에도 남는 것은 무엇인가?',
      how: '한 판 전후로 메인 화면의 숫자를 캡처해 비교합니다. 앱을 껐다 켜서도 확인합니다.',
      answer: text('판이 끝나도 남는 것', '예: 코인, 경험치, 최고 기록'), photo: true, concepts: [{ id: 'persistence' }, { id: 'meta-progress' }] },
    { id: 'run.result.again', topic: 2, section: '결과와 남는 것', ask: '결과 화면에서 다시 달리기까지 몇 번 눌러야 하는가?',
      how: '결과 화면부터 다음 판이 시작될 때까지 누른 곳을 셉니다.',
      answer: steps('결과 화면에서 다시 달리려면'), concepts: [{ id: 'core-loop' }, { id: 'task-flow' }] },
  ],
}

const first: Pack = {
  id: 'first',
  title: '공통 첫 관찰',
  about: '게임, 웹, 앱 어디에나 묻는 첫 질문: 구성, 흐름, 데이터, 화면, 반응',
  kinds: ['game', 'web', 'app'],
  questions: [
    { id: 'first.home', topic: 1, section: '첫 화면', ask: '처음 켰을 때 첫 화면에서 할 수 있는 일은 몇 가지인가?',
      how: '첫 화면을 캡처하고 누를 수 있는 것을 모두 표시해 셉니다.',
      answer: choice(['few', '1~3가지', '첫 화면에서 할 수 있는 일은 1~3가지로 적다.'], ['some', '4~7가지', '첫 화면에서 할 수 있는 일은 4~7가지다.'], ['many', '8가지 이상', '첫 화면에서 할 수 있는 일이 8가지 이상으로 많다.']),
      photo: true, concepts: [{ id: 'ia' }] },
    { id: 'first.main', topic: 2, section: '핵심 과업', ask: '이 제품에서 가장 자주 하게 될 일 하나는 무엇인가?',
      how: '며칠 써 본 뒤 가장 많이 한 일을 떠올립니다. 첫 화면에서 가장 크게 보이는 것과 같은지도 봅니다.',
      answer: text('가장 자주 하는 일', '예: 오늘 할 일을 체크한다'), concepts: [{ id: 'core-task' }] },
    { id: 'first.mainSteps', topic: 2, section: '핵심 과업', ask: '그 일을 끝내기까지 몇 번 누르거나 입력하는가?',
      how: '그 일을 처음부터 끝까지 하면서 누르고 입력한 횟수를 셉니다. 화면이 바뀔 때마다 캡처합니다.',
      answer: steps('가장 자주 하는 일을 끝내려면'), photo: true, opensWhen: { question: 'first.main' }, concepts: [{ id: 'task-flow' }] },
    { id: 'first.undo', topic: 2, section: '실수와 되돌리기', ask: '실수했을 때 되돌릴 방법이 있는가? (취소, 되돌리기)',
      how: '무언가를 지우거나 바꾼 뒤 되돌리는 버튼이나 안내가 나오는지 봅니다.',
      answer: yesno('실수한 뒤 되돌릴 방법이 있다.', '실수하면 되돌릴 방법이 없다.'), concepts: [{ id: 'undo', when: ['yes'] }] },
    { id: 'first.keeps', topic: 4, section: '남는 정보', ask: '앱을 껐다 켜도 남아 있는 정보는 무엇인가?',
      how: '무언가를 입력하고 앱을 완전히 껐다 켠 뒤 그대로 있는 것을 적습니다.',
      answer: text('껐다 켜도 남는 정보', '예: 작성한 기록, 설정, 로그인'), concepts: [{ id: 'persistence' }] },
    { id: 'first.derived', topic: 4, section: '계산되는 값', ask: '직접 입력하지 않았는데 계산되어 보이는 숫자가 있는가? (합계, 진행률 등)',
      how: '화면의 숫자마다 내가 넣은 값인지, 다른 값에서 나온 값인지 구분해 봅니다.',
      answer: yesno('직접 입력하지 않고 계산되어 보이는 숫자가 있다.', '보이는 숫자는 모두 직접 입력한 값이다.'), photo: true, concepts: [{ id: 'derived-state', when: ['yes'] }] },
    { id: 'first.derivedFrom', topic: 4, section: '계산되는 값', ask: '그 숫자는 무엇으로부터 계산되는 것 같은가?',
      how: '원래 값을 하나 바꿔 보고 그 숫자가 어떻게 따라 바뀌는지 봅니다.',
      answer: text('계산되는 숫자와 그 원천', '예: 진행률 — 완료한 항목 수 ÷ 전체 항목 수'), opensWhen: { question: 'first.derived', is: ['yes'] }, concepts: [{ id: 'derived-state' }] },
    { id: 'first.states', topic: 5, section: '버튼과 부품', ask: '같은 버튼이 상황에 따라 모양이 달라지는가? (누름, 쓸 수 없음, 처리 중)',
      how: '버튼 하나를 골라 누르는 중, 쓸 수 없을 때, 저장하는 중의 모습을 각각 캡처합니다.',
      answer: yesno('같은 버튼이 상황마다 다른 모습을 가진다.', '버튼은 상황과 관계없이 늘 같은 모습이다.'), photo: true, concepts: [{ id: 'component-state', when: ['yes'] }] },
    { id: 'first.tokens', topic: 5, section: '반복되는 규칙', ask: '여러 화면에서 같은 색, 글자 크기, 간격이 반복되는가?',
      how: '서로 다른 화면 세 개를 캡처해 나란히 놓고, 제목 크기와 강조색, 카드 사이 간격을 비교합니다.',
      answer: yesno('여러 화면에서 같은 색, 글자 크기, 간격이 반복된다.', '화면마다 색, 글자 크기, 간격이 제각각이다.'), photo: true, concepts: [{ id: 'design-token' }] },
    { id: 'first.feedback', topic: 6, section: '반응', ask: '저장하거나 완료했을 때 어떤 반응이 보이는가?',
      how: '무언가를 저장하거나 완료하는 순간을 녹화하고, 화면에서 바뀌는 것을 모두 적습니다.',
      answer: text('저장하거나 완료했을 때의 반응', '예: 체크 표시가 차오르고 문구가 바뀐다'), photo: true, concepts: [{ id: 'feedback' }] },
    { id: 'first.waiting', topic: 6, section: '반응', ask: '불러오거나 저장하는 동안 기다림이 표시되는가?',
      how: '느린 인터넷에서(또는 비행기 모드를 잠깐 켰다 끄며) 화면을 열고 저장해 봅니다.',
      answer: yesno('불러오거나 저장하는 동안 기다림이 표시된다.', '기다리는 동안에도 아무 표시가 없다.'), photo: true, concepts: [{ id: 'loading-state', when: ['yes'] }] },
    { id: 'first.errors', topic: 9, section: '오류', ask: '잘못 입력했을 때 무엇이 왜 잘못됐는지 알려 주는가?',
      how: '빈칸으로 저장하거나 이상한 값을 넣어 보고, 나오는 안내를 캡처합니다.',
      answer: yesno('잘못 입력하면 무엇이 왜 잘못됐는지 알려 준다.', '잘못 입력해도 무엇이 문제인지 알려 주지 않는다.'), photo: true, concepts: [{ id: 'validation' }] },
    { id: 'first.updates', topic: 10, section: '업데이트', ask: '최근 업데이트 소식이나 패치노트를 볼 수 있는가?',
      how: '설정, 공지, 스토어 페이지에서 업데이트 내역을 찾아봅니다.',
      answer: yesno('업데이트 소식이나 패치노트를 볼 수 있다.', '업데이트 내역을 찾을 수 없다.'), concepts: [{ id: 'live-ops' }] },
  ],
}

export const packs: Pack[] = [runner, first]
export const packById: ReadonlyMap<string, Pack> = new Map(packs.map(p => [p.id, p]))
export const questionById: ReadonlyMap<string, Question> = new Map(packs.flatMap(p => p.questions.map(q => [q.id, q] as const)))
export const topicName = (id: number) => topics.find(t => t.id === id)?.name ?? ''
export const packsFor = (kind: TargetKind) => packs.filter(p => p.kinds.includes(kind))
export const defaultPacks = (kind: TargetKind) => (kind === 'game' ? ['runner'] : ['first'])
