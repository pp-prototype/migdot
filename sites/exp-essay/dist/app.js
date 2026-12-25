"use strict";

// v1 document kinds. Kept only so old workspaces and backups can be validated and migrated.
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
const types = ["재미","불편함","호불호","특색"];
const principles = [
  ["연구 개요","게임을 플레이하며 감정과 판단, 행동이 어떻게 변하는지 관찰한다. 그 변화를 일으킨 기획 요소를 찾아 실제 경험과 연결하고, 게임이 사람에게 어떤 가치를 주는지 자신의 언어로 설명한다."],
  ["기본 원칙","재미를 느낀 순간과 불편한 순간을 함께 기록한다. 관찰한 사실, 추정한 기획 의도, 개인적인 감상을 구별한다. 시간, 시도 횟수, 플레이 장면을 근거로 삼고, 취향이 다른 플레이어의 경험도 생각한다."],
  ["연구 방법","방송이 끝나면 포스트잇 러너에 일기처럼 남긴다. 회고할 때 그 포스트잇에서 발견을 하나씩 뽑고, 관찰·가설·설계 가정 중 무엇인지 표시한다. 발견이 쌓인 장부터 종합 문단을 쓴다."],
  ["연구의 마무리","300시간을 기본 모델로 삼고 목표와 이해도에 맞춰 조정한다. 누적 50시간마다 기획서의 빈 장과 다음 목표를 검토한다. 연구를 마칠 때 기획서, 「바보의 게임연구」 콘티, 주제연구로 정리한다."]
];
const gameNames = ["포켓몬스터 챔피언스","라스트 오리진","메이플스토리","카오스 제로 나이트메어","다크 소울즈 1"];
const initial = {
  version:2,
  games:gameNames.map((name,index)=>({id:"game-"+index,name,target:300,hours:0,goals:[],chapters:{}})),
  docs:[],cards:[],studies:[]
};
const handbookOverview = principles.map(([label,body],index)=>[`overview-${index}`,label,body]);
function handbookChapter(index){
  const {rule,fields}=blueprint[index];
  return [[`chapter-${index}-rule`,"작성 원칙",rule],...fields.map(([key,label,prompt])=>[`chapter-${index}-${key}`,label,prompt])];
}
const handbookKeys = new Set([...handbookOverview,...blueprint.flatMap((_,index)=>handbookChapter(index))].map(([key])=>key));
const handbookValue = (key,fallback) => state.handbook?.[key] ?? fallback;
const chapterGuidance = index => handbookChapter(index).map(([key,label,value])=>[key,label,handbookValue(key,value)]);
const exampleIntro = [["name","예시 제목",exampleGame.name],["scope","분석 범위",cookieExampleScope]];
function exampleFields(index){
  const values=cookieChapters[index];
  return [...blueprint[index].fields.map(([key,label])=>[`chapter-${index}-${key}`,label,values[key]]),[`chapter-${index}-capture`,"사진",""]];
}
const exampleKeys = new Set([...exampleIntro,...blueprint.flatMap((_,index)=>exampleFields(index))].map(([key])=>key));
const exampleValue = (key,fallback) => state.cookieExample?.[key] ?? fallback;
function exampleChapterValue(index,key){
  return exampleValue(`chapter-${index}-${key}`,key==="capture" ? "" : cookieChapters[index][key]);
}
function currentExample(){
  return {...exampleGame,name:exampleValue("name",exampleGame.name),scope:exampleValue("scope",cookieExampleScope),
    blueprint:blueprint.map(({fields},index)=>Object.fromEntries(fields.map(([key])=>[key,exampleChapterValue(index,key)])))};
}
function validOverrides(values,keys){
  return values === undefined || Boolean(values && typeof values==="object" &&
    !Array.isArray(values) && Object.entries(values).every(([key,value])=>keys.has(key) && typeof value==="string"));
}
const key = "exp=essay/v1";
const safeId = value => typeof value === "string" && /^[\w-]+$/.test(value);
// v1 validator (before 2026-12 redesign). Used only to accept old data for migration.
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
let migrated=false;
const embedded=document.body.hasAttribute("data-essay-hub");
let loadError=false;
function adopt(data){
  if(data===null || data===undefined){state=structuredClone(initial);return true;}
  const next=upgrade(data);
  if(!next) return false;
  migrated=next!==data;
  state=next;
  return true;
}
function loadLocal(){
  try {
    const raw=localStorage.getItem(key);
    if(!adopt(raw ? JSON.parse(raw) : null)) throw new Error("Invalid data");
  } catch {
    state=structuredClone(initial);
    loadError=true;
  }
}
const esc = value => String(value ?? "").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const gid = () => globalThis.crypto?.randomUUID?.() ?? "item-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const gameById = id => state.games.find(game=>game.id===id);
const cardById = id => state.cards.find(card=>card.id===id);
const studyById = id => state.studies.find(study=>study.id===id);
const cardsOf = id => state.cards.filter(card=>card.game===id);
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
  const [page,id,chapter,field] = location.hash.slice(1).split("/").map(part=>decodeURIComponent(part));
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
function crumb(text){return `<div class="crumb"><a href="#home">홈</a> &nbsp;/&nbsp; ${text}</div>`;}
function options(entries,selected){
  return entries.map(([val,label])=>`<option value="${esc(val)}"${String(val)===String(selected) ? " selected" : ""}>${esc(label)}</option>`).join("");
}

// ── 포스트잇 ─────────────────────────────────────────────
const postitTopics = {status:"idle",list:[]};
const postitNotes = new Map();
function postitSource(){ return hub?.postits ?? sampleSource; }
const usingSample = () => !hub?.postits;
function loadTopics(){
  if(postitTopics.status!=="idle") return;
  postitTopics.status="loading";
  postitSource().topics().then(list=>{postitTopics.list=list;postitTopics.status="ready";})
    .catch(()=>{postitTopics.status="error";}).finally(rerenderGame);
}
function notesFor(topic){
  let entry=postitNotes.get(topic);
  if(!entry){
    entry={status:"loading",list:[]};
    postitNotes.set(topic,entry);
    postitSource().notes(topic).then(list=>{entry.list=list;entry.status="ready";})
      .catch(()=>{entry.status="error";}).finally(rerenderGame);
  }
  return entry;
}
function rerenderGame(){
  if(route().page==="game" && !activeEditor && !dialog.open) render();
}
function topicName(id){
  return postitTopics.list.find(topic=>topic.id===id)?.name;
}

// ── 공통 조각 ────────────────────────────────────────────
function stageChip(stage){ return `<span class="chip stage-${stage}">${stageLabel[stage]}</span>`; }
function cardItem(card,{showGame=false,showSource=true,actions=true}={}){
  const game=gameById(card.game);
  const chapter=card.chapter===null ? "장 미지정" : `${card.chapter+1}. ${blueprint[card.chapter].title}`;
  const source=card.source && showSource ? `<a href="#game/${game.id}/review/${encodeURIComponent(card.source.note)}">#${card.source.number} ${esc(card.source.title)}</a>` : "";
  return `<li class="card" id="card-${card.id}"><div class="card-text markdown-body">${renderEssayMarkdown(card.text)}</div>
    <div class="card-meta">${stageChip(card.stage)}${card.feeling ? `<span class="chip">${card.feeling}</span>` : ""}
      <span>${chapter}</span><span>${card.hours}시간 시점</span>${showGame ? `<a href="#game/${game.id}">${esc(game.name)}</a>` : ""}${source}
      ${actions ? `<button type="button" class="link" data-action="edit-card" data-id="${card.id}">수정</button>` : ""}</div></li>`;
}
function cardList(cards,empty,options){
  return cards.length ? `<ul class="cards">${cards.map(card=>cardItem(card,options)).join("")}</ul>` : `<p class="empty">${empty}</p>`;
}
const chapterOptions = (selected,none="장은 나중에") => options([["",none],...blueprint.map(({title},index)=>[index,`${index+1}. ${title}`])],selected ?? "");
function stageRadios(name,selected="observed"){
  return `<fieldset class="segmented"><legend>단계</legend>${stages.map(([value,label])=>
    `<label><input type="radio" name="${name}" value="${value}"${value===selected ? " checked" : ""}>${label}</label>`).join("")}</fieldset>`;
}
const feelingSelect = (name,selected="") => `<label>경험<select name="${name}">${options([["","없음"],...feelings.map(value=>[value,value])],selected)}</select></label>`;

// ── 홈 ──────────────────────────────────────────────────
function home(){
  const recent=[...state.cards].sort((a,b)=>b.created.localeCompare(a.created)).slice(0,8);
  return `<div class="page-head"><div><div class="eyebrow">EXP=ESSAY</div><h1>게임 연구 작업실</h1></div></div>
    <p class="lead">방송 뒤 남긴 포스트잇에서 발견을 뽑고, 발견이 쌓여 기획서·영상 콘티·주제연구가 됩니다.</p>
    <section class="block"><div class="section-head"><h2>연구 대상</h2><button data-action="new-game">${ico("plus")} 게임 추가</button></div>
    <div class="game-grid">${state.games.map(game=>{
      const cards=cardsOf(game.id);
      const covered=blueprint.filter((_,index)=>cards.some(card=>card.chapter===index)).length;
      return `<a class="game-tile" href="#game/${game.id}"><strong>${esc(game.name)}</strong>
        <small>${game.hours} / ${game.target}시간 · 발견 ${cards.length} · 기획서 ${covered}/${blueprint.length}장</small>
        <span class="progress"><span style="width:${Math.min(100,Math.round(game.hours/game.target*100))}%"></span></span></a>`;
    }).join("")}</div></section>
    <section class="block"><div class="section-head"><h2>최근 발견</h2></div>
    ${cardList(recent,"아직 뽑은 발견이 없습니다. 게임을 열고 포스트잇을 연결해 회고를 시작하세요.",{showGame:true})}</section>`;
}

// ── 게임: 공통 머리 ───────────────────────────────────────
const gameTabs = [["review","세션 회고"],["plan","기획서"],["video","영상 콘티"],["studies","주제연구"]];
function gameHead(game,tab){
  const cards=cardsOf(game.id);
  return `${crumb(esc(game.name))}<div class="page-head"><h1>${esc(game.name)}</h1><div class="page-actions">
      <button data-action="log-hours">${ico("plus")} 플레이 시간</button><button data-action="edit-game">연구 계획</button></div></div>
    <p class="meta">${game.hours} / ${game.target}시간 · 발견 ${cards.length}${game.postitTopic ? ` · 포스트잇 주제: ${esc(topicName(game.postitTopic) ?? "연결됨")}` : ""}</p>
    <nav class="tabs" aria-label="연구 보기">${gameTabs.map(([key,label])=>
      `<a href="#game/${game.id}/${key}"${key===tab ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;
}
function gamePage(game,tab="review",sub){
  if(/^\d+$/.test(tab)){sub=tab;tab="plan";}
  if(!gameTabs.some(([key])=>key===tab)) tab="review";
  const body={review:reviewTab,plan:planTab,video:videoTab,studies:studiesTab}[tab](game,sub);
  return gameHead(game,tab)+body;
}

// ── 세션 회고 ────────────────────────────────────────────
function linkPanel(game){
  loadTopics();
  const list=postitTopics.list;
  const picker=postitTopics.status==="loading" || postitTopics.status==="idle" ? '<p class="muted">포스트잇 러너 주제를 불러오는 중…</p>' :
    postitTopics.status==="error" ? '<p class="muted">포스트잇 러너 주제를 불러오지 못했습니다. 포스트잇 러너 이용 권한을 확인하세요.</p>' :
    !list.length ? '<p class="muted">포스트잇 러너에 주제가 없습니다. 먼저 포스트잇 러너에서 이 게임의 주제를 만드세요.</p>' :
    `<form class="inline-form" data-form="link-topic"><label>이 게임의 방송 일기가 담긴 주제<select name="topic">${options(list.map(topic=>[topic.id,topic.name]),game.postitTopic)}</select></label><button class="primary">연결</button></form>`;
  return `<section class="panel pad block"><h2>포스트잇 연결</h2>
    <p>방송이 끝나고 남긴 포스트잇을 여기서 펼쳐 보며 발견을 뽑습니다. 포스트잇은 포스트잇 러너에 그대로 남고, 여기에는 뽑은 발견만 저장됩니다.</p>
    ${usingSample() ? '<p class="muted">로컬 미리보기에서는 예시 포스트잇 주제를 연결할 수 있습니다.</p>' : ""}${picker}</section>`;
}
function captureForm(note){
  return `<form class="panel pad capture" data-form="new-card"${note ? ` data-note="${esc(note.id)}"` : ""}>
    <label for="capture-text"><strong>${note ? "이 포스트잇에서 발견한 것 한 가지" : "포스트잇 없이 발견 추가"}</strong></label>
    <textarea id="capture-text" name="text" rows="3" required placeholder="예: 스태미나가 바닥나면 구르기도 못 해서, 공격을 멈추는 판단이 생긴다."></textarea>
    <div class="capture-row">${stageRadios("stage")}${feelingSelect("feeling")}<label>기획서 장<select name="chapter">${chapterOptions("")}</select></label>
    <button class="primary">발견 추가</button></div></form>`;
}
function reviewTab(game,noteId){
  if(!game.postitTopic) return linkPanel(game)+`<section class="block">${captureForm(null)}</section>
    <section class="block"><div class="section-head"><h2>뽑은 발견</h2></div>${cardList(cardsOf(game.id),"아직 발견이 없습니다.")}</section>`;
  loadTopics();
  const entry=notesFor(game.postitTopic);
  const notes=entry.list;
  const counts=new Map();
  for(const card of cardsOf(game.id)) if(card.source) counts.set(card.source.note,(counts.get(card.source.note) ?? 0)+1);
  const note=notes.find(item=>item.id===noteId) ?? notes[0];
  const list=entry.status==="loading" ? '<p class="empty">포스트잇을 불러오는 중…</p>' :
    entry.status==="error" ? '<p class="empty">포스트잇을 불러오지 못했습니다.</p>' :
    !notes.length ? '<p class="empty">이 주제에 포스트잇이 없습니다.</p>' :
    notes.map(item=>`<a class="postit-row${item===note ? " active" : ""}" href="#game/${game.id}/review/${encodeURIComponent(item.id)}"${item===note ? ' aria-current="true"' : ""}>
      <span><strong>#${item.number} ${esc(item.title)}</strong><small>${displayDate(item.date)}${item.tag ? " · "+esc(item.tag) : ""}</small></span>
      <b class="${counts.get(item.id) ? "" : "zero"}">발견 ${counts.get(item.id) ?? 0}</b></a>`).join("");
  const unlinked=cardsOf(game.id).filter(card=>!card.source);
  return `<div class="review">
    <aside class="panel postit-list" aria-label="포스트잇 목록"><div class="postit-head"><strong>${esc(topicName(game.postitTopic) ?? "포스트잇")}</strong>
      <button type="button" class="link" data-action="unlink-topic">연결 변경</button></div>${list}</aside>
    <div class="review-main">${note ? `<article class="postit" aria-label="포스트잇 #${note.number}">
        <p class="meta">#${note.number} · ${displayDate(note.date)}${note.tag ? " · # "+esc(note.tag) : ""}</p>
        <h2>${esc(note.title)}</h2><p class="postit-body">${esc(note.body)}</p>
        ${note.photos.map(url=>`<img src="${esc(url)}" alt="포스트잇 첨부 사진">`).join("")}</article>
      ${captureForm(note)}
      <section class="block"><div class="section-head"><h2>이 포스트잇에서 뽑은 발견</h2></div>
        ${cardList(cardsOf(game.id).filter(card=>card.source?.note===note.id),"아직 없습니다. 일기에서 기획 요소나 감정의 이유가 보이면 한 문장으로 뽑으세요.",{showSource:false})}</section>` :
      captureForm(null)}
      ${unlinked.length ? `<details class="block"><summary>포스트잇 없이 남긴 발견 ${unlinked.length}개</summary>${cardList(unlinked,"")}</details>` : ""}
    </div></div>`;
}

// ── 기획서 ──────────────────────────────────────────────
let planFilter="all";
function planTab(game){
  const all=cardsOf(game.id);
  const visible=card=>planFilter==="all" || card.stage==="observed";
  const unassigned=all.filter(card=>card.chapter===null && visible(card));
  const chapters=blueprint.map((chapter,index)=>{
    const cards=all.filter(card=>card.chapter===index && visible(card));
    const counts=stages.map(([stage,label])=>[label,all.filter(card=>card.chapter===index && card.stage===stage).length]).filter(([,n])=>n);
    const summary=game.chapters?.[index]?.summary;
    return `<section class="wiki-chapter" id="chapter-${index}"><div class="section-head"><h2>${index+1}. ${chapter.title}</h2>
        <button data-action="edit-summary" data-index="${index}">${summary ? "종합 수정" : "종합 쓰기"}</button></div>
      <p class="meta">${counts.length ? counts.map(([label,n])=>`${label} ${n}`).join(" · ") : "아직 발견 없음"}</p>
      ${summary ? `<div class="summary-text markdown-body">${renderEssayMarkdown(summary)}</div>` :
        cards.length ? '<p class="muted">아래 발견을 읽고 이 장이 말하는 바를 한 문단으로 종합하세요.</p>' : ""}
      ${cards.length ? `<details class="chapter-cards"${summary ? "" : " open"}><summary>근거 발견 ${cards.length}개</summary>${cardList(cards,"")}</details>` : ""}</section>`;
  }).join("");
  const written=blueprint.filter((_,index)=>game.chapters?.[index]?.summary).length;
  return `<div class="plan-bar"><div class="segmented" role="group" aria-label="보기">
      <button type="button" data-action="plan-filter" data-value="all" aria-pressed="${planFilter==="all"}">전체 (완성본 단계)</button>
      <button type="button" data-action="plan-filter" data-value="observed" aria-pressed="${planFilter==="observed"}">관찰만 (분석 기획서)</button></div>
    <span class="meta">종합 ${written} / ${blueprint.length}장</span><button data-action="export-plan">Markdown</button></div>
    ${unassigned.length ? `<section class="panel pad block unassigned"><h2>장을 정하지 않은 발견 ${unassigned.length}개</h2>
      <ul class="cards">${unassigned.map(card=>`<li class="card"><div class="card-text markdown-body">${renderEssayMarkdown(card.text)}</div>
        <label class="assign">장 지정<select data-assign="${card.id}">${chapterOptions("","선택")}</select></label></li>`).join("")}</ul></section>` : ""}
    <div class="reading blueprint-layout"><article class="panel prose blueprint-article">${chapters}</article>
    <nav class="panel facts blueprint-side" aria-label="기획서 목차"><h2>목차</h2>${blueprint.map((chapter,index)=>{
      const n=all.filter(card=>card.chapter===index).length;
      return `<a href="#game/${game.id}/plan/${index}">${index+1}. ${chapter.title}${n ? ` <small>${n}</small>` : ""}</a>`;
    }).join("")}<a href="#principles">작성 원칙 보기</a></nav></div>`;
}
function exportPlan(game){
  const all=cardsOf(game.id);
  const lines=[`# ${game.name} 게임기획서`,"",`- 플레이 시간: ${game.hours} / ${game.target}시간`,game.objective ? `- 연구 목표: ${game.objective}` : "",game.question ? `- 핵심 질문: ${game.question}` : "",""];
  blueprint.forEach((chapter,index)=>{
    const cards=all.filter(card=>card.chapter===index);
    const summary=game.chapters?.[index]?.summary;
    if(!cards.length && !summary) return;
    lines.push(`## ${index+1}. ${chapter.title}`,"");
    if(summary) lines.push(summary,"");
    if(cards.length) lines.push("### 근거 발견","",...cards.map(card=>`- [${stageLabel[card.stage]}${card.feeling ? " · "+card.feeling : ""}] ${card.text.replace(/\n+/g," ")}${card.source ? ` (포스트잇 #${card.source.number})` : ""}`),"");
  });
  download(game.name+" 기획서.md",lines.filter(line=>line!==undefined).join("\n"),"text/markdown");
}

// ── 영상 콘티 ────────────────────────────────────────────
function videoMaterial(game,[key,,,filter]){
  const cards=cardsOf(game.id);
  if(key==="hours"){
    const sessions=new Set(cards.filter(card=>card.source).map(card=>card.source.note)).size;
    return `<p>누적 <strong>${game.hours}시간</strong> · 회고한 포스트잇 ${sessions}장 · 발견 ${cards.length}개</p>`;
  }
  if(key==="what"){
    const summary=game.chapters?.[0]?.summary;
    return summary ? `<div class="markdown-body">${renderEssayMarkdown(summary)}</div>` : '<p class="muted">기획서 1장(게임 개요)의 종합이 아직 없습니다.</p>';
  }
  if(filter) return cardList(cards.filter(card=>card.feeling===filter.feeling),`‘${filter.feeling}’으로 표시한 발견이 아직 없습니다.`,{actions:false});
  return "";
}
function videoTab(game){
  return `<p class="lead block">「바보의 게임연구」 템플릿입니다. 오른쪽 재료를 보고 왼쪽에 말할 대사를 씁니다.</p>
    <form data-form="video" class="video-form">${videoSections.map(section=>{
      const [key,label,hint]=section;
      return `<section class="panel video-row"><div class="video-script"><label for="video-${key}"><strong>${label}</strong><small>${hint}</small></label>
        <textarea id="video-${key}" name="${key}" rows="5">${esc(game.video?.[key])}</textarea></div>
        <div class="video-material"><h3>재료</h3>${videoMaterial(game,section) || '<p class="muted">직접 씁니다.</p>'}</div></section>`;
    }).join("")}<div class="page-actions sticky-actions"><button type="button" data-action="export-video">Markdown</button><button class="primary">콘티 저장</button></div></form>`;
}

// ── 주제연구 ─────────────────────────────────────────────
function studiesTab(game,studyId){
  const study=studyById(studyId);
  if(study?.game===game.id){
    const cards=study.cards.map(cardById).filter(Boolean);
    return `<div class="section-head block"><div><a href="#game/${game.id}/studies" class="meta">← 주제연구 목록</a><h2>${esc(study.title)}</h2></div>
      <button class="primary" data-action="edit-study" data-id="${study.id}">연구 편집</button></div>
      ${study.question ? `<p class="lead">${esc(study.question)}</p>` : ""}
      <div class="reading"><article class="panel prose markdown-body">${study.body ? renderEssayMarkdown(study.body) : '<p class="muted">본문이 아직 없습니다.</p>'}</article>
      <aside class="panel facts"><h2>근거 발견 ${cards.length}</h2>${cardList(cards,"연결한 발견이 없습니다.",{actions:false})}</aside></div>`;
  }
  const studies=state.studies.filter(item=>item.game===game.id);
  return `<div class="section-head block"><p class="lead">기획서의 한 부분이 왜 재미있고 왜 불편한지 따로 파고드는 곳입니다.</p>
      <button class="primary" data-action="new-study">${ico("plus")} 주제연구</button></div>
    <div class="panel">${studies.length ? studies.map(item=>`<a class="row" href="#game/${game.id}/studies/${item.id}"><span><strong>${esc(item.title)}</strong>
      <small>${esc(item.question || "질문 없음")} · 발견 ${item.cards.length} · ${displayDate(item.updated)}</small></span></a>`).join("") :
      '<p class="empty">아직 주제연구가 없습니다. 발견의 ‘수정’에서 바로 주제연구를 시작할 수도 있습니다.</p>'}</div>`;
}
function studyEditor(game,study,seed){
  const chosen=new Set(study?.cards ?? (seed ? [seed] : []));
  const cards=cardsOf(game.id);
  editScreen({
    title:study ? "주제연구 편집" : "새 주제연구",
    context:game.name+" · 주제연구",
    body:input("title","제목",study?.title,'required maxlength="160"')+input("question","연구 질문",study?.question,'placeholder="예: 가고일전은 왜 두 번째 가고일이 나오는 순간 재미가 바뀌는가?"')+
      `<fieldset class="pick-cards"><legend>근거 발견</legend>${cards.length ? cards.map(card=>`<label><input type="checkbox" name="cards" value="${card.id}"${chosen.has(card.id) ? " checked" : ""}>
        <span>${stageChip(card.stage)} ${esc(card.text.slice(0,120))}</span></label>`).join("") : '<p class="muted">이 게임의 발견이 아직 없습니다.</p>'}</fieldset>`+
      markdownField("body","본문",study?.body,"고른 발견을 근거로 왜 그런지 설명하고, 반대 해석과 다음에 확인할 것을 남기세요."),
    preview:data=>`<h1>${esc(fieldValue(data,"title") || "제목")}</h1>${fieldValue(data,"question") ? `<p><strong>${esc(fieldValue(data,"question"))}</strong></p>` : ""}`+writingSections([["body","본문"]],data),
    submit:async (data,finish)=>{
      const title=fieldValue(data,"title");
      if(!title){notify("제목을 입력해 주세요.");return;}
      const item={id:study?.id || gid(),game:game.id,title,question:fieldValue(data,"question"),body:fieldValue(data,"body"),
        cards:data.getAll("cards").filter(id=>cardById(id)),updated:new Date().toISOString()};
      if(await commit({...state,studies:[item,...state.studies.filter(old=>old.id!==item.id)]},"주제연구를 저장했습니다.")) finish(`#game/${game.id}/studies/${item.id}`);
    },
    action:"연구 저장",
    extra:study ? '<button type="button" class="danger" id="delete-study">삭제</button>' : ""
  });
  if(study) $("delete-study").onclick=async ()=>{
    if(!confirm("이 주제연구를 삭제할까요? 연결한 발견은 남습니다.")) return;
    activeEditor.dirty=false;
    if(await commit({...state,studies:state.studies.filter(item=>item.id!==study.id)},"주제연구를 삭제했습니다.")) activeEditor.finish(`#game/${game.id}/studies`);
  };
}

// ── 연구 원칙서 · 예시 (기존 안내 자료) ───────────────────
function chapterPage(game,chapter,index){
  const contents = game.blueprint?.[index] || {};
  return `<section class="wiki-chapter" id="chapter-${index}">
    <div class="section-head"><h2>${index+1}. ${chapter.title}</h2><button data-action="edit-example" data-index="${index}" aria-label="${chapter.title} 예시 편집">예시 편집</button></div>
    ${chapterFlow(index)}
    ${chapter.fields.map(([key,label])=>contents[key] ? `<div class="chapter-field markdown-body" id="chapter-${index}-${key}"><h3>${label}</h3>${renderEssayMarkdown(contents[key])}</div>` : "").join("")}
    ${captureGuide(index)}</section>`;
}
function examplePage(){
  const game=currentExample();
  return `${crumb("완성 예시")}<div class="page-head"><h1>${esc(game.name)}</h1><div class="page-actions">
    <a class="button" href="#cookie-study">쿠키런 연구 과정</a><a class="button" href="#principles">항목별 작성 원칙</a><button data-action="export-example">Markdown</button><button class="primary" data-action="edit-example">예시 소개 편집</button></div></div>
  <p class="meta">게임기획서 완성 예시 · 4차 산출물(기획 완성본) 수준</p>
  <div class="panel example-scope markdown-body">${renderEssayMarkdown(game.scope)}
    <p>${cookieStudy.sources.map(([label,url])=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`).join(" · ")}</p></div>
  <div class="reading blueprint-layout"><article class="panel prose blueprint-article">${blueprint.map((chapter,index)=>chapterPage(game,chapter,index)).join("")}</article>
  <aside class="blueprint-side"><nav class="panel facts" aria-label="기획서 목차"><h2>목차</h2>${blueprint.map((chapter,index)=>`<a href="#example/${index}">${index+1}. ${chapter.title}</a>`).join("")}</nav></aside></div>`;
}
function exampleMarkdown(game){
  return `# ${game.name}\n\n${game.scope}\n\n${cookieStudy.sources.map(([label,url])=>`[${label}](${url})`).join(" · ")}\n\n`+
    blueprint.map((chapter,index)=>{
      const content=chapter.fields.filter(([key])=>game.blueprint[index][key]).map(([key,label])=>`### ${label}\n\n${game.blueprint[index][key]}\n\n`).join("");
      const capture=exampleChapterValue(index,"capture");
      return content || capture ? `## ${chapter.title}\n\n${content}${capture ? `### 사진\n\n${capture}\n\n` : ""}` : "";
    }).join("");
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
  ${blueprint.map((chapter,index)=>`<a href="#principles/${index}">${index+1}. ${chapter.title}</a>`).join("")}</nav></div>`;
}

// ── 검색 ────────────────────────────────────────────────
function searchPage(){
  const query=$("search").value.trim().toLowerCase();
  const cards=state.cards.filter(card=>[card.text,card.feeling,stageLabel[card.stage],card.source?.title,gameById(card.game)?.name,
    card.chapter===null ? "" : blueprint[card.chapter].title].join(" ").toLowerCase().includes(query));
  const studies=state.studies.filter(study=>[study.title,study.question,study.body].join(" ").toLowerCase().includes(query));
  const summaries=state.games.flatMap(game=>Object.entries(game.chapters ?? {}).filter(([,value])=>value.summary.toLowerCase().includes(query))
    .map(([index])=>`<a class="row" href="#game/${game.id}/plan/${index}"><span><strong>${Number(index)+1}. ${blueprint[index].title} 종합</strong><small>${esc(game.name)} · 기획서</small></span></a>`));
  const studyRows=studies.map(study=>`<a class="row" href="#game/${study.game}/studies/${study.id}"><span><strong>${esc(study.title)}</strong><small>${esc(gameById(study.game).name)} · 주제연구</small></span></a>`);
  return `${crumb("검색")}<div class="page-head"><h1>검색 결과</h1></div><p class="meta">발견 ${cards.length} · 종합과 주제연구 ${summaries.length+studyRows.length}</p>
    ${summaries.length+studyRows.length ? `<div class="panel block">${[...summaries,...studyRows].join("")}</div>` : ""}
    <section class="block">${cardList(cards,"검색어와 일치하는 발견이 없습니다.",{showGame:true})}</section>`;
}

function focusChapter(){
  const {page,id,chapter,field}=route();
  let target=null;
  if(page==="cookie-study") target=$("cookie-"+id);
  else if(page==="principles") target=id==="research" ? $("research-method") : id==="check" ? $("implementation-check") : $("chapter-"+id);
  else if(page==="example" && /^\d+$/.test(id ?? "")) target=$("chapter-"+id);
  else if(page==="game" && (chapter==="plan" && /^\d+$/.test(field ?? "") || /^\d+$/.test(chapter ?? ""))) target=$("chapter-"+(chapter==="plan" ? field : chapter));
  if(!target) return false;
  target.scrollIntoView({block:"start"});
  return true;
}
function render(){
  const {page,id,chapter,field}=route();
  $("games").innerHTML = `<div class="nav-label">연구 대상 <button data-action="new-game" aria-label="연구 대상 추가">${ico("plus")}</button></div>`+
    state.games.map(game=>`<a data-nav="game/${game.id}" href="#game/${game.id}"><i aria-hidden="true"></i> ${esc(game.name)}</a>`).join("");
  const nav = page==="game" ? "game/"+id : page;
  document.querySelectorAll("[data-nav]").forEach(link=>{
    const active = link.dataset.nav===nav;
    link.classList.toggle("active",active);
    if(active) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  const main=$("main");
  if(page==="home") main.innerHTML=home();
  else if(page==="search") main.innerHTML=searchPage();
  else if(page==="game" && gameById(id)) main.innerHTML=gamePage(gameById(id),chapter,field);
  else if(page==="principles") main.innerHTML=principlesPage();
  else if(page==="example") main.innerHTML=examplePage();
  else if(page==="cookie-study") main.innerHTML=cookieStudyPage();
  else main.innerHTML=`${crumb("찾을 수 없음")}<p class="empty">선택한 페이지가 없습니다. <a class="button" href="#home">홈</a></p>`;
}

// ── 편집 ────────────────────────────────────────────────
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
dialog.addEventListener("close",()=>{ if(route().page==="game") render(); });
const input = (name,label,value="",attributes="") => `<label>${label}<input name="${name}" value="${esc(value)}" ${attributes}></label>`;
const fieldValue = (data,name) => String(data.get(name) ?? "").trim();

function cardEditor(card){
  const game=gameById(card.game);
  modal("발견 수정",`<label>발견<textarea name="text" rows="5" required>${esc(card.text)}</textarea></label>
    ${stageRadios("stage",card.stage)}<div class="form-grid">${feelingSelect("feeling",card.feeling)}<label>기획서 장<select name="chapter">${chapterOptions(card.chapter)}</select></label></div>
    ${card.source ? `<p class="meta">출처: 포스트잇 #${card.source.number} ${esc(card.source.title)} · ${displayDate(card.source.date)}</p>` : ""}`,
  async data=>{
    const text=fieldValue(data,"text");
    if(!text){notify("발견을 한 문장 이상 적어 주세요.");return;}
    const chapter=data.get("chapter");
    const next={...card,text,stage:data.get("stage"),feeling:data.get("feeling"),chapter:chapter==="" ? null : Number(chapter),updated:new Date().toISOString()};
    if(await commit({...state,cards:state.cards.map(item=>item.id===card.id ? next : item)},"발견을 수정했습니다.")) dialog.close();
  },"저장",`<button type="button" class="danger" id="delete-card">삭제</button><button type="button" id="card-study">주제연구로</button>`);
  $("delete-card").onclick=async ()=>{
    if(!confirm("이 발견을 삭제할까요?")) return;
    const studies=state.studies.map(study=>({...study,cards:study.cards.filter(id=>id!==card.id)}));
    if(await commit({...state,cards:state.cards.filter(item=>item.id!==card.id),studies},"발견을 삭제했습니다.")) dialog.close();
  };
  $("card-study").onclick=()=>{dialog.close();studyEditor(game,null,card.id);};
}
function summaryEditor(game,index){
  const chapter=blueprint[index];
  const cards=cardsOf(game.id).filter(card=>card.chapter===index);
  const [[,,rule]]=chapterGuidance(index);
  editScreen({
    title:`${index+1}. ${chapter.title} 종합`,
    context:game.name+" · 기획서",
    body:`<details class="source-review"${cards.length ? " open" : ""}><summary>이 장의 근거 발견 ${cards.length}개</summary>${cardList(cards,"아직 이 장으로 분류한 발견이 없습니다.",{actions:false})}</details>
      <details class="source-review"><summary>작성 원칙</summary><div class="markdown-body">${renderEssayMarkdown(rule)}</div>
        <dl class="writing-guide">${chapter.fields.map(([,label,prompt])=>`<dt>${label}</dt><dd>${esc(prompt)}</dd>`).join("")}</dl></details>`+
      markdownField("summary","종합 문단",game.chapters?.[index]?.summary,"",false),
    preview:data=>`<h1>${chapter.title}</h1>`+writingSections([["summary","종합"]],data),
    example:()=>({title:`작성 예시 · ${chapter.title}`,body:chapterExample(index)}),
    submit:async (data,finish)=>{
      const summary=fieldValue(data,"summary");
      const current=gameById(game.id);
      const chapters={...current.chapters};
      if(summary) chapters[index]={summary,updated:new Date().toISOString()};
      else delete chapters[index];
      const games=state.games.map(item=>item.id===game.id ? {...current,chapters} : item);
      if(await commit({...state,games},"기획서에 반영했습니다.")) finish(`#game/${game.id}/plan/${index}`);
    },
    action:"기획서에 반영"
  });
}
function gameEditor(game){
  editScreen({
    title:game?"연구 계획 편집":"연구 대상 추가",
    context:game?.name || "연구 계획",
    body:input("name","게임 이름",game?.name,'required maxlength="100"')+
    `<div class="form-grid">${input("version","연구 버전",game?.version)}${input("target","목표 시간",game?.target ?? 300,'type="number" min="0.01" step="0.01" required')}</div>`+
    input("hours","누적 플레이 시간",game?.hours ?? 0,'type="number" min="0" step="0.01" required')+
    markdownField("objective","연구 목표",game?.objective,"",false)+
    markdownField("question","핵심 질문",game?.question,"",false)+
    markdownField("goals","단계별 목표",game?.goals.map(goal=>goal.text).join("\n"),"한 줄에 목표를 하나씩 적으세요.",false),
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
        chapters:{}, ...game, id:game?.id || gid(), name, target:Number(data.get("target")), hours:Number(data.get("hours")),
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
    body:entries.map(([key,label,value])=>markdownField(key,label,handbookValue(key,value),"",false)).join(""),
    preview:data=>`<h1>${esc(title)}</h1>`+writingSections(entries,data),
    example:chapter ? ()=>({title:`작성 예시 · ${chapter.title}`,body:chapterExample(index)}) : undefined,
    submit:async (data,finish)=>{
      const handbook={...state.handbook};
      for(const [key,,fallback] of entries){
        const value=fieldValue(data,key);
        if(value===fallback) delete handbook[key];
        else handbook[key]=value;
      }
      if(await commit({...state,handbook},"연구 원칙서를 저장했습니다.")) finish(chapter ? "#principles/"+index : "#principles");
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
      textFields.map(([key,label,value])=>chapter && key.endsWith("-capture") ?
        markdownField(key,label,exampleValue(key,value),"업로드 버튼을 누르거나 사진을 이 입력란에 끌어놓으세요.",false,"",true) :
        markdownField(key,label,exampleValue(key,value),"",false)).join(""),
    preview:data=>`<h1>${esc(chapter ? chapter.title : fieldValue(data,"name") || "예시 제목")}</h1>`+writingSections(textFields,data),
    submit:async (data,finish)=>{
      if(!chapter && !fieldValue(data,"name")){notify("예시 제목을 입력해 주세요.");return;}
      const example={...state.cookieExample};
      for(const [key,,fallback] of entries){
        const value=fieldValue(data,key);
        if(value===fallback) delete example[key];
        else example[key]=value;
      }
      if(await commit({...state,cookieExample:example},"완성 예시를 저장했습니다.")) finish(chapter ? "#example/"+index : "#example");
    },
    action:"예시 저장"
  });
}
function download(filename,body,type){
  if(type==="text/markdown") body=body.replace(/essay-image:asset-[\w-]+/g,reference=>resolveImage(reference) || reference);
  const url=URL.createObjectURL(new Blob([body],{type}));
  const link=document.createElement("a");
  link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function backup(){
  modal("백업 및 복원",`<p>${hub?.save ? "기록은 MIG DOT 계정에 저장됩니다. 이전 exp=essay JSON 백업을 복원하면 새 구조로 옮겨 이 계정에 저장합니다." : "JSON 백업을 내려받거나 이전 백업의 기록으로 교체할 수 있습니다."}</p>
    <div><button type="button" id="save-backup">JSON 백업 다운로드</button></div><label>복원할 JSON 파일<input id="restore-file" type="file" accept=".json,application/json" required></label>`,async ()=>{
      const file=$("restore-file").files[0];
      try{
        const restored=upgrade(JSON.parse(await file.text()));
        if(!restored) throw new Error("Invalid data");
        if(!confirm("현재 기록을 이 백업으로 교체할까요?")) return;
        if(await commit(restored,"백업을 복원했습니다.")){dialog.close();$("search").value="";go("#home");}
      }catch{notify("exp=essay 백업 파일을 선택해 주세요.");}
    },"백업 복원");
  $("save-backup").onclick=()=>download("exp-essay-backup.json",JSON.stringify(state,null,2),"application/json");
}
async function updateGame(id,change,message){
  const games=state.games.map(game=>game.id===id ? change(game) : game);
  const ok=await commit({...state,games},message);
  if(ok) render();
  return ok;
}
const actions = {
  "copy-cookie-study":copyCookieStudy,
  "edit-handbook":button=>handbookEditor(button.dataset.index),
  "edit-example":button=>exampleEditor(button.dataset.index),
  "new-game":()=>gameEditor(),
  "edit-game":()=>gameEditor(gameById(route().id)),
  "edit-card":button=>cardEditor(cardById(button.dataset.id)),
  "edit-summary":button=>summaryEditor(gameById(route().id),Number(button.dataset.index)),
  "new-study":()=>studyEditor(gameById(route().id)),
  "edit-study":button=>studyEditor(gameById(route().id),studyById(button.dataset.id)),
  "plan-filter":button=>{planFilter=button.dataset.value;render();},
  "export-plan":()=>exportPlan(gameById(route().id)),
  "export-video":()=>{
    const game=gameById(route().id);
    const form=$("main").querySelector('[data-form="video"]');
    const data=new FormData(form);
    download(game.name+" 바보의 게임연구 콘티.md",`# 바보의 게임연구 · ${game.name}\n\n`+videoSections.map(([key,label])=>`## ${label}\n\n${fieldValue(data,key)}\n`).join("\n"),"text/markdown");
  },
  "unlink-topic":async ()=>{
    if(!confirm("포스트잇 주제 연결을 바꿀까요? 이미 뽑은 발견은 남습니다.")) return;
    await updateGame(route().id,({postitTopic:_,...game})=>game,"연결을 해제했습니다. 새 주제를 고르세요.");
    go(`#game/${route().id}/review`);
  },
  "export-example":()=>{
    const game=currentExample();
    download(game.name+".md",exampleMarkdown(game),"text/markdown");
  },
  "log-hours":()=>{
    const game=gameById(route().id);
    modal("플레이 시간 기록",input("hours","추가 플레이 시간 (시간)","",'type="number" min="0.01" step="0.01" required'),async data=>{
      const hours=Number((game.hours+Number(data.get("hours"))).toFixed(2));
      if(await updateGame(game.id,item=>({...item,hours}),"플레이 시간을 기록했습니다.")) dialog.close();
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
});
$("main").addEventListener("submit",async event=>{
  const form=event.target;
  const kind=form.dataset.form;
  if(!kind) return;
  event.preventDefault();
  const data=new FormData(form);
  const game=gameById(route().id);
  if(kind==="link-topic"){
    const topic=data.get("topic");
    if(topic) await updateGame(game.id,item=>({...item,postitTopic:topic}),"포스트잇 주제를 연결했습니다.");
  }else if(kind==="new-card"){
    const text=fieldValue(data,"text");
    if(!text){notify("발견을 한 문장 이상 적어 주세요.");return;}
    const note=form.dataset.note ? notesFor(game.postitTopic).list.find(item=>item.id===form.dataset.note) : null;
    const now=new Date().toISOString();
    const chapter=data.get("chapter");
    const card={id:gid(),game:game.id,text,stage:data.get("stage"),feeling:data.get("feeling"),chapter:chapter==="" ? null : Number(chapter),
      source:note ? {note:note.id,title:note.title,date:note.date,number:note.number} : null,hours:game.hours,created:now,updated:now};
    form.inert=true;
    const ok=await commit({...state,cards:[card,...state.cards]},"발견을 추가했습니다.");
    form.inert=false;
    if(ok){render();$("capture-text")?.focus();}
  }else if(kind==="video"){
    const video=Object.fromEntries(videoSections.map(([key])=>[key,fieldValue(data,key)]).filter(([,value])=>value));
    await updateGame(game.id,item=>({...item,video}),"콘티를 저장했습니다.");
  }
});
$("main").addEventListener("change",async event=>{
  const target=event.target;
  if(target.dataset.assign && target.value!==""){
    const id=target.dataset.assign;
    const chapter=Number(target.value);
    target.disabled=true;
    if(await commit({...state,cards:state.cards.map(card=>card.id===id ? {...card,chapter,updated:new Date().toISOString()} : card)},`${chapter+1}장에 넣었습니다.`)) render();
    else target.disabled=false;
  }
});
$("main").addEventListener("keydown",event=>{
  if(event.key==="Enter" && (event.metaKey || event.ctrlKey) && event.target.id==="capture-text"){
    event.preventDefault();
    event.target.form.requestSubmit();
  }
});
let searchOrigin;
$("search").addEventListener("input",()=>{
  if($("search").value.trim()){
    if(route().page!=="search") searchOrigin=location.hash || "#home";
    go("#search");
  }else if(route().page==="search") go(searchOrigin || "#home");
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
$("data").onclick=backup;
function startEssay(){
  render();
  focusChapter();
  if(loadError) notify("이전 기록을 불러오지 못했습니다. 백업 파일이 있다면 복원할 수 있습니다.");
  // Migrated data is saved with the first edit, not on open, so merely viewing never rewrites the account.
  else if(migrated) notify("이전 기록을 새 구조(발견 카드)로 보여 줍니다. 처음 저장할 때 새 구조로 기록됩니다.");
}
if(embedded){
  if(window.parent===window) location.replace("/exp-essay");
  else globalThis.connectEssayHub=connection=>{
    if(state) return Boolean(hub);
    hub=connection;
    if(!adopt(connection.workspace)){hub=undefined;return false;}
    $("storage-label").textContent=hub.save ? "MIG DOT 계정에 저장" : "로컬 미리보기";
    document.body.classList.add("hub-connected");
    startEssay();
    return true;
  };
}else{
  loadLocal();
  startEssay();
}
