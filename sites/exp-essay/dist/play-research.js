"use strict";

const observationFields = [
  ["place","장소·상황","맵이나 퀘스트 이름, 이 장면에 들어온 계기를 적으세요."],
  ["encounter","만난 대상","NPC, 몬스터, 아이템, 오브젝트 중 이 장면에 관여한 대상을 적으세요."],
  ["action","한 행동과 확인한 결과","‘대상에게 접근 → 공격 세 번 입력 → 체력 감소를 확인’처럼 순서대로 적으세요."],
  ["friction","막힌 지점·느낀 점","어디서 무엇이 어려웠는지 짧게 적으세요. 없으면 비워 두어도 됩니다."],
  ["evidence","근거 위치","스크린샷, 영상 시각, 반복 횟수, 화면에 표시된 수치를 적으세요."]
];
const findingFields = [
  ["fact","관찰 사실","카메라에 찍히거나 반복으로 확인할 수 있는 사실 한 가지를 적으세요."],
  ["interpretation","해석·가설","그 변화가 플레이에 어떤 영향을 주는지 적고, 추정이라고 표시하세요."],
  ["check","다음 확인","무엇을 바꾸고 무엇을 고정한 뒤 어떤 값을 비교할지 적으세요."],
  ["sentence","기획서에 옮길 한 문장","조건 → 입력 → 바뀐 값 또는 표시 순서로 적으세요. 미확인 수치에는 ‘미확인’을 붙이세요."]
];

const mapleWalkthrough = [
  {
    title:"플레이 중 · 한 장면 메모",
    body:"가상 Lv. 1 기록. 초반 사냥 구간에서 달팽이형 몬스터를 만났다. 접근해 기본 공격을 입력했고, 공격 직후에도 몬스터와 접촉하자 캐릭터의 HP가 줄었다. 가까이 붙어 있으면 맞기 쉬웠다고 느꼈다. 캐릭터가 맞기 전후의 HP와 영상 시각을 함께 남긴다."
  },
  {
    title:"플레이 후 · 사실을 쪼개 분류",
    body:"① ‘첫 사냥 구간에서 달팽이형 몬스터를 만났다’는 콘텐츠·월드의 제공 순서. ② ‘접촉 직후 HP가 감소했다’는 전투·상호작용의 행동별 상태 전이. ‘근접 전투가 어렵다’는 경험 해석에 둔다. 같은 메모를 찾아볼 수 있도록 각각 원본과 연결한다."
  },
  {
    title:"같은 장면 재연 · 규칙 확인",
    body:"같은 맵·몬스터·장비·시작 HP를 유지하고, 캐릭터는 두 조건 모두 공격하지 않는다. 몬스터와 접촉한 경우와 거리를 유지한 경우를 각각 3회 시도한다. 접촉 전후 HP를 기록한다. 그 차이만으로 모든 몬스터의 접촉 판정 또는 무적 시간까지 단정하지 않는다."
  },
  {
    title:"기획서에 옮기기 · 한 칸에 한 규칙",
    body:"전투·상호작용 → 행동별 상태 전이에 한 문장으로 적는다. ‘실험 조건에서 캐릭터가 몬스터와 접촉한 직후 HP가 감소했다. 감소량 산식과 연속 충돌 제한은 미확인.’ 별도 설계를 제안할 때는 ‘피격 뒤 짧은 무적 시간을 둔다’처럼 설계 가정으로 적고 관찰값과 구분한다."
  }
];

const mapleMemoExample = [
  ["플레이 레벨","1"],["시점","첫 세션 03:20 (가상)"],["버전·서버","초기 메이플스토리라고 가정 · 실제 버전 미확인"],
  ["장소·상황","첫 사냥 구간, 몬스터 가까이 접근했다."],["만난 대상","달팽이형 몬스터"],
  ["한 행동과 확인한 결과","기본 공격 입력 → 몬스터와 접촉 → 캐릭터 HP 감소"],
  ["막힌 지점·느낀 점","어느 거리부터 맞는지 알기 어려웠다."],
  ["근거 위치","영상 03:20~03:23의 접촉과 HP 표시를 캡처할 계획. 실제 수치는 미측정."]
];
const mapleFindingExample = [
  ["기획서 장·입력란","전투·상호작용 / 행동별 상태 전이"],
  ["관찰 사실","가상 장면에서 접촉 직후 캐릭터 HP가 감소했다."],
  ["해석·가설","몬스터와의 거리 조절이 중요한 이유일 수 있다."],
  ["다음 확인","같은 맵·몬스터·장비·시작 HP로 접촉 여부만 바꾸고 각 조건을 3회 재연한다. HP 변화와 발생 시점을 비교한다."],
  ["기획서에 옮길 한 문장","해당 조건에서 몬스터와 접촉하면 캐릭터 HP가 감소한다. 감소량과 연속 충돌 처리 방식은 미확인."]
];
function researchExample(entries){
  return `<p class="meta">초기 메이플스토리 Lv. 1을 가정한 작성 예시입니다.</p>
    <dl class="writing-guide">${entries.map(([label,value])=>`<dt>${label}</dt><dd>${value}</dd>`).join("")}</dl>`;
}

function researchMethod(){
  return `<section id="research-method" class="wiki-chapter readiness"><h2>처음 하는 플레이 연구</h2>
    <p>첫 회차에는 규칙을 해석하기 전에 레벨이 바뀌거나, 새 대상을 만나거나, 예상과 다른 결과가 나온 장면만 적으세요. 한 메모는 한 장면으로 남기고, 플레이가 끝나면 분석할 사실을 하나씩 뽑습니다.</p>
    ${flowDiagram(["플레이 메모","사실 1개 분류","재연·검증","기획서 한 칸"],"플레이 연구 전체 흐름")}
    <p><strong>예시 · 초기 메이플스토리를 가정한 Lv. 1 연구.</strong> 아래 장면과 결과는 기록 방법을 설명하기 위한 가상 사례입니다. 실제 구버전의 수치나 판정은 버전과 플레이 근거로 확인하세요.</p>
    <div class="research-steps">${mapleWalkthrough.map(({title,body},index)=>`<div><h3>${title}</h3>${researchFigure(index,title)}<p>${body}</p></div>`).join("")}</div>
    <div class="research-samples"><section><h3>채운 메모</h3>${researchExample(mapleMemoExample)}</section>
      <section><h3>그 메모에서 분류한 사실 하나</h3>${researchExample(mapleFindingExample)}</section></div>
    <p><strong>다음 장면으로 넘어가는 기준.</strong> ‘무슨 일이 있었나’는 근거로 돌아가 확인할 수 있고, ‘왜 그랬나’는 가설로 읽히며, ‘어떻게 만든다’는 조건과 결과를 구현자가 따라갈 수 있으면 됩니다.</p>
    <a class="button" href="#cookie-study">쿠키런 연구 결과 예시</a>
  </section>`;
}

function validResearch(data,gameIds){
  const observations=data.observations ?? [];
  const findings=data.findings ?? [];
  if(!Array.isArray(observations) || !Array.isArray(findings)) return false;
  const observationIds=new Set(observations.map(item=>item?.id));
  const findingIds=new Set(findings.map(item=>item?.id));
  if(observationIds.size!==observations.length || findingIds.size!==findings.length) return false;
  return observations.every(item=>item && safeId(item.id) && gameIds.has(item.game) &&
    ["level","version","session","updated",...observationFields.map(([key])=>key)].every(key=>typeof item[key]==="string")) &&
    findings.every(item=>item && safeId(item.id) && observationIds.has(item.observation) &&
      Number.isInteger(item.chapter) && blueprint[item.chapter]?.fields.some(([key])=>key===item.field) &&
      findingFields.every(([key])=>typeof item[key]==="string"));
}
