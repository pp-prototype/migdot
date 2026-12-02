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
    <div class="image-upload">
      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden aria-label="업로드할 이미지 선택">
      <button type="button" class="button"><span aria-hidden="true">＋</span> 이미지 업로드</button>
      <span class="drop-label">또는 이미지 파일을 여기에 끌어놓기</span><span class="upload-status" role="status" aria-live="polite"></span>
    </div>
    <div class="writing-tabs" aria-label="편집기 보기"><button type="button" data-pane="input" aria-pressed="true">Markdown 작성</button><button type="button" data-pane="preview" aria-pressed="false">미리보기</button></div>
    <div class="writing-split" data-view="input">
      <section class="writing-pane" aria-labelledby="source-heading"><header><h2 id="source-heading">Markdown 작성</h2><button type="button" class="image-help" id="image-help">이미지 삽입 안내</button></header><div class="writing-body" id="writing-input">${body}</div></section>
      <section class="writing-pane writing-preview" aria-labelledby="preview-heading"><header><h2 id="preview-heading">실시간 미리보기</h2></header><article class="writing-body markdown-body" id="writing-preview"></article></section>
    </div></form>`;
  const form=screen.querySelector("form");
  $("image-help").onclick=()=>{
    modal("Markdown 이미지 삽입",
      '<p>편집할 입력란을 선택한 뒤 <strong>이미지 업로드</strong>를 누르거나 이미지 파일을 입력란에 끌어놓으세요. JPG, PNG, WebP, GIF를 올릴 수 있습니다.</p>'+
      '<p>이미지는 문서와 함께 이 브라우저에 저장되며 JSON 백업에 포함됩니다. 큰 JPG·PNG·WebP는 저장할 때 크기를 줄입니다.</p>'+
      '<p>외부 이미지 주소도 입력할 수 있습니다.</p><pre><code>![이미지 설명](https://example.com/game-screen.png)</code></pre>');
  };
  const refresh=()=>{
    $("writing-preview").innerHTML=preview(new FormData(form));
  };
  function finish(target){
    activeEditor=undefined;
    draftImages.clear();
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
  function mayLeave(){
    if(saving){notify("저장이 끝나면 편집을 종료할 수 있습니다.");return false;}
    return !activeEditor.dirty || confirm("저장하지 않은 변경 사항이 있습니다. 편집을 종료할까요?");
  }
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
  setupImageUpload(form);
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
  form.onsubmit=async event=>{
    event.preventDefault();
    const data=new FormData(form);
    form.inert=true;
    try { await submit(data,finish); }
    finally { form.inert=false; }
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
  if(!activeEditor?.dirty && !saving) return;
  event.preventDefault();
  event.returnValue="";
});

function markdownField(name,label,value="",prompt="",fieldExample=false,diagram="",photoUpload=false){
  return `<div class="markdown-field"><div class="field-heading"><label for="write-field-${name}">${label}</label>${fieldExample ? `<button type="button" data-example-field="${name}" aria-label="${label} 작성 예시">예시</button>` : ""}${photoUpload ? `<button type="button" data-photo-upload="${name}">사진 추가</button>` : ""}</div>
    ${prompt ? `<div class="field-prompt markdown-body" id="write-prompt-${name}">${renderEssayMarkdown(prompt)}</div>` : ""}${diagram}<textarea id="write-field-${name}" name="${name}" ${name==="goals" ? "" : "data-image-target"} ${prompt ? `aria-describedby="write-prompt-${name}"` : ""} spellcheck="false" placeholder="Markdown으로 작성하세요">${esc(value)}</textarea></div>`;
}
function writingSections(fields,data){
  const content=fields.map(([name,label])=>{
    const value=fieldValue(data,name);
    return value ? `<section><h2>${label}</h2>${renderEssayMarkdown(value)}</section>` : "";
  }).join("");
  return content || '<p class="muted">왼쪽 편집기에 내용을 입력하면 여기에 표시됩니다.</p>';
}
function captureGuide(index){
  const capture=exampleChapterValue(index,"capture");
  return capture ? `<aside class="capture-guide markdown-body"><strong>사진</strong>${renderEssayMarkdown(capture)}</aside>` : "";
}
function chapterExample(index,field){
  const chapter=blueprint[index];
  const rule=chapterGuidance(index)[0][2];
  return (rule ? `<div class="chapter-rule markdown-body">${renderEssayMarkdown(rule)}</div>` : "")+
    chapter.fields.map(([name,label])=>{
      const value=exampleChapterValue(index,name);
      return value && (!field || name===field) ? `<section><h3>${esc(label)}</h3>${fieldDiagram(index,name,label)}${renderEssayMarkdown(value)}</section>` : "";
    }).join("")+
    captureGuide(index);
}
function noteExample(kind,category,field){
  const index=kind==="system" ? Number(category)+1 : 9;
  const content=kind==="system" ? cookieNoteExamples.system[index-1] : cookieNoteExamples[kind];
  const title=kind==="system" ? blueprint[index].title : kinds[kind];
  const body=fields[kind].map(([name,label],i)=>
    !field || name===field ? `<section><h3>${label}</h3>${renderEssayMarkdown(content[i])}</section>` : "").join("");
  return {title:`작성 예시 · ${title}`,body:body+captureGuide(index)};
}
