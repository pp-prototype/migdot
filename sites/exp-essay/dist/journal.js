"use strict";

// Data model v2: post-its stay in 포스트잇 러너. This app stores only what is drawn out of them.
// cards   : one discovery each, tagged by stage, feeling and (optionally) a blueprint chapter
// games[].chapters : the synthesis paragraph per chapter, written on top of the cards
// games[].video    : 「바보의 게임연구」 storyboard script per section
// studies : deep-dive topics that gather cards around one question
const stages = [["observed","관찰"],["hypothesis","가설"],["design","설계 가정"]];
const stageLabel = Object.fromEntries(stages);
const feelings = ["재미","불편함","호불호","특색"];
const videoSections = [
  ["hours","얼마나 했나","플레이 시간과 세션 수, 어디까지 진행했는지"],
  ["what","어떤 게임인가","장르와 한 판의 모습. 기획서 1장의 종합을 바탕으로"],
  ["fun","무엇이 재미있었나","재미로 분류한 발견에서 고르기",{feeling:"재미"}],
  ["friction","무엇이 불편했나","불편함으로 분류한 발견에서 고르기",{feeling:"불편함"}],
  ["split","누구는 좋고 누구는 싫을까","호불호로 분류한 발견에서 고르기",{feeling:"호불호"}],
  ["unique","이 게임만의 맛","특색으로 분류한 발견에서 고르기",{feeling:"특색"}],
  ["howto","어떻게 해야 즐거운가","입문하는 사람에게 권하는 플레이 방법"],
  ["end","마무리","이 게임을 하며 새롭게 이해한 것"]
];
const videoKeys = new Set(videoSections.map(([key])=>key));

const samplePostitTopic = {id:"sample-postit-topic",name:"다크 소울즈 방송 일기 (예시)"};
const samplePostits = [
  {id:"sample-postit-3",topic:samplePostitTopic.id,number:3,title:"드디어 가고일 잡음",tag:"보스",date:"2026-11-30T14:00:00.000Z",photo:null,
    body:"종 가고일 12트. 처음엔 꼬리만 노렸는데 두 마리째 나오고 나서 멘붕.\n채팅에서 불 항아리 추천해줘서 썼더니 잡힘. 채팅 다들 신남."},
  {id:"sample-postit-2",topic:samplePostitTopic.id,number:2,title:"모닥불이 이렇게 반가울 줄",tag:"탐험",date:"2026-11-28T13:00:00.000Z",photo:null,
    body:"성곽 마을 한참 헤매다 숏컷 문 열었는데 첫 모닥불 바로 옆이었다. 소리 질렀음.\n죽으면 소울 다 날아가는 게 무서워서 계속 돌아감."},
  {id:"sample-postit-1",topic:samplePostitTopic.id,number:1,title:"첫 방송, 해골한테 30번 죽음",tag:"첫인상",date:"2026-11-26T13:00:00.000Z",photo:null,
    body:"구르기 타이밍을 모르겠음. 스태미나 다 쓰면 아무것도 못 함.\n그래도 한 번 이기니까 묘하게 계속하고 싶다. 오늘 3시간."}
];
const sampleSource = {
  topics:async ()=>[samplePostitTopic],
  notes:async topic=>topic===samplePostitTopic.id ? samplePostits : []
};

const isText = value => typeof value==="string";
const plainObject = value => Boolean(value && typeof value==="object" && !Array.isArray(value));
function validV2(data){
  if(!plainObject(data) || data.version!==2) return false;
  if(![data.games,data.docs,data.cards,data.studies].every(Array.isArray)) return false;
  if(!validImages(data.images) || !validOverrides(data.handbook,handbookKeys) || !validOverrides(data.cookieExample,exampleKeys) ||
    (data.cookieExample?.name !== undefined && !data.cookieExample.name.trim())) return false;
  const gameIds=new Set(data.games.map(game=>game?.id));
  const cardIds=new Set(data.cards.map(card=>card?.id));
  const studyIds=new Set(data.studies.map(study=>study?.id));
  if(gameIds.size!==data.games.length || cardIds.size!==data.cards.length || studyIds.size!==data.studies.length) return false;
  return data.games.every(game=>plainObject(game) && safeId(game.id) && isText(game.name) &&
      Number.isFinite(game.target) && game.target>0 && Number.isFinite(game.hours) && game.hours>=0 &&
      Array.isArray(game.goals) && game.goals.every(goal=>goal && isText(goal.text) && typeof goal.done==="boolean") &&
      (game.postitTopic===undefined || isText(game.postitTopic)) &&
      (game.chapters===undefined || plainObject(game.chapters) && Object.entries(game.chapters).every(([index,value])=>
        /^\d+$/.test(index) && Number(index)<blueprint.length && plainObject(value) && isText(value.summary) &&
        (value.updated===undefined || isText(value.updated)))) &&
      (game.video===undefined || plainObject(game.video) && Object.entries(game.video).every(([key,value])=>videoKeys.has(key) && isText(value)))) &&
    data.cards.every(card=>plainObject(card) && safeId(card.id) && gameIds.has(card.game) && isText(card.text) &&
      Object.hasOwn(stageLabel,card.stage) && (card.feeling==="" || feelings.includes(card.feeling)) &&
      (card.chapter===null || Number.isInteger(card.chapter) && Boolean(blueprint[card.chapter])) &&
      (card.source===null || plainObject(card.source) && isText(card.source.note) && isText(card.source.title) &&
        isText(card.source.date) && Number.isFinite(card.source.number)) &&
      Number.isFinite(card.hours) && isText(card.created) && isText(card.updated)) &&
    data.studies.every(study=>plainObject(study) && safeId(study.id) && gameIds.has(study.game) &&
      isText(study.title) && isText(study.question) && isText(study.body) && isText(study.updated) &&
      Array.isArray(study.cards) && study.cards.every(id=>cardIds.has(id)));
}

// v1 → v2. Nothing written by the user is dropped: memos, classified facts, notes and
// chapter fields all land as cards, chapter syntheses or studies.
function migrateV1(old){
  const now=new Date().toISOString();
  const joined=entries=>entries.filter(([,value])=>value && String(value).trim()).map(([label,value])=>`**${label}**: ${value}`).join("\n");
  const games=old.games.map(({blueprint:written={},chapterUpdates={},...game})=>{
    const chapters={};
    for(const [index,values] of Object.entries(written)){
      const summary=joined(blueprint[index].fields.map(([key,label])=>[label,values[key]]));
      if(summary) chapters[index]={summary,updated:chapterUpdates[index] || now};
    }
    return {...game,chapters};
  });
  const hoursOf=id=>games.find(game=>game.id===id)?.hours ?? 0;
  const card=(game,text,{stage="observed",feeling="",chapter=null,date=now}={})=>
    ({id:gid(),game,text,stage,feeling,chapter,source:null,hours:hoursOf(game),created:date,updated:date});
  const cards=[];
  const studies=[];
  const observations=old.observations ?? [];
  for(const memo of observations){
    const text=joined([["플레이 구간",memo.level],["시점",memo.session],...observationFields.map(([key,label])=>[label,memo[key]])]);
    if(text) cards.push(card(memo.game,text,{date:memo.updated || now}));
  }
  for(const finding of old.findings ?? []){
    const memo=observations.find(item=>item.id===finding.observation);
    if(!memo) continue;
    const text=[finding.sentence || finding.fact,finding.fact && finding.sentence ? `관찰 사실: ${finding.fact}` : "",
      finding.interpretation ? `해석: ${finding.interpretation}` : "",finding.check ? `다음 확인: ${finding.check}` : ""].filter(Boolean).join("\n\n");
    cards.push(card(memo.game,text,{chapter:finding.chapter,date:memo.updated || now}));
  }
  const legacyFields={
    system:[["role","역할"],["cost","입력·비용"],["result","결과"],["intent","추정 기획 의도"]],
    experience:[["moment","발생 시점"],["event","현상"],["feeling","감정"],["evidence","근거"],["interpretation","나의 해석"],["alternatives","다른 가능한 해석"]],
    essay:[["identity","이 게임은 무엇인가?"],["loop","핵심 구조"],["fun","왜 재미있는가?"],["friction","무엇이 불편한가?"],["distinct","특색"],["value","가치"],["conclusion","새롭게 이해한 것"]],
    video:[["opening","오프닝"],["intro","게임 소개"],["play","플레이 방법"],["fun","재미와 근거"],["friction","불편함과 호불호"],["audience","추천 대상"],["conclusion","결론"]]
  };
  for(const doc of old.docs){
    if(doc.sample) continue;
    const body=joined((legacyFields[doc.kind] ?? []).map(([key,label])=>[label,doc[key]]));
    const date=doc.updated || now;
    if(doc.kind==="system") cards.push(card(doc.game,`**${doc.title}**\n\n${body}`,{stage:doc.intent ? "hypothesis" : "observed",chapter:doc.category+1,date}));
    else if(doc.kind==="experience") cards.push(card(doc.game,`**${doc.title}**\n\n${body}`,{feeling:doc.type,chapter:9,date}));
    else studies.push({id:gid(),game:doc.game,title:doc.title,question:"",body,cards:[],updated:date});
  }
  const {observations:_o,findings:_f,example:_e,...rest}=old;
  return {...rest,version:2,games,docs:[],cards,studies};
}

function upgrade(data){
  if(validV2(data)) return data;
  if(valid(data)){
    const next=migrateV1(data);
    if(validV2(next)) return next;
  }
  return null;
}
