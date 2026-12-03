"use strict";

const categories = [
  ["핵심 플레이·규칙","♟","#e5ead8"],["전투·상호작용","⚔","#f2e0d5"],
  ["콘텐츠·월드","◈","#e9e6f3"],["성장·수집","✦","#e6ebd7"],
  ["경제·보상","◉","#f3e9cb"],["UI·연출·피드백","▣","#deebed"],
  ["경쟁·협력·운영","♜","#ede2d5"],["서사·세계관","☾","#e6e2ef"]
];
const iconPaths = {
  plus:"M5 12h14M12 5v14",
  home:"M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  files:"M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  compass:"M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36z",
  book:"M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z",
  bookmark:"m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z",
  search:"M3 11a8 8 0 1 0 16 0a8 8 0 1 0-16 0M21 21l-4.3-4.3",
  download:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  back:"M19 12H5M12 19l-7-7 7-7",
  note:"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8",
  pen:"M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  play:"m7 4 12 8-12 8z",
  game:"M6 12h4M8 10v4M15 13h.01M18 11h.01M17.32 5H6.68a4 4 0 0 0-3.98 3.59L2 15a3 3 0 0 0 5.2 2l1.3-1.5h7l1.3 1.5A3 3 0 0 0 22 15l-.7-6.41A4 4 0 0 0 17.32 5z"
};
function ico(name){
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[name]}"/></svg>`;
}
function num(index){return String(index+1).padStart(2,"0");}
const kinds = {system:"기획 요소", experience:"경험 기록", essay:"경험해석록", video:"영상 시놉시스"};
const fields = {
  system:[["role","역할"],["cost","입력·비용"],["result","결과"],["intent","추정 기획 의도"]],
  experience:[["moment","발생 시점"],["event","현상"],["feeling","감정"],["evidence","근거"],["interpretation","나의 해석"],["alternatives","다른 가능한 해석"]],
  essay:[["identity","이 게임은 무엇인가?"],["loop","핵심 구조와 반복 행동은 무엇인가?"],["fun","왜 재미있는가?"],["friction","무엇이 불편하며 왜 호불호가 갈리는가?"],["distinct","이 게임만의 특색은 무엇인가?"],["value","누구에게 어떤 가치가 있는가?"],["conclusion","나는 무엇을 새롭게 이해했는가?"]],
  video:[["opening","0:00–0:48 · 플레이 시간과 핵심 발견"],["intro","0:48–2:00 · 게임 소개"],["play","2:00–3:30 · 플레이 방법"],["fun","3:30–6:30 · 재미와 근거"],["friction","6:30–8:00 · 불편함과 호불호"],["audience","8:00–9:18 · 추천 대상 및 입문 방법"],["conclusion","9:18–10:00 · 결론"]]
};
const principles = [
  ["연구 개요","게임을 플레이하며 감정과 판단, 행동이 어떻게 변하는지 관찰한다. 그 변화를 일으킨 기획 요소를 찾아 실제 경험과 연결하고, 게임이 사람에게 어떤 가치를 주는지 자신의 언어로 설명한다."],
  ["기본 원칙","재미를 느낀 순간과 불편한 순간을 함께 기록한다. 관찰한 사실, 추정한 기획 의도, 개인적인 감상을 구별한다. 시간, 시도 횟수, 플레이 장면을 근거로 삼고, 취향이 다른 플레이어의 경험도 생각한다."],
  ["연구 방법","게임별로 목표 시간과 핵심 질문을 정한다. 플레이 중 눈에 띈 기획 요소는 이름과 역할부터 적고, 이해가 깊어지면 비용·결과·연결 시스템을 보완한다. 인상적인 경험은 재미·불편함·호불호·특색 중 하나로 기록한다."],
  ["연구의 마무리","300시간을 기본 모델로 삼고 목표와 이해도에 맞춰 조정한다. 누적 50시간마다 기존 기록과 다음 목표를 검토한다. 연구를 마칠 때 핵심 경험과 구조를 설명할 수 있는지 확인하고, 경험해석록과 약 10분 영상 시놉시스로 정리한다."]
];
const gameNames = ["포켓몬스터 챔피언스","라스트 오리진","메이플스토리","카오스 제로 나이트메어","다크 소울즈 1"];
const initial = {
  games:gameNames.map((name,index)=>({id:"game-"+index,name,target:300,hours:0,goals:[]})),
  docs:[
    {id:"sample-1",kind:"system",game:"game-4",category:1,title:"스태미나 시스템",role:"공격과 회피를 연속해서 사용하는 데 제약을 둔다.",cost:"행동할 때 스태미나를 소비한다.",result:"공격을 이어갈지, 다음 회피를 위해 자원을 남길지 선택하게 된다.",intent:"공격 기회를 읽고 자원을 관리하도록 유도한다.",links:[],sample:true},
    {id:"sample-2",kind:"experience",game:"game-4",type:"재미",title:"반복 도전에서 체감한 숙련",moment:"보스 재도전",event:"같은 보스에게 여러 번 도전하며 공격 타이밍을 익혔다.",feeling:"실패는 답답했지만 생존 시간이 길어지면서 다시 도전하고 싶어졌다.",evidence:"가상 데이터 · 15회 도전, 첫 시도 생존 20초, 마지막 시도 180초.",interpretation:"캐릭터 능력치의 변화 없이도 플레이어의 숙련을 느낄 수 있었다.",alternatives:"반복 학습을 선호하지 않는 이용자에게는 피로할 수 있다.",links:["sample-1"],sample:true},
    {id:"sample-3",kind:"system",game:"game-3",category:3,title:"카드 선택과 덱 성장",role:"전투 사이의 카드 선택이 다음 전투의 행동 가능성을 바꾼다.",intent:"선택의 누적을 통해 플레이마다 다른 빌드를 경험하게 한다.",links:[],sample:true}
  ]
};
const handbookOverview = principles.map(([label,body],index)=>[`overview-${index}`,label,body]);
function handbookChapter(index){
  const {rule,fields}=blueprint[index];
  return [[`chapter-${index}-rule`,"작성 원칙",rule],...fields.map(([key,label,prompt])=>[`chapter-${index}-${key}`,label,prompt])];
}
const handbookKeys = new Set([
  ...handbookOverview,
  ...blueprint.flatMap((_,index)=>handbookChapter(index))
].map(([key])=>key));
function handbookValue(key,fallback){
  return state.handbook?.[key] ?? fallback;
}
function chapterGuidance(index){
  return handbookChapter(index).map(([key,label,value])=>[key,label,handbookValue(key,value)]);
}
const exampleIntro = [["name","예시 제목",exampleGame.name],["scope","분석 범위",cookieExampleScope]];
function exampleFields(index){
  const values=cookieChapters[index];
  return [...blueprint[index].fields.map(([key,label])=>[`chapter-${index}-${key}`,label,values[key]]),
    [`chapter-${index}-capture`,"사진",""]];
}
const exampleKeys = new Set([...exampleIntro,...blueprint.flatMap((_,index)=>exampleFields(index))].map(([key])=>key));
function exampleValue(key,fallback){
  return state.cookieExample?.[key] ?? fallback;
}
function exampleChapterValue(index,key){
  const fallback=key==="capture" ? "" : cookieChapters[index][key];
  return exampleValue(`chapter-${index}-${key}`,fallback);
}
function currentExample(){
  return {
    ...exampleGame,
    name:exampleValue("name",exampleGame.name),
    scope:exampleValue("scope",cookieExampleScope),
    blueprint:blueprint.map(({fields},index)=>Object.fromEntries(fields.map(([key])=>[key,exampleChapterValue(index,key)])))
  };
}
function validOverrides(values,keys){
  return values === undefined || Boolean(values && typeof values==="object" &&
    !Array.isArray(values) && Object.entries(values).every(([key,value])=>keys.has(key) && typeof value==="string"));
}
const key = "exp=essay/v1";
const types = ["재미","불편함","호불호","특색"];
const safeId = value => typeof value === "string" && /^[\w-]+$/.test(value);
function valid(data){
  if(!data || !Array.isArray(data.games) || !Array.isArray(data.docs)) return false;
  if(!validImages(data.images)) return false;
  if(!validOverrides(data.handbook,handbookKeys) || !validOverrides(data.example,exampleKeys) || !validOverrides(data.cookieExample,exampleKeys) ||
    (data.cookieExample?.name !== undefined && !data.cookieExample.name.trim())) return false;
  const ids = new Set(data.games.map(game=>game?.id));
  const docIds = new Set(data.docs.map(doc=>doc?.id));
  return ids.size === data.games.length && docIds.size === data.docs.length && validResearch(data,ids) &&
    data.games.every(game=>game && safeId(game.id) && typeof game.name === "string" &&
      Number.isFinite(game.target) && game.target > 0 && Number.isFinite(game.hours) && game.hours >= 0 &&
      (game.blueprint === undefined || game.blueprint && typeof game.blueprint === "object" &&
        !Array.isArray(game.blueprint) && Object.entries(game.blueprint).every(([index,values])=>
          /^\d+$/.test(index) && Number(index) < blueprint.length && values && typeof values === "object" &&
          !Array.isArray(values) && Object.entries(values).every(([key,value])=>
            blueprint[Number(index)].fields.some(([field])=>field===key) && typeof value==="string"))) &&
      Array.isArray(game.goals) && game.goals.every(goal=>goal && typeof goal.text === "string" && typeof goal.done === "boolean")) &&
    data.docs.every(doc=>doc && safeId(doc.id) && ids.has(doc.game) && Object.hasOwn(kinds,doc.kind) &&
      typeof doc.title === "string" && Array.isArray(doc.links) && doc.links.every(id=>docIds.has(id)) &&
      (doc.kind !== "system" || Number.isInteger(doc.category) && Boolean(categories[doc.category])) &&
      (doc.kind !== "experience" || types.includes(doc.type)));
}
const $ = id => document.getElementById(id);
let state;
let hub;
let saving=false;
const embedded=document.body.hasAttribute("data-essay-hub");
let loadError=false;
function loadLocal(){
  try {
    const raw=localStorage.getItem(key);
    state=raw ? JSON.parse(raw) : structuredClone(initial);
    if(!valid(state)) throw new Error("Invalid data");
  } catch {
    state=structuredClone(initial);
    loadError=true;
  }
}
const esc = value => String(value ?? "").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const gid = () => globalThis.crypto?.randomUUID?.() ?? "item-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const gameById = id => state.games.find(game=>game.id===id);
const docById = id => state.docs.find(doc=>doc.id===id);
let toastTimer;
function notify(message){
  $("toast").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>$("toast").textContent="",4000);
}
async function commit(next,message){
  if(saving){notify("저장 중입니다. 잠시 기다려 주세요.");return false;}
  next=savedImages(next);
  if(hub?.save){
    saving=true;
    notify("계정에 저장 중…");
    try {
      const result=await hub.save(next);
      if(result!=="saved"){
        notify(result==="conflict" ? "다른 창에서 기록이 변경되었습니다. 작성 내용을 복사한 뒤 다시 열어 주세요." : "계정에 저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
        return false;
      }
    }catch{
      notify("계정에 저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
      return false;
    }finally{
      saving=false;
    }
  }else if(!embedded){
    try {localStorage.setItem(key,JSON.stringify(next));}
    catch {notify("저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.");return false;}
  }
  state=next;
  if(message) notify(message);
  return true;
}
function route(){
  const [page,id,chapter,field] = location.hash.slice(1).split("/");
  return {page:page || "home",id,chapter,field};
}
function go(hash){
  if(location.hash === hash) render();
  else location.hash = hash;
}
function displayDate(date){
  const parsed = new Date(date);
  return Number.isNaN(+parsed) ? "" : new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",month:"short",day:"numeric"}).format(parsed);
}
function badge(content){
  return `<span class="badge" aria-hidden="true">${content}</span>`;
}
function crumb(text){return `<div class="crumb"><a href="#home">위키 홈</a> &nbsp;/&nbsp; ${text}</div>`;}
function section(title,body,id){return `<section${id ? ` id="${id}"` : ""}><h2>${esc(title)}</h2><p>${esc(body)}</p></section>`;}
function row(doc){
  const mark = doc.kind === "system" ? `<span class="num">${num(doc.category)}</span>` : ico({experience:"note",essay:"pen",video:"play"}[doc.kind]);
  return `<a class="row" href="#doc/${doc.id}">${badge(mark)}<span><strong>${esc(doc.title)}</strong><small>${esc(gameById(doc.game)?.name)} · ${kinds[doc.kind]}${doc.sample ? " · 예시" : doc.updated ? " · "+displayDate(doc.updated) : ""}</small></span></a>`;
}
function rows(docs,empty="아직 등록된 문서가 없습니다."){
  return docs.length ? docs.map(row).join("") : `<p class="empty">${empty}</p>`;
}
function home(){
  return `${crumb("연구 아카이브")}
    <section class="hero"><div><div class="eyebrow">플레이 연구 노트</div><h1>게임 경험 연구 위키</h1><p>플레이에서 발견한 기획 요소를 기록하고,<br>경험을 나만의 언어로 해석하는 연구 작업실</p><div class="page-actions"><a class="button" href="#example">완성 예시 읽기</a><a class="button" href="#cookie-study">쿠키런 연구 예시</a><a class="button" href="#principles">작성 원칙 보기</a></div></div></section>
    <div class="summary">${Object.entries(kinds).map(([kind,label])=>`<a class="panel" href="#kind/${kind}"><strong>${state.docs.filter(doc=>doc.kind===kind).length}</strong> ${label}</a>`).join("")}</div>
    <div class="overview block"><section><div class="section-head"><h2>기획 요소 색인</h2><a href="#kind/system">기획 요소 전체</a></div><div class="panel grid">
    ${categories.map(([label],index)=>`<a class="catalog" href="#category/${index}">${badge(`<span class="num">${num(index)}</span>`)}<span><strong>${label}</strong><small>${state.docs.filter(doc=>doc.kind==="system"&&doc.category===index).length}개 문서</small></span></a>`).join("")}</div></section>
    <section><div class="section-head"><h2>최근 기획서 업데이트</h2></div><div class="panel">${recentUpdates()}</div></section></div>
    <section class="block"><div class="section-head"><h2>연구 대상</h2><button data-action="new-game">${ico("plus")} 게임 추가</button></div><div class="game-grid">
    ${state.games.map(game=>`<a class="catalog" href="#game/${game.id}">${badge(ico("game"))}<span><strong>${esc(game.name)}</strong><small>${game.hours} / ${game.target}시간</small></span></a>`).join("")}</div></section>`;
}
function documentChapter(doc){
  return doc.kind==="system" ? doc.category+1 : doc.kind==="experience" ? 9 : "appendix";
}
function recentUpdates(){
  const changes = [
    ...state.docs.filter(doc=>typeof doc.updated==="string" && doc.updated).map(doc=>({
      game:gameById(doc.game),index:documentChapter(doc),title:doc.title,updated:doc.updated
    })),
    ...state.games.flatMap(game=>Object.entries(game.chapterUpdates || {}).filter(([index,updated])=>
      /^\d+$/.test(index) && Number(index)<blueprint.length && typeof updated==="string"
    ).map(([index,updated])=>({game,index,title:blueprint[index].title,updated})))
  ].sort((a,b)=>b.updated.localeCompare(a.updated)).slice(0,5);
  return changes.length ? changes.map(({game,index,title,updated})=>
    `<a class="row" href="#game/${game.id}/${index}">${badge(ico("files"))}<span><strong>${esc(title)}</strong><small>${esc(game.name)} · ${index==="appendix" ? "부록" : blueprint[index].title} · ${displayDate(updated)}</small></span></a>`
  ).join("") : '<p class="empty">작성한 항목이 여기에 표시됩니다. 선택하면 해당 게임 기획서의 항목을 열 수 있습니다.</p>';
}

let filters = {kind:"",game:""};
function options(entries,selected){
  return entries.map(([val,label])=>`<option value="${esc(val)}"${String(val)===String(selected) ? " selected" : ""}>${esc(label)}</option>`).join("");
}
function wiki(page,id){
  const query = $("search").value.trim().toLowerCase();
  const kind = page==="kind" && Object.hasOwn(kinds,id) ? id : filters.kind;
  const category = page==="category" && /^[0-7]$/.test(id) ? categories[Number(id)] : null;
  const title = query ? "검색 결과" : category?.[0] || kinds[kind] || "전체 문서";
  const docs = state.docs.filter(doc=>{
    if(kind && doc.kind!==kind || filters.game && doc.game!==filters.game || category && (doc.kind!=="system" || doc.category!==Number(id))) return false;
    return !query || [gameById(doc.game)?.name,kinds[doc.kind],categories[doc.category]?.[0],...Object.values(doc)].join(" ").toLowerCase().includes(query);
  });
  const guide = query && (!kind || kind==="") && !filters.game && !category &&
    ["연구 원칙서","플레이 메모 분류 연구 방법",...mapleWalkthrough.map(step=>step.title+" "+step.body),...handbookOverview.flatMap(([key,label,value])=>[label,handbookValue(key,value)]),
      ...blueprint.flatMap((chapter,index)=>[chapter.title,...chapterGuidance(index).flatMap(([,label,value])=>[label,value])])].join(" ").toLowerCase().includes(query);
  return `${crumb(esc(title))}<div class="page-head"><h1>${esc(title)}</h1><button data-action="new-doc" class="primary">${ico("plus")} 문서 작성</button></div>
    <div class="filters"><select id="kind-filter" aria-label="문서 유형">${options([["","모든 문서 유형"],...Object.entries(kinds)],category ? "system" : kind)}</select>
    <select id="game-filter" aria-label="연구 대상">${options([["","모든 게임"],...state.games.map(game=>[game.id,game.name])],filters.game)}</select></div>
    <p class="meta">${docs.length + Number(guide)}개 문서</p><div class="panel block">${guide ? '<a class="row" href="#principles"><strong>연구 원칙서</strong></a>' : ""}${guide && !docs.length ? "" : rows(docs,query ? "검색어와 일치하는 문서가 없습니다." : "이 분류에 등록된 문서가 없습니다.")}</div>`;
}
function markdown(game,docs){
  const header = game?.id==="example" ? `# ${game.name}\n\n${game.scope}\n\n${cookieStudy.sources.map(([label,url])=>`[${label}](${url})`).join(" · ")}\n\n` : game ? `# ${game.name}\n\n- 버전: ${game.version||""}\n- 플레이 시간: ${game.hours} / ${game.target}시간\n- 목표: ${game.objective||""}\n- 핵심 질문: ${game.question||""}\n${game.goals.map(goal=>`- [${goal.done?"x":" "}] ${goal.text}`).join("\n")}\n\n` : "";
  const chapters = game ? blueprint.map((chapter,index)=>{
    const content = chapter.fields.filter(([key])=>game.blueprint?.[index]?.[key])
      .map(([key,label])=>`### ${label}\n\n${game.blueprint[index][key]}\n\n`).join("");
    const capture=game.id==="example" ? exampleChapterValue(index,"capture") : "";
    const image=capture ? `### 사진\n\n${capture}\n\n` : "";
    return content || image ? `## ${chapter.title}\n\n${content}${image}` : "";
  }).join("") : "";
  return header+chapters+docs.map(doc=>{
    const links = doc.links.map(id=>docById(id)?.title).filter(Boolean);
    const label = doc.kind==="system" ? categories[doc.category][0] : doc.kind==="experience" ? doc.type : kinds[doc.kind];
    return `## ${doc.title}\n\n- ${label}${doc.sample ? " · 예시" : ""}\n\n`+
      fields[doc.kind].filter(([key])=>doc[key]).map(([key,label])=>`### ${label}\n\n${doc[key]}\n\n`).join("")+
      (links.length ? `### 연결 문서\n\n${links.map(title=>"- "+title).join("\n")}\n\n` : "");
  }).join("");
}
function documentPage(doc){
  const game = gameById(doc.game);
  const items = fields[doc.kind].filter(([key])=>doc[key]);
  const related = state.docs.filter(other=>other.id!==doc.id && (doc.links.includes(other.id)||other.links.includes(doc.id)));
  return `${crumb(`<a href="#game/${game.id}">${esc(game.name)}</a> &nbsp;/&nbsp; <a href="#kind/${doc.kind}">${kinds[doc.kind]}</a>`)}
  <div class="page-head"><h1>${esc(doc.title)}</h1><div class="page-actions"><a class="button" href="#game/${game.id}/${documentChapter(doc)}">통합 기획서에서 보기</a><button data-action="export-doc">Markdown</button><button class="primary" data-action="edit-doc">문서 편집</button></div></div>
  <p class="meta">${kinds[doc.kind]}${doc.sample ? " · 작성 예시" : ""}${doc.updated ? " · 수정 "+displayDate(doc.updated) : ""}</p>
  <div class="reading"><article class="panel prose">${items.length ? items.map(([key,label])=>`<section class="markdown-body" id="section-${key}"><h2>${label}</h2>${renderEssayMarkdown(doc[key])}</section>`).join("") : '<p class="muted">본문을 작성할 수 있습니다.</p>'}</article>
  <aside class="panel facts"><h2>문서 정보</h2><dl><dt>게임</dt><dd><a href="#game/${game.id}">${esc(game.name)}</a></dd>
  ${doc.kind==="system" ? `<dt>분류</dt><dd><a href="#category/${doc.category}">${categories[doc.category][0]}</a></dd>` : doc.kind==="experience" ? `<dt>경험 유형</dt><dd>${esc(doc.type)}</dd>` : ""}</dl>
  ${items.length ? `<div class="block"><h2>목차</h2>${items.map(([key,label])=>`<a href="#section-${key}" data-section="${key}">${label}</a>`).join("")}</div>` : ""}</aside></div>
  ${related.length ? `<section class="block"><div class="section-head"><h2>연결 문서</h2></div><div class="panel">${rows(related)}</div></section>` : ""}`;
}
function chapterPage(game,chapter,index,example){
  const contents = game.blueprint?.[index] || {};
  const notes = example ? [] : state.docs.filter(doc=>doc.game===game.id && documentChapter(doc)===index);
  const written = chapter.fields.filter(([key])=>contents[key]);
  return `<section class="wiki-chapter" id="chapter-${index}">
    <div class="section-head"><h2>${index+1}. ${chapter.title}</h2>${example ?
      `<button data-action="edit-example" data-index="${index}" aria-label="${chapter.title} 예시 편집">예시 편집</button>` :
      `<button data-action="edit-chapter" data-index="${index}">${written.length ? "항목 편집" : "항목 작성"}</button>`}</div>
    ${example ? chapterFlow(index) : ""}
    ${chapter.fields.map(([key,label])=>{
      const sources=example ? "" : chapterSources(game,index,key);
      return contents[key] || sources ? `<div class="chapter-field markdown-body" id="chapter-${index}-${key}"><h3>${label}</h3>
        ${contents[key] ? renderEssayMarkdown(contents[key]) : '<p class="muted">기획서 문장이 아직 작성되지 않았습니다.</p>'}
        ${sources ? `<details class="chapter-sources"><summary>연결된 플레이 근거</summary><ul>${sources}</ul></details>` : ""}</div>` : "";
    }).join("")}
    ${!example && !written.length && !chapter.fields.some(([key])=>chapterSources(game,index,key)) ?
      `<p class="muted">${chapter.fields.map(([,label])=>label).join(" · ")}을 기록할 수 있습니다.</p>` : ""}
    ${example ? captureGuide(index) : ""}
    ${notes.length ? `<div class="chapter-notes"><h3>연결된 연구 기록</h3><div class="panel">${rows(notes)}</div></div>` : ""}</section>`;
}
function gamePage(game,example=false){
  const docs = example ? [] : state.docs.filter(doc=>doc.game===game.id);
  const appendix = docs.filter(doc=>documentChapter(doc)==="appendix");
  const progress = example ? 0 : Math.min(100,Math.round(game.hours/game.target*100));
  const written = blueprint.filter((chapter,index)=>chapter.fields.some(([key])=>game.blueprint?.[index]?.[key])).length;
  const toc = blueprint.map((chapter,index)=>`<a href="#${example ? "example" : "game/"+game.id}/${index}" data-chapter-link="${index}">${index+1}. ${chapter.title}</a>`).join("");
  return `${crumb(example ? "완성 예시" : "연구 대상")}
  <div class="page-head"><h1>${esc(game.name)}</h1><div class="page-actions">
    ${example ? `<a class="button" href="#cookie-study">쿠키런 연구 과정</a><a class="button" href="#principles">항목별 작성 원칙</a><button data-action="export-example">Markdown</button><button class="primary" data-action="edit-example">예시 소개 편집</button>` :
    `<a class="button" href="#research/${game.id}">플레이 메모</a><button data-action="export-game">Markdown</button><button data-action="edit-game">계획 편집</button>`}</div></div>
  <p class="meta">통합 게임 기획서 · ${example ? "완성 예시" : `작성한 항목 ${written} / ${blueprint.length}`}</p>
  ${example ? `<div class="panel example-scope markdown-body">${renderEssayMarkdown(game.scope)}
    <p>${cookieStudy.sources.map(([label,url])=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`).join(" · ")}</p></div>` : ""}
  <div class="reading blueprint-layout">
    <article class="panel prose blueprint-article">
      ${blueprint.map((chapter,index)=>chapterPage(game,chapter,index,example)).join("")}
      ${example ? "" : `<section class="wiki-chapter" id="chapter-appendix"><div class="section-head"><h2>부록 · 경험해석록과 영상</h2><button data-action="new-doc" data-kind="essay">${ico("plus")} 결과물 작성</button></div><div class="panel">${rows(appendix)}</div></section>`}
    </article>
    <aside class="blueprint-side"><nav class="panel facts" aria-label="기획서 목차"><h2>목차</h2>${toc}${example ? "" : `<a href="#game/${game.id}/appendix" data-chapter-link="appendix">부록 · 경험해석록과 영상</a>`}</nav>
    ${example ? "" : `<div class="panel facts research-plan"><h2>연구 계획</h2><p><strong>${game.hours}</strong> / ${game.target}시간</p><div class="progress" role="progressbar" aria-label="목표 시간 진행률" aria-valuenow="${progress}"><div style="width:${progress}%"></div></div><button data-action="log-hours">${ico("plus")} 플레이 시간</button>
      <dl>${game.version ? `<dt>연구 버전</dt><dd>${esc(game.version)}</dd>` : ""}${game.objective ? `<dt>연구 목표</dt><dd class="markdown-body">${renderEssayMarkdown(game.objective)}</dd>` : ""}${game.question ? `<dt>핵심 질문</dt><dd class="markdown-body">${renderEssayMarkdown(game.question)}</dd>` : ""}</dl>
      <div class="checks">${game.goals.map((goal,index)=>`<label><input type="checkbox" data-goal="${index}"${goal.done ? " checked" : ""}>${esc(goal.text)}</label>`).join("")}</div></div>`}
    </aside>
  </div>`;
}
function principlesPage(){
  return `${crumb("연구 원칙서")}<div class="page-head"><h1>연구 원칙서</h1><div class="page-actions">
    <a class="button" href="#example">완성 예시 읽기</a><button class="primary" data-action="edit-handbook">공통 원칙 편집</button></div></div>
  <div class="reading blueprint-layout"><article class="panel prose blueprint-article">
    ${handbookOverview.map(([key,label,value],index)=>`<section><h2>${label}</h2><div class="markdown-body">${renderEssayMarkdown(handbookValue(key,value))}</div>
      ${flowDiagram(principleFlows[index],label+" 도식")}</section>`).join("")}
    ${researchMethod()}
    ${readinessGuide()}
    ${blueprint.map((chapter,index)=>{
      const [[,,rule],...guides]=chapterGuidance(index);
      return `<section class="wiki-chapter" id="chapter-${index}"><div class="section-head"><h2>${index+1}. ${chapter.title}</h2>
        <button data-action="edit-handbook" data-index="${index}" aria-label="${chapter.title} 작성 지침 편집">지침 편집</button></div>
        <div class="markdown-body">${renderEssayMarkdown(rule)}</div>
        ${chapterFlow(index)}
        <dl class="writing-guide">${guides.map(([,label,prompt],fieldIndex)=>`<dt>${label}</dt><dd><div class="markdown-body">${renderEssayMarkdown(prompt)}</div>
          ${fieldDiagram(index,chapter.fields[fieldIndex][0],label)}</dd>`).join("")}</dl>
        <a class="button" href="#example/${index}">이 항목의 작성 예시</a></section>`;
    }).join("")}
  </article><nav class="panel facts blueprint-side" aria-label="작성 원칙 목차"><h2>항목별 작성 원칙</h2>
  <a href="#principles/research">처음 하는 플레이 연구</a>
  <a href="#principles/check">구현 가능성 점검</a>
  ${blueprint.map((chapter,index)=>`<a href="#principles/${index}" data-chapter-link="${index}">${index+1}. ${chapter.title}</a>`).join("")}</nav></div>`;
}
function focusChapter(){
  const {page,id,chapter,field}=route();
  if(page==="cookie-study"){
    const target=$("cookie-"+id);
    if(!target) return false;
    target.scrollIntoView({block:"start"});
    return true;
  }
  if(!["game","example","principles"].includes(page)) return false;
  const index=page==="game" ? chapter : id;
  if(!(/^\d+$/.test(index) || index==="appendix" || page==="principles" && ["check","research"].includes(index))) return false;
  const target=index==="research" ? $("research-method") : index==="check" ? $("implementation-check") :
    (field ? $("chapter-"+index+"-"+field) : null) || $("chapter-"+index);
  if(!target) return false;
  target.scrollIntoView({block:"start"});
  return true;
}
function render(){
  const {page,id,chapter}=route();
  $("games").innerHTML = `<div class="nav-label">연구 대상 <button data-action="new-game" aria-label="연구 대상 추가">${ico("plus")}</button></div>`+
    state.games.map(game=>`<a data-nav="game/${game.id}" href="#game/${game.id}"><i aria-hidden="true"></i> ${esc(game.name)}</a>`).join("");
  const nav = ["wiki","category","kind","search","doc"].includes(page) ? "wiki" : ["game","research"].includes(page) ? "game/"+id : page;
  document.querySelectorAll("[data-nav]").forEach(link=>{
    const active = link.dataset.nav===nav;
    link.classList.toggle("active",active);
    if(active) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  if(page==="home") $("main").innerHTML=home();
  else if(["wiki","category","kind","search"].includes(page)) $("main").innerHTML=wiki(page,id);
  else if(page==="doc" && docById(id)) $("main").innerHTML=documentPage(docById(id));
  else if(page==="game" && gameById(id)) $("main").innerHTML=gamePage(gameById(id));
  else if(page==="research" && gameById(id)) $("main").innerHTML=researchPage(gameById(id),chapter);
  else if(page==="principles") $("main").innerHTML=principlesPage();
  else if(page==="example") $("main").innerHTML=gamePage(currentExample(),true);
  else if(page==="cookie-study") $("main").innerHTML=cookieStudyPage();
  else $("main").innerHTML=`${crumb("문서를 찾을 수 없음")}<p class="empty">선택한 문서가 없습니다. <a class="button" href="#wiki">전체 문서</a></p>`;
}
const dialog = $("dialog");
function modal(title,body,submit,action="저장",extra=""){
  dialog.innerHTML=`<form><div class="dialog-head"><h2 id="dialog-title">${title}</h2><button type="button" data-close aria-label="닫기">×</button></div><div class="dialog-body">${body}</div><div class="dialog-foot">${extra}<button type="button" data-close>닫기</button>${submit ? `<button class="primary">${action}</button>` : ""}</div></form>`;
  dialog.querySelectorAll("[data-close]").forEach(button=>button.onclick=()=>dialog.close());
  dialog.querySelector("form").onsubmit=event=>{
    event.preventDefault();
    submit?.(new FormData(event.currentTarget));
  };
  if(!dialog.open) dialog.showModal();
}
const input = (name,label,value="",attributes="") => `<label>${label}<input name="${name}" value="${esc(value)}" ${attributes}></label>`;
const select = (name,label,entries,value) => `<label>${label}<select name="${name}">${options(entries,value)}</select></label>`;
const fieldValue = (data,name) => String(data.get(name) ?? "").trim();

function gameEditor(game){
  editScreen({
    title:game?"연구 계획 편집":"연구 대상 추가",
    context:game?.name || "연구 계획",
    body:input("name","게임 이름",game?.name,'required maxlength="100"')+
    `<div class="form-grid">${input("version","연구 버전",game?.version)}${input("target","목표 시간",game?.target ?? 300,'type="number" min="0.01" step="0.01" required')}</div>`+
    input("hours","누적 플레이 시간",game?.hours ?? 0,'type="number" min="0" step="0.01" required')+
    markdownField("objective","연구 목표",game?.objective,"",false,flowDiagram(planFlows.objective,"연구 목표 작성 도식"))+
    markdownField("question","핵심 질문",game?.question,"",false,flowDiagram(planFlows.question,"핵심 질문 작성 도식"))+
    markdownField("goals","단계별 목표",game?.goals.map(goal=>goal.text).join("\n"),"한 줄에 목표를 하나씩 적으세요.",false,flowDiagram(planFlows.goals,"단계별 목표 작성 도식")),
    preview:data=>{
      const goals=fieldValue(data,"goals").split("\n").filter(line=>line.trim());
      return `<h1>${esc(fieldValue(data,"name") || "게임 이름")}</h1><p class="meta">${esc(fieldValue(data,"hours"))} / ${esc(fieldValue(data,"target"))}시간</p>`+
        writingSections([["objective","연구 목표"],["question","핵심 질문"]],data)+
        (goals.length ? `<section><h2>단계별 목표</h2><ul>${goals.map(goal=>`<li>${esc(goal)}</li>`).join("")}</ul></section>` : "");
    },
    example:()=>({title:"작성 예시 · 연구 계획",body:renderEssayMarkdown(cookiePlanExample)}),
    submit:async (data,finish)=>{
      const name = fieldValue(data,"name");
      if(!name){notify("게임 이름을 입력해 주세요.");return;}
      const nextGame = {
        ...game, id:game?.id || gid(), name, target:Number(data.get("target")), hours:Number(data.get("hours")),
        version:fieldValue(data,"version"), objective:fieldValue(data,"objective"), question:fieldValue(data,"question"),
        goals:fieldValue(data,"goals").split("\n").map(text=>text.trim()).filter(Boolean)
          .map(text=>({text,done:game?.goals.some(goal=>goal.text===text&&goal.done) ?? false}))
      };
      const games = game ? state.games.map(item=>item.id===game.id ? nextGame : item) : [...state.games,nextGame];
      if(await commit({...state,games},"연구 계획을 저장했습니다.")) finish("#game/"+nextGame.id);
    }
  });
}
function handbookEditor(index){
  const chapter=index===undefined ? null : blueprint[index];
  const entries=chapter ? handbookChapter(index) : handbookOverview;
  const title=chapter ? chapter.title+" 작성 지침" : "공통 연구 원칙";
  editScreen({
    title,
    context:"연구 원칙서",
    body:entries.map(([key,label,value],fieldIndex)=>{
      const diagram=chapter ? (fieldIndex===0 ? chapterFlow(index) : fieldDiagram(index,chapter.fields[fieldIndex-1][0],label))
        : flowDiagram(principleFlows[fieldIndex],label+" 도식");
      return markdownField(key,label,handbookValue(key,value),"",false,diagram);
    }).join(""),
    preview:data=>`<h1>${esc(title)}</h1>`+writingSections(entries,data),
    example:chapter ? ()=>({title:`작성 예시 · ${chapter.title}`,body:chapterExample(index)}) : undefined,
    submit:async (data,finish)=>{
      const handbook={...state.handbook};
      for(const [key,,fallback] of entries){
        const value=fieldValue(data,key);
        if(value===fallback) delete handbook[key];
        else handbook[key]=value;
      }
      if(await commit({...state,handbook},"연구 원칙서를 저장했습니다.")){
        finish(chapter ? "#principles/"+index : "#principles");
      }
    },
    action:"원칙서 저장"
  });
}
function exampleEditor(index){
  const chapter=index===undefined ? null : blueprint[index];
  const entries=chapter ? exampleFields(index) : exampleIntro;
  const textFields=chapter ? entries : entries.slice(1);
  const title=chapter ? chapter.title+" 예시" : "완성 예시 소개";
  editScreen({
    title,
    context:"완성 예시",
    body:(chapter ? "" : input("name","예시 제목",currentExample().name,'required maxlength="160"'))+
      textFields.map(([key,label,value],fieldIndex)=>{
        if(chapter && key.endsWith("-capture")){
          return markdownField(key,label,exampleValue(key,value),"업로드 버튼을 누르거나 사진을 이 입력란에 끌어놓으세요.",false,"",true);
        }
        const diagram=chapter ? fieldDiagram(index,chapter.fields[fieldIndex][0],label) :
          flowDiagram(["분석 대상","적용할 규칙","가정과 제외 범위"],label+" 작성 도식");
        return markdownField(key,label,exampleValue(key,value),"",false,diagram);
      }).join(""),
    preview:data=>`<h1>${esc(chapter ? chapter.title : fieldValue(data,"name") || "예시 제목")}</h1>`+writingSections(textFields,data),
    submit:async (data,finish)=>{
      if(!chapter && !fieldValue(data,"name")){notify("예시 제목을 입력해 주세요.");return;}
      const example={...state.cookieExample};
      for(const [key,,fallback] of entries){
        const value=fieldValue(data,key);
        if(value===fallback) delete example[key];
        else example[key]=value;
      }
      if(await commit({...state,cookieExample:example},"완성 예시를 저장했습니다.")){
        finish(chapter ? "#example/"+index : "#example");
      }
    },
    action:"예시 저장"
  });
}
function chapterEditor(game,index,finding){
  const chapter=blueprint[index];
  if(!game || !chapter) return;
  const [[,,rule],...guides]=chapterGuidance(index);
  const existing=game.blueprint?.[index] || {};
  const source=finding ? observationById(finding.observation) : null;
  const sentence=finding && (finding.sentence || finding.fact);
  const values={...existing};
  if(sentence && !String(existing[finding.field] || "").split("\n\n").includes(sentence)){
    values[finding.field]=[existing[finding.field],sentence].filter(Boolean).join("\n\n");
  }
  const {form}=editScreen({
    title:chapter.title,
    context:game.name+" · 통합 기획서",
    body:(rule ? `<div class="chapter-rule markdown-body">${renderEssayMarkdown(rule)}</div>` : "")+
      chapterFlow(index)+(source ? `<p class="chapter-rule">플레이 메모에서 가져온 문장을 확인한 뒤 저장하세요. <a href="#research/${game.id}/${source.id}" target="_blank" rel="noopener">원본 메모 열기</a></p>` : "")+
      chapter.fields.map(([key,label],fieldIndex)=>
        markdownField(key,label,values[key],guides[fieldIndex][2],true,fieldDiagram(index,key,label))).join(""),
    preview:data=>`<h1>${chapter.title}</h1>`+writingSections(chapter.fields,data),
    example:(_,field)=>({title:`작성 예시 · ${chapter.title}`,body:chapterExample(index,field)}),
    submit:async (data,finish)=>{
      const values=Object.fromEntries(chapter.fields.map(([key])=>[key,fieldValue(data,key)]).filter(([,value])=>value));
      const current=gameById(game.id);
      const saved={...current,blueprint:{...current.blueprint,[index]:values},chapterUpdates:{...current.chapterUpdates}};
      if(Object.keys(values).length) saved.chapterUpdates[index]=new Date().toISOString();
      else delete saved.chapterUpdates[index];
      const games=state.games.map(item=>item.id===game.id ? saved : item);
      if(await commit({...state,games},"통합 기획서에 반영했습니다.")) finish("#game/"+game.id+"/"+index+(finding ? "/"+finding.field : ""));
    },
    action:"기획서에 반영"
  });
  if(finding) form.elements.namedItem(finding.field)?.focus();
}
function editor(doc,{game="",kind="system",category=0}={}){
  if(!state.games.length){gameEditor();return;}
  const draft = doc || {game:game || state.games[0].id,kind,category,links:[]};
  let selected = draft.kind;
  const {form,refresh,finish}=editScreen({
    title:doc?"문서 편집":"새 문서",
    context:"연구 기록",
    body:`<div class="form-grid">${select("game","연구 대상",state.games.map(game=>[game.id,game.name]),draft.game)}${doc ? `<label>문서 유형<span>${kinds[draft.kind]}</span></label>` : select("kind","문서 유형",Object.entries(kinds),draft.kind)}</div>`+
    input("title","문서 제목",draft.title,'required maxlength="160"')+'<div id="editor-fields" class="writing-fields"></div>',
    preview:data=>`<h1>${esc(fieldValue(data,"title") || "문서 제목")}</h1><p class="meta">${esc(gameById(data.get("game"))?.name)} · ${kinds[selected]}</p>`+writingSections(fields[selected],data),
    example:(data,field)=>noteExample(selected,data.get("category") ?? draft.category ?? 0,field),
    submit:async (data,finish)=>{
      const title = fieldValue(data,"title");
      const selected = doc?.kind || data.get("kind");
      if(!title){notify("문서 제목을 입력해 주세요.");return;}
      const item = {id:doc?.id || gid(),kind:selected,title,game:data.get("game"),updated:new Date().toISOString(),
        links:data.getAll("links"), sample:doc?.sample || false};
      if(selected==="system") item.category=Number(data.get("category"));
      if(selected==="experience") item.type=data.get("type");
      for(const [name] of fields[selected]) item[name]=fieldValue(data,name);
      if(await commit({...state,docs:[item,...state.docs.filter(old=>old.id!==item.id)]},"문서를 저장했습니다.")) finish("#doc/"+item.id);
    },
    action:"문서 저장",
    extra:doc ? '<button type="button" class="danger" id="delete">문서 삭제</button>' : ""
  });
  const remembered = {};
  function drawFields(selected){
    const current = remembered[selected] ?? draft;
    const linked = state.docs.filter(item=>item.id!==doc?.id);
    $("editor-fields").innerHTML =
      (selected==="system" ? select("category","기획 요소 분류",categories.map(([label],index)=>[index,label]),current.category ?? 0)
        : selected==="experience" ? select("type","경험 유형",types.map(type=>[type,type]),current.type ?? types[0]) : "")+
      fields[selected].map(([name,label])=>markdownField(name,label,current[name],"",true,flowDiagram(noteFlows[selected][name],label+" 작성 도식"))).join("")+
      (linked.length ? `<label>연결 문서 (여러 개 선택 가능)<select name="links" multiple size="${Math.min(5,linked.length)}">${linked.map(item=>`<option value="${item.id}"${current.links?.includes(item.id)?" selected":""}>${esc(item.title)} · ${esc(gameById(item.game).name)}</option>`).join("")}</select></label>` : "");
  }
  drawFields(selected);
  refresh();
  form.elements.namedItem("kind")?.addEventListener("change",event=>{
    const data = new FormData(form);
    remembered[selected]={...Object.fromEntries(data),links:data.getAll("links")};
    selected=event.target.value;
    drawFields(selected);
    refresh();
  });
  if(doc) $("delete").onclick=async ()=>{
    if(!confirm("이 문서를 삭제할까요?")) return;
    const docs=state.docs.filter(item=>item.id!==doc.id).map(item=>({...item,links:item.links.filter(id=>id!==doc.id)}));
    if(await commit({...state,docs},"문서를 삭제했습니다.")) finish("#game/"+doc.game);
  };
}
function download(filename,body,type){
  if(type==="text/markdown") body=body.replace(/essay-image:asset-[\w-]+/g,reference=>resolveImage(reference) || reference);
  const url=URL.createObjectURL(new Blob([body],{type}));
  const link=document.createElement("a");
  link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function backup(){
  modal("백업 및 복원",`<p>${hub?.save ? "기록은 MIG DOT 계정에 저장됩니다. 기존 exp=essay의 JSON 백업을 복원하면 이 계정의 기록으로 옮길 수 있습니다." : "JSON 백업을 내려받거나 이전 백업의 기록으로 교체할 수 있습니다."}</p>
    <div><button type="button" id="save-backup">JSON 백업 다운로드</button></div><label>복원할 JSON 파일<input id="restore-file" type="file" accept=".json,application/json" required></label>`,async ()=>{
      const file=$("restore-file").files[0];
      try{
        const restored=JSON.parse(await file.text());
        if(!valid(restored)) throw new Error("Invalid data");
        if(!confirm("현재 기록을 이 백업으로 교체할까요?")) return;
        if(await commit(restored,"백업을 복원했습니다.")){dialog.close();filters={kind:"",game:""};$("search").value="";go("#home");}
      }catch{notify("exp=essay 백업 파일을 선택해 주세요.");}
    },"백업 복원");
  $("save-backup").onclick=()=>download("exp-essay-backup.json",JSON.stringify(state,null,2),"application/json");
}
const actions = {
  "copy-cookie-study":copyCookieStudy,
  "new-observation":()=>observationEditor(gameById(route().id)),
  "edit-observation":()=>observationEditor(gameById(route().id),observationById(route().chapter)),
  "new-finding":()=>findingEditor(observationById(route().chapter)),
  "edit-finding":button=>findingEditor(observationById(route().chapter),findingById(button.dataset.id)),
  "bring-finding":button=>{
    const finding=findingById(button.dataset.id);
    if(finding) chapterEditor(gameById(observationById(finding.observation).game),finding.chapter,finding);
  },
  "edit-handbook":button=>handbookEditor(button.dataset.index),
  "edit-example":button=>exampleEditor(button.dataset.index),
  "new-game":()=>gameEditor(),
  "edit-game":()=>gameEditor(gameById(route().id)),
  "edit-chapter":button=>chapterEditor(gameById(route().id),Number(button.dataset.index)),
  "export-example":()=>{
    const game=currentExample();
    download(game.name+".md",markdown(game,[]),"text/markdown");
  },
  "new-doc":button=>{
    const {page,id}=route();
    editor(null,{game:page==="game"?id:filters.game,kind:button?.dataset.kind || (page==="kind"&&Object.hasOwn(kinds,id)?id:page==="wiki"?filters.kind:"") || "system",category:page==="category"&&/^[0-7]$/.test(id)?Number(id):0});
  },
  "edit-doc":()=>editor(docById(route().id)),
  "export-doc":()=>{
    const doc=docById(route().id);
    download(doc.title+".md",markdown(null,[doc]),"text/markdown");
  },
  "export-game":()=>{
    const game=gameById(route().id);
    download(game.name+".md",markdown(game,state.docs.filter(doc=>doc.game===game.id)),"text/markdown");
  },
  "log-hours":()=>{
    const game=gameById(route().id);
    modal("플레이 시간 기록",input("hours","추가 플레이 시간 (시간)","",'type="number" min="0.01" step="0.01" required'),async data=>{
      const hours=Number((game.hours+Number(data.get("hours"))).toFixed(2));
      const games=state.games.map(item=>item.id===game.id?{...item,hours}:item);
      if(await commit({...state,games},"플레이 시간을 기록했습니다.")){dialog.close();render();}
    });
  }
};
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-action]");
  if(button) actions[button.dataset.action]?.(button);
  const fragment=event.target.closest("[data-markdown-fragment]");
  if(fragment){
    event.preventDefault();
    const destination=$(fragment.dataset.markdownFragment);
    if(destination){destination.tabIndex=-1;destination.focus();}
  }
  const anchor=event.target.closest("[data-section]");
  if(anchor){
    event.preventDefault();
    const heading=$("section-"+anchor.dataset.section);
    heading.style.scrollMarginTop="85px";
    heading.scrollIntoView({block:"start"});
  }
});
$("main").addEventListener("change",async event=>{
  const input=event.target;
  if(input.id==="kind-filter"){
    filters={...filters,kind:input.value};
    go($("search").value.trim() ? "#search" : "#wiki");
  }else if(input.id==="game-filter"){
    filters={...filters,game:input.value};
    render();
  }else if(input.dataset.goal!==undefined){
    const games=state.games.map(game=>game.id===route().id ? {...game,goals:game.goals.map((goal,index)=>index===Number(input.dataset.goal)?{...goal,done:input.checked}:goal)} : game);
    const checked=input.checked;
    input.disabled=true;
    if(!await commit({...state,games})) input.checked=!checked;
    input.disabled=false;
  }
});
let searchOrigin;
let searchFilters;
$("search").addEventListener("input",()=>{
  if($("search").value.trim()){
    if(route().page!=="search"){searchOrigin=location.hash || "#home";searchFilters=filters;filters={kind:"",game:""};}
    go("#search");
  }else if(route().page==="search"){
    filters=searchFilters || {kind:"",game:""};
    go(searchOrigin || "#wiki");
  }
});
document.addEventListener("click",event=>{
  const link=event.target.closest('a[href^="#"]');
  if(link && !link.dataset.section && !link.target){
    filters={kind:"",game:""};
    if(link.hash===location.hash) focusChapter();
  }
});
window.addEventListener("hashchange",()=>{
  if(route().page!=="search") $("search").value="";
  if(!state) return;
  render();
  if(!focusChapter()) window.scrollTo(0,0);
});
document.addEventListener("keydown",event=>{
  if(event.key==="/" && !dialog.open && !activeEditor && !event.target.closest("input,textarea,select,[contenteditable]")){
    event.preventDefault();$("search").focus();
  }
});
$("write").onclick=()=>actions["new-doc"]();
$("data").onclick=backup;
function startEssay(){
  render();
  focusChapter();
  if(loadError) notify("이전 기록을 불러오지 못했습니다. 백업 파일이 있다면 복원할 수 있습니다.");
}
if(embedded){
  if(window.parent===window) location.replace("/exp-essay");
  else globalThis.connectEssayHub=connection=>{
    if(state) return Boolean(hub);
    const workspace=connection.workspace;
    if(workspace!==null && !valid(workspace)) return false;
    hub=connection;
    state=structuredClone(workspace ?? initial);
    $("storage-label").textContent=hub.save ? "MIG DOT 계정에 저장" : "로컬 미리보기";
    document.body.classList.add("hub-connected");
    startEssay();
    return true;
  };
}else{
  loadLocal();
  startEssay();
}
