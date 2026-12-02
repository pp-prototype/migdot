"use strict";

let diagramSerial=0;

function wrapDiagramLabel(text,limit){
  const measure=value=>Array.from(value).reduce((width,char)=>width+(/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(char) ? 1 : .56),0);
  const lines=[];
  let line="";
  for(const word of text.split(/\s+/)){
    const combined=line ? line+" "+word : word;
    if(line && measure(combined)>limit){lines.push(line);line=word;}
    else line=combined;
  }
  if(line) lines.push(line);
  return lines;
}

function svgDiagram({width,height,nodes,edges},label,variant=""){
  const marker="diagram-arrow-"+ ++diagramSerial;
  function connection(from,to){
    const a=nodes[from],b=nodes[to];
    if(a.y===b.y){
      const direction=b.x>a.x ? 1 : -1;
      const start=direction>0 ? a.x+a.w+1 : a.x-1;
      const end=direction>0 ? b.x-6 : b.x+b.w+6;
      return `M ${start} ${a.y+a.h/2} H ${end}`;
    }
    const direction=b.y>a.y ? 1 : -1;
    const x1=a.x+a.w/2,x2=b.x+b.w/2;
    const y1=direction>0 ? a.y+a.h+1 : a.y-1;
    const y2=direction>0 ? b.y-6 : b.y+b.h+6;
    const between=(y1+y2)/2;
    return `M ${x1} ${y1} V ${between} H ${x2} V ${y2}`;
  }
  return `<svg class="diagram-svg ${variant}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <defs><marker id="${marker}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path class="diagram-tip" d="M 0 0 L 10 5 L 0 10 z"/></marker></defs>
    ${edges.map(([from,to])=>`<path class="diagram-edge" d="${connection(from,to)}" marker-end="url(#${marker})"/>`).join("")}
    ${nodes.map(({x,y,w,h,title,detail,tone="neutral"})=>{
      const head=wrapDiagramLabel(title,(w-14)/14);
      const sub=detail ? wrapDiagramLabel(detail,(w-14)/12) : [];
      const lineCount=head.length+sub.length;
      const base=y+h/2-(lineCount-1)*8;
      const shape=tone==="decision" ?
        `<polygon points="${x+w/2},${y} ${x+w},${y+h/2} ${x+w/2},${y+h} ${x},${y+h/2}"/>` :
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>`;
      return `<g class="diagram-node ${tone}">
        ${shape}
        <text x="${x+w/2}" y="${base}" text-anchor="middle" dominant-baseline="central">${head.map((line,i)=>`<tspan x="${x+w/2}" dy="${i ? 16 : 0}">${esc(line)}</tspan>`).join("")}</text>
        ${sub.length ? `<text class="diagram-sub" x="${x+w/2}" y="${base+head.length*16}" text-anchor="middle" dominant-baseline="central">${sub.map((line,i)=>`<tspan x="${x+w/2}" dy="${i ? 15 : 0}">${esc(line)}</tspan>`).join("")}</text>` : ""}
      </g>`;
    }).join("")}
  </svg>`;
}

function visualSequence(steps,label){
  const graph=compact=>{
    const twoRows=compact && steps.length>2;
    const columns=twoRows ? 2 : steps.length;
    const w=124,h=52,dx=29,dy=22;
    const nodes=steps.map((title,index)=>{
      const row=twoRows ? Math.floor(index/2) : 0;
      const col=twoRows && row%2===1 ? 1-index%2 : index%columns;
      return {x:3+col*(w+dx),y:3+row*(h+dy),w,h,title,tone:index===0 ? "start" : index===steps.length-1 ? "result" : "neutral"};
    });
    return {width:6+columns*w+(columns-1)*dx,height:6+(twoRows ? 2*h+dy : h),nodes,
      edges:steps.slice(1).map((_,index)=>[index,index+1])};
  };
  const alt=label+". "+steps.join(" → ");
  return `<div class="research-diagram diagram-sequence${steps.length>2 ? " diagram-with-compact" : ""}">${svgDiagram(graph(false),alt,"diagram-wide")}${steps.length>2 ? svgDiagram(graph(true),alt,"diagram-compact") : ""}</div>`;
}

function visualStructure(layers,edges,label,description){
  const largest=Math.max(...layers.map(layer=>layer.length));
  const width=largest===3 ? 462 : 390;
  const gap=17, margin=5, tile=Math.min(190,Math.floor((width-margin*2-(largest-1)*gap)/largest));
  const nodes=layers.flatMap((layer,row)=>layer.map(([title,detail,tone],column)=>({
    title,detail,tone,w:tile,h:70,
    x:(width-(layer.length*tile+(layer.length-1)*gap))/2+column*(tile+gap),y:4+row*102
  })));
  return `<div class="research-diagram diagram-structure">${svgDiagram({width,height:8+70+(layers.length-1)*102,nodes,edges},label+". "+description)}</div>`;
}

const researchFigures = [
  {
    layers:[
      [["플레이 중 장면 선택","새 레벨 · 대상 · 예상 밖 결과","start"]],
      [["시점과 장소","Lv. 1 · 첫 사냥 구간"],["행동과 변화","공격 · 접촉 · HP 감소"],["근거와 감정","영상 시각 · 어려움"]],
      [["플레이 메모 1장","한 장면을 그대로 저장","result"]]
    ],
    edges:[[0,1],[0,2],[0,3],[1,4],[2,4],[3,4]],
    description:"한 장면의 시점과 장소, 행동과 변화, 근거와 감정을 한 메모에 모은다."
  },
  {
    layers:[
      [["플레이 메모 1장","첫 사냥 구간에서 접촉해 피격","start"]],
      [["등장 장소","첫 구간에 몬스터 등장"],["피격 결과","접촉 직후 HP 감소"],["느낀 어려움","거리 파악이 어려움"]],
      [["콘텐츠·월드","제공 순서","result"],["전투·상호작용","행동별 상태 전이","result"],["경험 해석","경험과 추정 의도","review"]]
    ],
    edges:[[0,1],[0,2],[0,3],[1,4],[2,5],[3,6]],
    description:"같은 메모에서 등장 장소는 콘텐츠·월드, 접촉 피해는 전투·상호작용, 어려움은 경험 해석으로 분류한다."
  },
  {
    layers:[
      [["비교 조건 고정","맵 · 몬스터 · 장비 · 시작 HP","start"]],
      [["A · 접촉함","공격 없이 접촉, 3회","neutral"],["B · 접촉 안 함","거리 유지, 3회","neutral"]],
      [["HP 전후 차이 비교","두 조건의 변화값과 시점 기록","result"]],
      [["다음 확인","공격 여부나 연속 접촉은 별도 비교","review"]]
    ],
    edges:[[0,1],[0,2],[1,3],[2,3],[3,4]],
    description:"시작 조건을 고정하고 접촉 여부만 다르게 하여 HP 변화를 비교한다."
  },
  {
    layers:[
      [["원본 메모","Lv. 1 장면과 근거","start"],["재연에서 확인한 사실","접촉 뒤 HP 감소","start"]],
      [["전투·상호작용","행동별 상태 전이"]],
      [["조건과 입력","몬스터와 접촉"],["관찰한 변화","캐릭터 HP 감소"],["확인할 항목","감소량 산식 · 연속 판정","review"]],
      [["기획서 한 칸","작성한 규칙과 원본 근거 연결","result"]]
    ],
    edges:[[0,2],[1,2],[2,3],[2,4],[2,5],[3,6],[4,6],[5,6]],
    description:"원본 메모와 검증 사실을 상태 전이 칸에 연결하고, 조건과 변화와 미확인을 구분한다."
  }
];

function researchFigure(index,label){
  const {layers,edges,description}=researchFigures[index];
  return visualStructure(layers,edges,label,description);
}

const chapterFigures=[
  [[["게임 개요"],["장르·인원"],["핵심 경험"],["분석 범위"]],[[0,1],[0,2],[0,3]]],
  [[["시작 상태"],["플레이 행동"],["상태 갱신"],["계속 플레이"],["승리·막힘"]],[[0,1],[1,2],[2,3],[2,4]]],
  [[["플레이어 입력"],["조건 검사"],["허용"],["거부"],["상태 갱신"],["상태 유지"]],[[0,1],[1,2],[1,3],[2,4],[3,5]]],
  [[["콘텐츠"],["영역·배치"],["노출 조건"],["대표 경로"]],[[0,1],[0,2],[1,3],[2,3]]],
  [[["초기 상태"],["조건 충족"],["획득·해금"],["다음 판에 유지"],["판 종료 시 초기화"]],[[0,1],[1,2],[2,3],[2,4]]],
  [[["획득처"],["보유 자원"],["소비·차감"],["지급·보상"]],[[0,1],[1,2],[2,3]]],
  [[["게임 상태"],["입력 전 정보"],["입력 후 판정"],["선택 가능성 인지"],["성공·실패 피드백"]],[[0,1],[0,2],[1,3],[2,4]]],
  [[["참여와 운영"],["참여자·권한"],["이벤트·일정"],["공유 결과"],["만료 처리"]],[[0,1],[0,2],[1,3],[2,4]]],
  [[["설정"],["플레이어 역할"],["발생 조건"],["전달되는 장면·정보"]],[[0,1],[1,2],[2,3]]],
  [[["관찰과 근거"],["경험 해석"],["재연·비교"],["합격 사례"],["남은 질문"]],[[0,1],[1,2],[2,3],[2,4]]]
];
const chapterBands=[[1,3],[1,1,1,2],[1,1,2,2],[1,2,1],[1,1,1,2],[1,1,1,1],[1,2,2],[1,2,2],[1,1,1,1],[1,1,1,2]];
function visualChapter(index,label){
  const [titles,edges]=chapterFigures[index];
  let next=0;
  const layers=chapterBands[index].map(length=>Array.from({length},()=>{
    const position=next++;
    const title=titles[position][0];
    const tone=title==="조건 검사" ? "decision" : position===0 ? "start" :
      edges.some(([from])=>from===position) ? "neutral" : "result";
    return [title,"",tone];
  }));
  return visualStructure(layers,edges,label,edges.map(([from,to])=>titles[from][0]+" → "+titles[to][0]).join(". "));
}
