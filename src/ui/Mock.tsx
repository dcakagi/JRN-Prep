import { useEffect, useMemo, useState } from 'react'
import { shuffled } from '../core/rng.ts'
import { passes, score, isRight } from '../core/score.ts'
import { loadQuestion, loadQuestions } from '../data/load.ts'
import type { Question } from '../data/types.ts'
import type { Mock as MockRun, MockResult } from '../store/session.ts'
import { useApp, useLoaded, useNow, useSession } from './ctx.ts'
import { QuestionView } from './QuestionView.tsx'
import { clock, percent, shortName, span } from './text.ts'

/** The exam gives 2 h 40 min for a paper of 120 questions: 80 seconds a question. */
const PER_QUESTION = 80_000
const KINDS: Record<MockRun['kind'], [name: string, what: string]> = {
  A: ['Morning paper', '午前: all 120 questions, 2 h 40 min, as on the day'],
  B: ['Afternoon paper', '午後: all 120 questions, 2 h 40 min, as on the day'],
  H: ['Compulsory questions', '必修問題: all 50 of both papers. The exam asks 80% of these'],
  S: ['Short mix', '25 questions in the exam\'s proportions, about half an hour'],
}

export function Mock({ rest }: { rest: string }) {
  const { s } = useApp()
  useSession(s)
  const result = /^result\/(\d+)$/.exec(rest)
  if (result) return s.mocks[+result[1]] ? <Result r={s.mocks[+result[1]]} /> : <section className="panel"><p className="muted">There is no such result. <a href="#mock">Mock exams</a></p></section>
  if (s.mock && rest === 'run') return <Running m={s.mock} />
  return <Choose />
}

function Choose() {
  const { s } = useApp()
  const exam = s.index.exams[0]
  const q = s.index.q
  const start = (kind: MockRun['kind']) => {
    const of = q.id.filter(id => id.startsWith(String(exam.exam)))
    const sec = (id: string) => q.sec[s.qAt.get(id)!]
    let ids: string[]
    if (kind === 'A' || kind === 'B') ids = of.filter(id => id[3] === kind)
    else if (kind === 'H') ids = of.filter(id => sec(id) === 'h')
    else {
      const seed = Date.now() % 2 ** 31
      const pick = <T,>(list: T[], n: number, salt: number) => shuffled(list, seed + salt).slice(0, n)
      const cases = new Map<string, string[]>()
      for (const id of of.filter(id => sec(id) === 'j')) { const k = `${id[3]}${Math.floor((+id.slice(4, 7) - 91) / 3)}`; cases.set(k, [...(cases.get(k) ?? []), id]) }
      const order = new Map(of.map((id, i) => [id, i]))
      ids = [...pick(of.filter(id => sec(id) === 'h'), 6, 1), ...pick(of.filter(id => sec(id) === 'i'), 13, 2), ...pick([...cases.values()], 2, 3).flat()]
        .sort((a, b) => order.get(a)! - order.get(b)!)
    }
    const now = Date.now()
    void s.setMock({ kind, exam: exam.exam, ids, given: {}, flags: [], started: now, limit: kind === 'A' || kind === 'B' ? 160 * 60_000 : ids.length * PER_QUESTION, at: 0 }).then(() => { location.hash = '#mock/run' })
  }
  return (
    <section className="panel">
      <h1>Mock exam</h1>
      <p className="muted">Against the clock, and nothing is said until the end. Marked by the exam's own rules: 必修 and 一般 questions one point, 状況設定 two; pass marks of the {exam.name}: {exam.pass.hisshu[0]} of {exam.pass.hisshu[1]} on the compulsory questions and {exam.pass.rest[0]} of {exam.pass.rest[1]} on the rest.</p>
      {s.mock && (
        <div className="resume">
          <p><strong>{KINDS[s.mock.kind][0]}</strong> is under way: {Object.values(s.mock.given).filter(g => g.length).length} of {s.mock.ids.length} answered. The clock has kept running.</p>
          <div className="buttons">
            <a className="go button" href="#mock/run">Go on</a>
            <button className="danger" onClick={() => { if (confirm('Give up this mock exam? Its answers are not kept.')) void s.setMock(undefined) }}>Give it up</button>
          </div>
        </div>
      )}
      <ul className="kinds">
        {(Object.keys(KINDS) as MockRun['kind'][]).map(k => (
          <li key={k}><button disabled={!!s.mock} onClick={() => start(k)}><strong>{KINDS[k][0]}</strong><span className="muted small" lang="ja">{KINDS[k][1]}</span></button></li>
        ))}
      </ul>
      {s.mocks.length > 0 && <>
        <h2>Taken</h2>
        <ul className="rows">
          {s.mocks.map((r, i) => (
            <li key={r.at}><a href={`#mock/result/${i}`}>
              <span>{new Date(r.at).toLocaleDateString()} · {KINDS[r.kind][0]}</span>
              <span className={r.pass ? 'good' : 'bad'}>{r.hisshu[1] > 0 && `必修 ${r.hisshu[0]}/${r.hisshu[1]}`}{r.hisshu[1] > 0 && r.rest[1] > 0 && ' · '}{r.rest[1] > 0 && `${r.rest[0]}/${r.rest[1]}`} {r.pass ? '✓' : '✗'}</span>
            </a></li>
          ))}
        </ul>
      </>}
    </section>
  )
}

function Running({ m }: { m: MockRun }) {
  const { s } = useApp()
  const now = useNow(1000)
  const left = m.started + m.limit - now
  const items = useLoaded(() => Promise.all(m.ids.map(loadQuestion)), m.ids.join())
  const qs = Array.isArray(items) ? items.map(x => x.q) : items
  const [grid, setGrid] = useState(false)
  const id = m.ids[m.at]
  const go = (at: number) => { setGrid(false); void s.setMock({ ...m, at: Math.max(0, Math.min(m.ids.length - 1, at)) }) }
  useEffect(() => { scrollTo({ top: 0 }) }, [m.at])
  const answered = m.ids.filter(x => m.given[x]?.length).length
  const finish = (qsNow: Question[]) => {
    const sc = score(qsNow, x => m.given[x])
    const exam = s.index.exams.find(e => e.exam === m.exam)!
    const result: MockResult = { at: Date.now(), kind: m.kind, exam: m.exam, hisshu: sc.hisshu, rest: sc.rest, pass: passes(sc, exam.pass).all, took: Math.min(m.limit, Date.now() - m.started), ids: m.ids, given: m.given }
    void s.finishMock(result, qsNow).then(() => { location.hash = '#mock/result/0' })
  }
  useEffect(() => { if (left <= 0 && Array.isArray(qs)) finish(qs) }) // time is up
  if (qs instanceof Error) return <section className="panel"><p className="verdict bad">The questions could not be read: {qs.message}</p></section>
  if (!qs) return <section className="panel"><p className="muted">Reading…</p></section>
  const q = qs[m.at]
  const flagged = m.flags.includes(id)
  return (
    <section className="panel mock">
      <div className="progress">
        <span>{m.at + 1} / {m.ids.length}</span>
        <span className={`clock${left < 5 * 60_000 ? ' bad' : ''}`} aria-label="Time left">{clock(left)}</span>
        <button className="linkish" onClick={() => setGrid(g => !g)} aria-pressed={grid}>{grid ? 'Back to the question' : `Overview (${answered} answered)`}</button>
      </div>
      {grid ? <>
        <ol className="grid">
          {m.ids.map((x, i) => (
            <li key={x}><button className={`${m.given[x]?.length ? 'filled' : ''}${m.flags.includes(x) ? ' flagged' : ''}${i === m.at ? ' here' : ''}`} onClick={() => go(i)}>{+x.slice(4, 7)}</button></li>
          ))}
        </ol>
        <p className="small muted">Filled: answered. Marked with a corner: flagged to come back to.</p>
        <div className="buttons">
          <button className="go" onClick={() => { if (confirm(answered < m.ids.length ? `${m.ids.length - answered} questions are not answered. Finish all the same?` : 'Finish and see the result?')) finish(qs) }}>Finish the exam</button>
        </div>
      </> : <>
        <QuestionView key={id} q={q} scenario={Array.isArray(items) ? items[m.at].scenario : undefined} mode="mock" given={m.given[id]} onGiven={g => void s.setMock({ ...m, given: { ...m.given, [id]: g } })} />
        <div className="after">
          <button onClick={() => go(m.at - 1)} disabled={m.at === 0}>‹ Back</button>
          <button onClick={() => void s.setMock({ ...m, flags: flagged ? m.flags.filter(x => x !== id) : [...m.flags, id] })} aria-pressed={flagged}>{flagged ? '⚑ Flagged' : '⚐ Flag'}</button>
          {m.at + 1 < m.ids.length ? <button className="go" onClick={() => go(m.at + 1)}>Next ›</button> : <button className="go" onClick={() => setGrid(true)}>Overview</button>}
        </div>
      </>}
    </section>
  )
}

function Result({ r }: { r: MockResult }) {
  const { s } = useApp()
  const qs = useLoaded(() => loadQuestions(r.ids), r.ids.join())
  const exam = s.index.exams.find(e => e.exam === r.exam)!
  const p = passes({ hisshu: r.hisshu, rest: r.rest, right: 0, marked: 0, left: 0 }, exam.pass)
  const marks = useMemo(() => Array.isArray(qs) ? qs.map(q => isRight(q, r.given[q.id])) : [], [qs, r])
  return (
    <section className="panel">
      <h1>{KINDS[r.kind][0]}: result</h1>
      <p className={`big ${r.pass ? 'good' : 'bad'}`}>{r.pass ? 'Passed' : 'Not passed'} <span className="muted small">by the pass marks of the {exam.name}, in proportion</span></p>
      <table className="table">
        <tbody>
          {r.hisshu[1] > 0 && <tr><th lang="ja">必修問題</th><td>{r.hisshu[0]} / {r.hisshu[1]} points ({percent(r.hisshu[0], r.hisshu[1])})</td><td className={p.hisshu ? 'good' : 'bad'}>needs {p.needH}</td></tr>}
          {r.rest[1] > 0 && <tr><th lang="ja">一般・状況設定</th><td>{r.rest[0]} / {r.rest[1]} points ({percent(r.rest[0], r.rest[1])})</td><td className={p.rest ? 'good' : 'bad'}>needs {p.needR}</td></tr>}
        </tbody>
      </table>
      <p className="muted small">Taken {new Date(r.at).toLocaleString()} in {span(r.took)}. {marks.filter(x => x === undefined).length > 0 && 'A question the ministry left out of the marking counts for nothing.'}</p>
      <h2>Question by question</h2>
      {qs instanceof Error ? <p className="verdict bad">{qs.message}</p> : !qs ? <p className="muted">Reading…</p> : (['A', 'B'] as const).map(paper => {
        const mine = qs.map((q, i) => [q, i] as const).filter(([q]) => q.paper === paper)
        if (!mine.length) return null
        return <div key={paper}>
          {new Set(qs.map(q => q.paper)).size > 1 && <p className="small muted paper" lang="ja">{paper === 'A' ? '午前' : '午後'}</p>}
          <ol className="grid review">
            {mine.map(([q, i]) => (
              <li key={q.id}><a className={marks[i] === undefined ? 'none' : marks[i] ? 'right' : r.given[q.id]?.length ? 'wrong' : 'blank'} href={`#q/${q.id}`} title={`${shortName(q.id)}: ${marks[i] === undefined ? 'not marked' : marks[i] ? 'right' : r.given[q.id]?.length ? 'wrong' : 'not answered'}`}>{q.no}</a></li>
            ))}
          </ol>
        </div>
      })}
      <p className="small muted">Green: right. Red: wrong. Outlined: not answered. Tap a number for the question and its explanation.</p>
      <div className="buttons"><a className="button" href="#mock">Mock exams</a></div>
    </section>
  )
}
