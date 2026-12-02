"use strict";

let activeEditor;

function editScreen({title,context="",body,preview,submit,example,action="저장",extra=""}){
  const screen=$("edit-screen");
  const origin=location.hash || "#home";
  const trigger=document.activeElement;
  screen.innerHTML=`<form class="writing-form"><header class="writing-top"><div class="writing-heading">
    <button type="button" id="exit-editor" aria-label="편집 화면 나가기">← <span>나가기</span></button>
    <div><p class="meta">${esc(context)}</p><h1>${esc(title)}</h1></div></div>
    <div class="writing-actions">${extra}${example ? '<button type="button" id="editor-example">작성 예시</button>' : ""}<button type="submit" class="primary">${action}</button></div>
    </header>
    <div class="writing-tabs" aria-label="편집기 보기"><button type="button" data-pane="input" aria-pressed="true">Markdown 작성</button><button type="button" data-pane="preview" aria-pressed="false">미리보기</button></div>
    <div class="writing-split" data-view="input">
      <section class="writing-pane" aria-labelledby="source-heading"><header><h2 id="source-heading">Markdown 작성</h2><span>제목 · 목록 · 표 · 코드</span></header><div class="writing-body" id="writing-input">${body}</div></section>
      <section class="writing-pane writing-preview" aria-labelledby="preview-heading"><header><h2 id="preview-heading">실시간 미리보기</h2></header><article class="writing-body markdown-body" id="writing-preview"></article></section>
    </div></form>`;
  const form=screen.querySelector("form");
  const refresh=()=>{
    $("writing-preview").innerHTML=preview(new FormData(form));
  };
  function finish(target){
    activeEditor=undefined;
    screen.hidden=true;
    screen.replaceChildren();
    document.body.classList.remove("editing");
    if(target){
      history.replaceState(null,"",target);
      render();
      if(!focusChapter()) window.scrollTo(0,0);
      const heading=$("main").querySelector("h1");
      if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
    } else if(trigger?.isConnected) trigger.focus({preventScroll:true});
  }
  function mayLeave(){return !activeEditor.dirty || confirm("저장하지 않은 변경 사항이 있습니다. 편집을 종료할까요?");}
  function cancel(){
    if(!mayLeave()) return;
    activeEditor.dirty=false;
    history.back();
  }
  history.pushState({essayEditor:true},"",location.href);
  activeEditor={dirty:false,finish,mayLeave,origin};
  document.body.classList.add("editing");
  screen.hidden=false;
  $("exit-editor").onclick=cancel;
  if(example){
    const showExample=field=>{
      const {title,body}=example(new FormData(form),field);
      modal(esc(title),`<div class="markdown-body editor-example-body">${body}</div>`);
    };
    $("editor-example").onclick=()=>showExample();
    form.addEventListener("click",event=>{
      const button=event.target.closest("[data-example-field]");
      if(button) showExample(button.dataset.exampleField);
    });
  }
  screen.querySelectorAll("[data-pane]").forEach(button=>button.onclick=()=>{
    screen.querySelector(".writing-split").dataset.view=button.dataset.pane;
    screen.querySelectorAll("[data-pane]").forEach(tab=>tab.setAttribute("aria-pressed",String(tab===button)));
  });
  form.addEventListener("input",()=>{
    activeEditor.dirty=true;
    refresh();
  });
  form.onsubmit=event=>{
    event.preventDefault();
    submit(new FormData(form),finish);
  };
  refresh();
  $("source-heading").tabIndex=-1;
  $("source-heading").focus();
  return {form,refresh,finish};
}

window.addEventListener("popstate",()=>{
  if(!activeEditor || history.state?.essayEditor) return;
  if(!activeEditor.mayLeave()){
    history.pushState({essayEditor:true},"",activeEditor.origin);
    return;
  }
  if($("dialog").open) $("dialog").close();
  activeEditor.finish();
});
window.addEventListener("beforeunload",event=>{
  if(!activeEditor?.dirty) return;
  event.preventDefault();
  event.returnValue="";
});

function markdownField(name,label,value="",prompt="",fieldExample=false){
  return `<div class="markdown-field"><div class="field-heading"><label for="write-field-${name}">${label}</label>${fieldExample ? `<button type="button" data-example-field="${name}" aria-label="${label} 작성 예시">예시</button>` : ""}</div>
    ${prompt ? `<small id="write-prompt-${name}">${prompt}</small>` : ""}<textarea id="write-field-${name}" name="${name}" ${prompt ? `aria-describedby="write-prompt-${name}"` : ""} spellcheck="false" placeholder="Markdown으로 작성하세요">${esc(value)}</textarea></div>`;
}
function writingSections(fields,data){
  const content=fields.map(([name,label])=>{
    const value=fieldValue(data,name);
    return value ? `<section><h2>${label}</h2>${renderEssayMarkdown(value)}</section>` : "";
  }).join("");
  return content || '<p class="muted">왼쪽 편집기에 내용을 입력하면 여기에 표시됩니다.</p>';
}
function chapterExample(index,field){
  const chapter=blueprint[index];
  return `<p class="chapter-rule">${esc(chapter.rule)}</p>`+
    chapter.fields.filter(([name])=>!field || name===field).map(([,label,,value])=>`<section><h3>${esc(label)}</h3>${renderEssayMarkdown(value)}</section>`).join("");
}
const writingExamples={
  experience:[
    "등대에 도착한 첫 성공", "위쪽 길로 6턴 만에 등대에 도착했다.",
    "빛이 거의 바닥났다가 반딧불로 회복되는 순간 안도했다.",
    "시작 빛 5 · 이동 6회 · 반딧불 1개 획득 · 잔여 빛 2.",
    "제약이 있어 목적지까지의 거리와 회복 칸을 함께 계산하게 된다.",
    "최단 경로를 바로 찾는 사람에게는 경로 선택이 단순할 수 있다."
  ],
  essay:[
    "제한된 빛으로 등대에 도착하는 턴제 퍼즐이다.",
    "지도를 읽고 한 칸 이동한 뒤 남은 빛을 확인하는 행동을 반복한다.",
    "빛이 있는 칸까지 안전하게 이동하는 경로를 찾는 순간이 재미있다.",
    "재도전에서 지도가 고정되어 익숙해진 뒤에는 선택이 줄어들 수 있다.",
    "거리보다 중간에 빛을 채울 수 있는지가 경로의 가치를 결정한다.",
    "짧은 시간에 선택과 결과를 뚜렷하게 보고 싶은 퍼즐 플레이어에게 적합하다.",
    "이동 비용이 동일해도 회복 자원의 배치로 새로운 경로 선택을 만들 수 있다."
  ],
  video:[
    "같은 여섯 걸음, 반딧불을 거치느냐에 따라 결과가 달라진다.",
    "4×4 지도를 보여 주며 목표와 빛의 역할을 소개한다.",
    "한 턴을 시연하고 이동, 빛 소비, 칸 효과의 순서를 설명한다.",
    "반딧불 경로 성공 장면과 잔여 빛 2를 보여 준다.",
    "고정 지도가 재도전에서 주는 익숙함과 반복감을 비교한다.",
    "짧은 전략 퍼즐을 좋아하는 사람에게 위쪽 경로부터 권한다.",
    "자원 회복 위치가 플레이어의 판단을 바꾼다는 관찰로 마무리한다."
  ]
};
function noteExample(kind,category,field){
  const matches=([name])=>!field || name===field;
  if(kind==="system"){
    const index=Number(category)+1;
    const chapter=blueprint[index];
    const selectedExamples=[
      ["등대 도착을 목표로 이동과 빛 소비를 반복하게 한다.","인접 칸 이동에 빛 1과 턴 1을 사용한다.","다음 이동에 쓸 빛이 줄고, 도착 칸에 따라 빛을 얻거나 승리한다.","매 턴 최단 경로와 자원 회복 가능성을 함께 고려하도록 유도한 것으로 보인다."],
      ["시도한 이동이 가능한지 판정한다.","방향키 또는 인접 칸 터치를 입력한다.","벽이라면 이동을 취소하고 빛과 턴을 유지한다.","잘못된 입력이 자원 손실로 이어지지 않게 해 규칙 탐색을 돕는 것으로 보인다."],
      ["벽과 반딧불의 배치로 진행 경로를 만든다.","시작 위치에서 4×4 지도를 읽는다.","같은 거리의 경로라도 반딧불이 있는 길을 선택하게 된다.","자원 위치를 통해 목표까지의 여러 경로를 비교하도록 유도한 것으로 보인다."],
      ["반딧불을 한 판 안에서 모아 빛을 회복한다.","아직 수집하지 않은 반딧불 칸에 도착한다.","빛이 3 증가하고 표시가 사라진다. 재시작하면 되돌아온다.","같은 칸을 반복 방문해 자원을 얻는 경로를 제한한 것으로 보인다."],
      ["빛으로 이동 가능한 횟수를 제한한다.","이동에 빛 1을 쓰고 반딧불로 3을 얻는다.","남은 빛이 0이면 등대 도착을 제외하고 패배한다.","자원 효율과 목표 도달을 함께 계산하도록 유도한 것으로 보인다."],
      ["이동의 결과와 실패 이유를 바로 알려 준다.","유효한 칸이나 벽을 선택한다.","유효한 이동에는 빛 수치 변화, 벽에는 흔들림이 나타난다.","비용 차감 여부와 입력 검증 결과를 구별하기 쉽게 한 것으로 보인다."],
      ["고정 지도에서 같은 조건으로 바로 재도전하게 한다.","실패 후 다시 시작을 누른다.","플레이 상태가 초기화되고 지도 배치는 그대로 유지된다.","이전 시도의 정보를 새 시도에 재사용하도록 설계한 것으로 보인다."],
      ["꺼진 등대라는 설정으로 이동의 목적을 전달한다.","시작 문장을 읽고 등대에 도착한다.","승리 시 등대가 켜지고 안개가 걷힌다.","지도에서 달성한 목표를 이야기의 결말과 연결한 것으로 보인다."]
    ];
    return {title:`작성 예시 · ${chapter.title}`,body:`<p class="chapter-rule">${esc(chapter.rule)}</p>`+
      fields.system.map((entry,i)=>matches(entry) ? `<section><h3>${entry[1]}</h3>${renderEssayMarkdown(selectedExamples[index-1][i])}</section>` : "").join("")};
  }
  return {title:`작성 예시 · ${kinds[kind]}`,body:fields[kind].map((entry,i)=>
    matches(entry) ? `<section><h3>${entry[1]}</h3>${renderEssayMarkdown(writingExamples[kind][i])}</section>` : "").join("")};
}
