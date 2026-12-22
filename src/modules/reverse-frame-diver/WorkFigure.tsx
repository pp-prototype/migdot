import { useId, type CSSProperties } from 'react'
import { Icon } from '../../shared/Icon'
import type { FlowStep, LoopData, Part, Screen } from './model'
import { frameNo } from './paths'
import { loopPoint, partKinds, sitemapTree, treeDepth, type TreeNode, type WorkKind } from './works'
import styles from './diver.module.css'

/** The figures the app draws from a work's fields. They read the screen library and the photo URLs they are given. */

type Urls = Record<string, string>

export function Thumb({ screen, urls, n }: { screen: Screen | undefined; urls: Urls; n?: number }) {
  const src = screen && urls[screen.photo.path]
  return <div className={styles.frame}>
    {screen ? (src ? <img src={src} alt={screen.name} /> : <span className={styles.muted}>불러오는 중…</span>) : <span className={styles.muted}>빠진 화면</span>}
    {n !== undefined && <span className={styles.frameNo}>{frameNo(n)}</span>}
  </div>
}

export function ScreensFigure({ screens, urls }: { screens: Screen[]; urls: Urls }) {
  return <ul className={styles.frames} aria-label="모은 화면">{screens.map((s, i) => <li key={s.id}>
    <Thumb screen={s} urls={urls} n={i + 1} />
    <span className={styles.screenName}>{s.name}</span>
  </li>)}</ul>
}

export function SitemapFigure({ screens, urls }: { screens: Screen[]; urls: Urls }) {
  const tree = sitemapTree(screens)
  const depth = treeDepth(tree)
  const branch = (nodes: TreeNode[], level: number) => <ul className={level ? styles.treeLevel : styles.tree}>{nodes.map(node => <li key={node.screen.id}>
    <div className={styles.treeNode}>
      <span className={styles.treeThumb}><Thumb screen={node.screen} urls={urls} /></span>
      <span>{node.screen.name}</span>
      {node.children.length > 0 && <span className={styles.aka}>{node.children.length}</span>}
    </div>
    {node.children.length > 0 && branch(node.children, level + 1)}
  </li>)}</ul>
  return <div className={styles.figureBody} aria-label="화면 구조도" role="group">
    <p className={styles.figureMeta}>맨 위 화면 {tree.length}개 · 가장 깊은 화면까지 {Math.max(depth - 1, 0)}번</p>
    {branch(tree, 0)}
  </div>
}

export function FlowFigure({ task, steps, screens, urls }: { task: string; steps: FlowStep[]; screens: Screen[]; urls: Urls }) {
  const byId = new Map(screens.map(s => [s.id, s]))
  return <div className={styles.figureBody} role="group" aria-label={`과업 흐름도: ${task}`}>
    <p className={styles.figureMeta}>{task || '흐름으로 그릴 일'} · {steps.length}단계</p>
    <ol className={styles.flow}>{steps.map((step, i) => <li key={i} className={styles.flowStep}>
      <div className={styles.flowScreen}>
        <span className={styles.flowNo}>{i + 1}</span>
        <Thumb screen={byId.get(step.screenId)} urls={urls} />
        <span className={styles.screenName}>{byId.get(step.screenId)?.name ?? '빠진 화면'}</span>
        {step.branch && <span className={styles.flowBranch}>갈림길 · {step.branch.when || '조건'} → {byId.get(step.branch.screenId)?.name ?? '빠진 화면'}</span>}
      </div>
      {i < steps.length - 1 && <div className={styles.flowArrow}>
        <span>{step.action || '행동'}</span>
        <Icon name="arrow" style={{ width: 16, height: 16 }} />
      </div>}
    </li>)}</ol>
  </div>
}

function Ring({ label, steps }: { label: string; steps: string[] }) {
  const n = steps.length
  const head = `ring-head-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  // Arc arrows run between neighbouring steps along the ring; the labels sit on the ring at each step.
  const arcs = steps.map((_, i) => {
    const gap = 0.32
    const a = loopPoint(i + gap, n, 50, 50, 36)
    const b = loopPoint(i + 1 - gap, n, 50, 50, 36)
    return `M ${a.x} ${a.y} A 36 36 0 0 1 ${b.x} ${b.y}`
  })
  return <figure className={styles.ring} aria-label={label}>
    <div className={styles.ringArt}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs><marker id={head} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 6 3 0 6Z" /></marker></defs>
        {arcs.map((d, i) => <path key={i} d={d} markerEnd={`url(#${head})`} />)}
      </svg>
      {steps.map((text, i) => {
        const p = loopPoint(i, n, 50, 50, 36)
        return <span key={i} className={styles.ringStep} style={{ left: `${p.x}%`, top: `${p.y}%` } as CSSProperties}>{text}</span>
      })}
      <span className={styles.ringLabel}>{label}</span>
    </div>
    {/* The same loop as a sentence, for narrow screens and screen readers. */}
    <ol className={styles.ringList}>{steps.map((text, i) => <li key={i}>{text}</li>)}<li className={styles.muted}>다시 {steps[0]}</li></ol>
  </figure>
}

export function LoopFigure({ loop }: { loop: LoopData }) {
  const core = loop.core.filter(x => x.trim())
  const meta = loop.meta.filter(x => x.trim())
  return <div className={styles.rings}>
    {core.length > 0 ? <Ring label="핵심 루프" steps={core} /> : <p className={styles.muted}>핵심 루프 칸을 채우면 여기에 원이 그려집니다.</p>}
    {meta.length > 0 && <Ring label="바깥 루프" steps={meta} />}
  </div>
}

/** A part shown as the cut-out of its screen, without making a new picture. */
export function PartCrop({ part, screen, urls }: { part: Part; screen: Screen | undefined; urls: Urls }) {
  const src = screen && urls[screen.photo.path]
  const { x, y, w, h } = part.box
  const ratio = screen ? (w * screen.photo.width) / (h * screen.photo.height) : 1
  const style: CSSProperties = {
    aspectRatio: String(Math.min(Math.max(ratio, 0.3), 6)),
    backgroundImage: src ? `url("${src}")` : undefined,
    backgroundSize: `${100 / w}% ${100 / h}%`,
    backgroundPosition: `${w < 1 ? (x / (1 - w)) * 100 : 0}% ${h < 1 ? (y / (1 - h)) * 100 : 0}%`,
  }
  return <div className={styles.crop} style={style} role="img" aria-label={part.name} />
}

export function PartsFigure({ parts, screens, urls }: { parts: Part[]; screens: Screen[]; urls: Urls }) {
  const byId = new Map(screens.map(s => [s.id, s]))
  const groups = [...partKinds, ...new Set(parts.map(p => p.kind).filter(k => !(partKinds as readonly string[]).includes(k)))]
    .map(kind => ({ kind, items: parts.filter(p => p.kind === kind) })).filter(g => g.items.length)
  return <div className={styles.figureBody} role="group" aria-label="컴포넌트 목록">
    <p className={styles.figureMeta}>부품 {parts.length}개 · 종류 {groups.length}가지</p>
    {groups.map(g => <section key={g.kind} className={styles.partGroup}>
      <h5>{g.kind} <span className={styles.aka}>{g.items.length}</span></h5>
      <ul className={styles.partGrid}>{g.items.map(p => <li key={p.id}>
        <PartCrop part={p} screen={byId.get(p.screenId)} urls={urls} />
        <span className={styles.screenName}>{p.name}</span>
        <span className={styles.partMeta}>{[p.variant, byId.get(p.screenId)?.name].filter(Boolean).join(' · ')}</span>
      </li>)}</ul>
    </section>)}
  </div>
}

/** The finished figure of a work, as the paper shows it. */
export function WorkFigure({ kind, screens, urls, flow, loop, parts }: {
  kind: WorkKind; screens: Screen[]; urls: Urls; flow?: { task: string; steps: FlowStep[] }; loop?: LoopData; parts?: Part[]
}) {
  switch (kind) {
    case 'screens': return <ScreensFigure screens={screens} urls={urls} />
    case 'sitemap': return <SitemapFigure screens={screens} urls={urls} />
    case 'flow': return <FlowFigure task={flow?.task ?? ''} steps={flow?.steps ?? []} screens={screens} urls={urls} />
    case 'loop': return <LoopFigure loop={loop ?? { core: [], meta: [] }} />
    case 'parts': return <PartsFigure parts={parts ?? []} screens={screens} urls={urls} />
  }
}
