import { Link, useSearchParams } from 'react-router-dom'
import { discoveredConcepts, search, type Finding } from './research'
import { useDiver } from './store'
import { StatusMark } from './parts'
import { base } from './paths'
import styles from './diver.module.css'

export default function SearchView() {
  const { ws } = useDiver()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const result = search(ws, query)
  const known = discoveredConcepts(ws)
  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true })

  return <div className={styles.stack}>
    <section className={styles.panel} aria-labelledby="search-title">
      <h2 id="search-title">찾기</h2>
      <label className={styles.field}>
        <span>개념, 제품, 키워드</span>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="예: 입력 버퍼, 점프, coyote" />
      </label>
      {known.length > 0 && <div>
        <p className={styles.legend}>지금까지 찾은 개념</p>
        <ul className={styles.chips} aria-label="찾은 개념">{known.map(k => <li key={k.concept.id}>
          <button type="button" className={styles.conceptTag} onClick={() => setQuery(k.concept.name)}>{k.concept.name} <span>{k.findings.length}</span></button>
        </li>)}</ul>
      </div>}
    </section>

    {query.trim() && <>
      {result.concepts.length > 0 && <section aria-label="개념" className={styles.stack}>
        {result.concepts.map(({ concept, findings }) => <article key={concept.id} className={styles.panel}>
          <p className={styles.kicker}>개념</p>
          <h3>{concept.name} <span className={styles.aka}>{concept.aka}</span></h3>
          <p>{concept.summary}</p>
          {findings.length
            ? <Findings label={`${concept.name} 관찰`} findings={findings} />
            : <p className={styles.muted}>아직 이 개념을 가리킨 답이 없습니다.</p>}
        </article>)}
      </section>}
      {(result.findings.length > 0 || result.concepts.length === 0) && <section className={styles.panel} aria-label="관찰">
        <p className={styles.kicker}>관찰 {result.findings.length}개</p>
        {result.findings.length
          ? <Findings label="찾은 관찰" findings={result.findings} />
          : <p className={styles.muted}>"{query}" 검색어가 들어간 답이 없습니다.</p>}
      </section>}
    </>}
    {!query.trim() && !known.length && <p className={styles.empty}>아직 답한 관찰이 없습니다. 질문에 답하면 개념과 관찰을 여기서 찾을 수 있습니다.</p>}
  </div>
}

function Findings({ label, findings }: { label: string; findings: Finding[] }) {
  return <ul className={styles.findings} aria-label={label}>{findings.map(f => <li key={f.obs.id}>
    <Link to={`${base}/t/${f.target.id}/paper#q-${f.q.id}`}>{f.target.name}</Link>
    <p><StatusMark status={f.obs.status} /> {f.sentence}</p>
    {f.obs.note && <p className={styles.muted}>{f.obs.note}</p>}
  </li>)}</ul>
}
