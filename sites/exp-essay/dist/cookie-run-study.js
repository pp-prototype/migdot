"use strict";

const cookieStudy = {
  id:"sample-study-cookie-run",
  title:"쿠키런: 오븐브레이크",
  focus:"장애물을 넘는 점프는 언제 젤리를 얻는 선택이 되는가?",
  sources:[
    ["데브시스터즈 게임 소개","https://www.devsisters.com/en/games/cookierun"],
    ["Google Play의 개발사 설명","https://play.google.com/store/apps/details?hl=en&id=com.devsisters.gb"]
  ],
  facts:[
    "개발사는 점프와 슬라이드로 장애물을 피하고 젤리를 모아 점수를 얻는 러닝 게임으로 소개한다.",
    "개발사의 스토어 설명은 에너지가 지속되는 동안 횡스크롤 구간을 달리는 구조를 소개한다."
  ],
  memo:{
    level:"구간 1",session:"가상 작성 예시",version:"공식 소개 기준 · 플레이 버전 미기록",
    place:"낮은 장애물 하나와 그 너머 공중 젤리 한 개가 있다고 가정한 구간.",
    encounter:"낮은 장애물, 공중 젤리, 점프 입력.",
    action:"장애물에 닿기 전에 점프한다. 통과 여부와 직후 젤리 획득 여부를 각각 확인하도록 기록한다.",
    friction:"회피에 성공해도 젤리를 놓칠 수 있는지 확인하고 싶다.",
    evidence:"조작과 수집은 개발사 소개로 확인했다. 배치와 입력 시점별 결과는 실측하지 않았다."
  },
  findings:[
    {
      chapter:2,field:"transitions",fact:"공식 소개에서는 점프와 슬라이드를 장애물 회피 입력으로 설명한다.",
      interpretation:"같은 진행 방향에서도 입력 시점에 따라 장애물과 만날 때의 상태가 달라질 수 있다.",
      check:"같은 장애물과 시작 위치에서 무입력, 기준 점프, 늦은 점프를 비교한다.",
      sentence:"한 구간의 상태 전이를 확인하려면 동일한 위치에서 점프 입력 유무와 시점을 바꾸고 장애물 통과 결과를 비교한다."
    },
    {
      chapter:5,field:"rewards",fact:"공식 소개에서는 젤리 수집이 높은 점수를 얻는 목표와 연결된다.",
      interpretation:"장애물 통과와 젤리 획득을 따로 기록해야 생존에 유리한 입력과 점수에 유리한 입력을 구별할 수 있다.",
      check:"장애물 통과 여부, 젤리 획득 여부, 젤리 획득 전후 점수 차이를 각각 기록한다.",
      sentence:"회피 성공과 젤리 획득을 별도로 판정한다. 한 입력으로 둘 다 일어나는 경우와 하나만 일어나는 경우를 구분한다."
    }
  ],
  design:"관찰을 바탕으로 직접 정한 연습 규칙이다. 장애물은 2틱, 공중 젤리는 3틱에 캐릭터와 같은 위치가 된다. 점프는 지상에서만 시작하며 입력한 틱과 다음 틱 동안 공중에 머문다. 매 틱에는 입력을 처리한 뒤 접촉을 판정한다. 공중이면 낮은 장애물을 통과하고, 젤리 위치에서도 공중이면 젤리 1개와 점수 1점을 얻는다. 지상에서 장애물과 만나면 실패로 즉시 종료한다. 3틱 판정 뒤에 구간을 종료한다.",
  trials:[
    ["무입력","2틱에 지상","장애물 충돌, 즉시 실패"],
    ["1틱에 점프","2틱 공중, 3틱 지상","장애물 통과, 젤리 미획득"],
    ["2틱에 점프","2틱·3틱 모두 공중","장애물 통과, 젤리 1개 및 점수 +1"],
    ["3틱에 점프 계획","2틱에 지상","2틱에 실패로 종료, 3틱 입력 미처리"]
  ]
};

function cookieStudyPage(){
  const trialRows=cookieStudy.trials.map(row=>`<tr>${row.map(value=>`<td>${esc(value)}</td>`).join("")}</tr>`).join("");
  const sampleReady=gameById(cookieStudy.id);
  return `${crumb("연구 결과 예시")}<div class="page-head"><h1>${cookieStudy.title}</h1><div class="page-actions">
    <a class="button" href="#principles/research">연구 방법 보기</a>
    ${sampleReady ? `<a class="button primary" href="#game/${cookieStudy.id}">내 연구 예시 열기</a>` :
      '<button class="primary" data-action="copy-cookie-study">내 연구에 복사</button>'}</div></div>
    <p class="meta">연구 결과 예시 · 장애물과 젤리 한 구간</p>
    <div class="reading blueprint-layout"><article class="panel prose blueprint-article markdown-body">
      <section id="cookie-scope"><h2>연구 질문</h2><p><strong>${cookieStudy.focus}</strong></p>
        <p>쿠키런: 오븐브레이크의 점프·슬라이드와 젤리 수집 중, 낮은 장애물과 공중 젤리를 가정한 짧은 구간만 분석한다. 스킬, 펫, 보물, 성장과 경쟁은 분석 범위 밖으로 둔다.</p>
        <h3>공식 자료로 확인</h3><ul>${cookieStudy.facts.map(fact=>`<li>${esc(fact)}</li>`).join("")}</ul>
        <p>${cookieStudy.sources.map(([label,url])=>`<a target="_blank" rel="noopener noreferrer" href="${url}">${label}</a>`).join(" · ")}</p>
      </section>
      <section id="cookie-memo" class="wiki-chapter"><h2>플레이 메모 한 장</h2>
        <p>아래 메모는 실제 플레이 전에 미리 채운 작성 예시다. 플레이 뒤에는 버전·모드·쿠키와 영상 시각을 기록하고 가정한 내용을 확인한 사실로 바꾼다.</p>
        <dl class="writing-guide">${observationFields.map(([key,label])=>`<dt>${label}</dt><dd>${esc(cookieStudy.memo[key])}</dd>`).join("")}</dl>
      </section>
      <section id="cookie-classify" class="wiki-chapter"><h2>사실 분류와 해석</h2>
        ${visualStructure([
          [["한 구간의 메모","장애물 뒤 공중 젤리","start"]],
          [["통과 여부","충돌했는가?"],["젤리 획득","점수가 바뀌었는가?"]],
          [["전투·상호작용","행동별 상태 전이","result"],["경제·보상","보상·실패 비용","result"]]
        ],[[0,1],[0,2],[1,3],[2,4]],"쿠키런 메모 분류 구조도","한 메모에서 장애물 통과와 보상 획득을 두 자료로 분리한다.")}
        ${cookieStudy.findings.map(item=>`<h3>${blueprint[item.chapter].title} · ${blueprint[item.chapter].fields.find(([key])=>key===item.field)[1]}</h3>
          <dl class="writing-guide"><dt>확인한 사실</dt><dd>${esc(item.fact)}</dd><dt>연구자의 해석</dt><dd>${esc(item.interpretation)}</dd></dl>`).join("")}
      </section>
      <section id="cookie-check" class="wiki-chapter"><h2>재연으로 확인할 것</h2>
        <p>동일한 모드·쿠키·펫·보물 설정과 같은 출발 지점을 고른다. 장애물과 젤리가 이 배치로 나온 구간을 찾은 뒤, 무입력·일찍 점프·늦게 점프를 각각 3회 녹화한다. 입력 프레임, 충돌 여부, 젤리 획득 여부, 획득 전후 점수 차이를 남긴다.</p>
        ${flowDiagram(["동일한 구간 고정","점프 시점만 변경","통과와 획득을 따로 비교"],"쿠키런 재연 흐름")}
        <p><strong>실측 상태:</strong> 아직 미실측. 점프 지속시간, 충돌 범위, 젤리별 점수는 게임에서 확인할 항목으로 남긴다.</p>
      </section>
      <section id="cookie-design" class="wiki-chapter"><h2>작게 구현할 기획안</h2>
        <p><strong>연습 설계 가정.</strong> 아래 틱과 점수는 재현 가능한 연습 문제를 위해 정한 값이다.</p>
        ${visualStructure([
          [["매 틱 입력 처리","점프가 시작되는가?","start"]],
          [["장애물 접촉","지상인가?","decision"]],
          [["지상","구간 실패","review"],["공중","장애물 통과","result"]],
          [["다음 틱의 젤리 판정","공중일 때만 획득과 점수 증가","result"]]
        ],[[0,1],[1,2],[1,3],[3,4]],"연습 설계의 상태 전이","입력을 처리하고 지상 충돌은 실패로 종료한다. 공중으로 통과하면 다음 틱에 젤리 획득 여부를 판정한다.")}
        <h3>행동별 상태 전이</h3><p>${esc(cookieStudy.design)}</p>
        <h3>구현 합격 사례</h3>
        <table><thead><tr><th scope="col">입력</th><th scope="col">기대 상태</th><th scope="col">합격 결과</th></tr></thead><tbody>${trialRows}</tbody></table>
      </section>
      <section id="cookie-result" class="wiki-chapter"><h2>연구 결과와 남은 질문</h2>
        <p>회피와 점수 획득을 분리하면 ‘점프가 성공했다’는 기록을 더 정확하게 쓸 수 있다. 연습 설계에선 일찍 뛰어도 장애물을 넘지만, 젤리 위치까지 공중 상태를 유지하는 타이밍에만 점수를 얻는다. 이 차이가 실제 쿠키런의 해당 구간에도 나타나는지는 위의 재연으로 확인한다.</p>
      </section>
    </article><nav class="panel facts blueprint-side" aria-label="쿠키런 연구 목차"><h2>연구 결과</h2>
      ${[["scope","연구 질문"],["memo","플레이 메모"],["classify","사실 분류"],["check","재연·검증"],["design","작게 구현할 기획안"],["result","결론"]].map(([id,label])=>`<a href="#cookie-study/${id}">${label}</a>`).join("")}
    </nav></div>`;
}

async function copyCookieStudy(){
  if(gameById(cookieStudy.id)){go("#game/"+cookieStudy.id);return;}
  const now=new Date().toISOString();
  const game={
    id:cookieStudy.id,name:cookieStudy.title+" · 연구 예시",version:"공식 소개 기준 · 플레이 버전 미기록",
    target:1,hours:0,objective:cookieStudy.focus,question:"통과와 젤리 획득을 분리해 같은 구간에서 비교할 수 있는가?",
    goals:[{text:"버전, 모드, 쿠키와 위치가 보이는 영상 기록",done:false},{text:"동일 배치에서 점프 시점 세 조건 비교",done:false}],
    chapters:{
      0:{summary:"점프와 슬라이드로 장애물을 피하고 젤리를 모으는 횡스크롤 러너. 짧은 한 구간만 분석하며 공식 확인과 실측, 연습 설계 가정을 구별한다.",updated:now},
      2:{summary:"**직접 정한 연습 규칙**\n\n"+cookieStudy.design,updated:now},
      9:{summary:"| 입력 | 기대 상태 | 합격 결과 |\n| --- | --- | --- |\n"+cookieStudy.trials.map(row=>"| "+row.join(" | ")+" |").join("\n"),updated:now}
    }
  };
  const card=(text,stage,chapter,feeling="")=>({id:gid(),game:game.id,text,stage,feeling,chapter,source:null,hours:0,created:now,updated:now});
  const cards=[
    ...cookieStudy.findings.flatMap(item=>[card(item.fact,"observed",item.chapter),card(item.interpretation,"hypothesis",item.chapter)]),
    card(cookieStudy.findings[1].sentence,"design",5),
    card(cookieStudy.memo.friction,"observed",null,"불편함")
  ];
  if(await commit({...state,games:[...state.games,game],cards:[...cards,...state.cards]},"쿠키런 예시를 내 연구 대상으로 복사했습니다.")) go("#game/"+game.id+"/plan");
}
