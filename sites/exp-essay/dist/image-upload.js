"use strict";

const imageReference = /^essay-image:(asset-[\w-]+)$/;
const imageData = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const draftImages = new Map();
const imageLimit = 320 * 1024;
const fileLimit = 12 * 1024 * 1024;

function validImages(images){
  return images === undefined || Boolean(images && typeof images==="object" && !Array.isArray(images) &&
    Object.entries(images).every(([id,data])=>imageReference.test("essay-image:"+id) &&
      typeof data==="string" && data.length<=Math.ceil(imageLimit/3)*4+32 && imageData.test(data)));
}
function savedImages(next){
  const {images={},...content}=next;
  const references=new Set(Array.from(JSON.stringify(content).matchAll(/essay-image:(asset-[\w-]+)/g),match=>match[1]));
  const used=Object.fromEntries([...references].map(id=>[id,draftImages.get(id) ?? images[id]]).filter(([,data])=>data));
  return Object.keys(used).length ? {...content,images:used} : content;
}
function resolveImage(reference){
  const id=imageReference.exec(reference)?.[1];
  const data=id && (draftImages.get(id) ?? state.images?.[id]);
  return data && imageData.test(data) ? data : "";
}
globalThis.resolveEssayImage=resolveImage;

function readImageData(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error("파일을 읽을 수 없습니다."));
    reader.readAsDataURL(file);
  });
}
function webpBlob(bitmap,scale){
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
  return new Promise(resolve=>canvas.toBlob(resolve,"image/webp",.82));
}
async function prepareImage(file){
  if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error("JPG, PNG, WebP, GIF 파일을 선택하세요.");
  if(!file.size || file.size>fileLimit) throw new Error("파일은 12MB 이하로 올려 주세요.");
  let bitmap;
  try { bitmap=await createImageBitmap(file); }
  catch { throw new Error("이미지를 열 수 없습니다."); }
  try {
    const maxSide=Math.max(bitmap.width,bitmap.height);
    if(file.size<=imageLimit && maxSide<=1600) return await readImageData(file);
    if(file.type==="image/gif") throw new Error("GIF는 320KB 이하, 가로·세로 1600px 이하로 올려 주세요.");
    let scale=Math.min(1,1600/maxSide);
    while(scale*maxSide>=1){
      const blob=await webpBlob(bitmap,scale);
      if(blob && blob.size<=imageLimit) return await readImageData(blob);
      scale*=.75;
    }
    throw new Error("이미지 크기를 줄인 뒤 다시 올려 주세요.");
  } finally {
    bitmap.close();
  }
}

function setupImageUpload(form){
  const toolbar=form.querySelector(".image-upload");
  const picker=toolbar.querySelector("input");
  const button=toolbar.querySelector("button");
  const status=toolbar.querySelector("[role=status]");
  const split=form.querySelector(".writing-split");
  const save=form.querySelector("[type=submit]");
  const writable="textarea[data-image-target]";
  let lastField;
  let busy=false;
  form.addEventListener("focusin",event=>{
    if(event.target.matches(writable)) lastField=event.target;
  });
  function fieldFor(target){
    return target.closest(writable) || (lastField?.isConnected ? lastField : form.querySelector(writable));
  }
  async function upload(files,field){
    if(!files.length || busy) return;
    if(!field){status.textContent="이미지를 넣을 Markdown 항목이 없습니다.";return;}
    busy=true;
    save.disabled=true;
    button.disabled=true;
    status.textContent="이미지를 준비하고 있습니다.";
    const entries=[];
    const failures=[];
    try {
      for(const file of files){
        try {
          const data=await prepareImage(file);
          const id="asset-"+gid();
          const name=file.name.replace(/\.[^.]+$/,"").replace(/[\[\]\\\r\n]/g," ").trim() || "업로드 이미지";
          entries.push({id,data,markdown:"!["+name+"](essay-image:"+id+")"});
        } catch(error){ failures.push(error.message); }
      }
      if(!form.isConnected) return;
      if(!field.isConnected){
        status.textContent="작성 항목이 바뀌었습니다. 이미지를 다시 넣어 주세요.";
        return;
      }
      if(entries.length){
        const {selectionStart:start,selectionEnd:end}=field;
        const before=field.value.slice(0,start);
        const after=field.value.slice(end);
        const prefix=before ? before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n" : "";
        const suffix=after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
        for(const {id,data} of entries) draftImages.set(id,data);
        field.setRangeText(prefix+entries.map(entry=>entry.markdown).join("\n\n")+suffix,start,end,"end");
        field.dispatchEvent(new Event("input",{bubbles:true}));
        field.focus({preventScroll:true});
      }
      status.textContent=[entries.length ? `이미지 ${entries.length}개 삽입` : "",...new Set(failures)].filter(Boolean).join(" · ");
    } finally {
      busy=false;
      save.disabled=false;
      button.disabled=false;
      picker.value="";
    }
  }
  button.onclick=()=>picker.click();
  form.addEventListener("click",event=>{
    const trigger=event.target.closest("[data-photo-upload]");
    if(!trigger || busy) return;
    const field=form.elements.namedItem(trigger.dataset.photoUpload);
    if(!field?.matches(writable)) return;
    lastField=field;
    field.focus({preventScroll:true});
    picker.click();
  });
  picker.onchange=()=>upload([...picker.files],fieldFor(button));
  function fileDrag(event){ return Array.from(event.dataTransfer?.types || []).includes("Files"); }
  form.addEventListener("dragover",event=>{
    if(!fileDrag(event)) return;
    event.preventDefault();
    const target=event.target.closest(".image-upload, .writing-split");
    event.dataTransfer.dropEffect=target && !busy ? "copy" : "none";
    toolbar.classList.toggle("dragging",Boolean(target) && !busy);
  });
  form.addEventListener("dragleave",event=>{
    if(!form.contains(event.relatedTarget)) toolbar.classList.remove("dragging");
  });
  form.addEventListener("drop",event=>{
    if(!fileDrag(event)) return;
    event.preventDefault();
    toolbar.classList.remove("dragging");
    if(event.target.closest(".image-upload") || split.contains(event.target)){
      upload([...event.dataTransfer.files],fieldFor(event.target));
    }
  });
}
