import { useMemo } from 'react'
import { standing } from '../core/cards.ts'
import { needed } from '../core/score.ts'
import { SECTION_NAME, SUBJECTS, type Section } from '../data/types.ts'
import { dayOf } from '../store/session.ts'
import { useApp, useSession } from './ctx.ts'
import { percent } from './text.ts'

/** Of a set of questions: how many, how many answered, how many right the last time. */
export type Tally = { all: number; done: number; right: number }
export function tally(ids: string[], standingOf: (id: string) => string): Tally {
  const t = { all: 0, done: 0, right: 0 }
  for (const id of ids) { const st = standingOf(id); if (st === 'unmarked') continue; t.all++; if (st !== 'new') t.done++; if (st === 'right') t.right++ }
  return t
}

export function Bar({ t, need }: { t: Tally; need?: number }) {
  return (
    <div className="bar2" role="img" aria-label={`${t.right} right of ${t.done} answered, of ${t.all}`}>
      <i className="right" style={{ width: `${100 * t.right / (t.all || 1)}%` }} />
      <i className="wrong" style={{ width: `${100 * (t.done - t.right) / (t.all || 1)}%` }} />
      {need !== undefined && <b style={{ left: `${100 * need / (t.all || 1)}%` }} title="The pass mark" />}
    </div>
  )
}

export function Stats() {
  const { s } = useApp()
  useSession(s)
  const q = s.index.q
  const exam = s.index.exams[0]
  const st = (id: string) => s.standingOf(id)
  const bySection = (['h', 'i', 'j'] as Section[]).map(k => [k, tally(q.id.filter((_, i) => q.sec[i] === k), st)] as const)
  const subjects = Object.keys(SUBJECTS).filter(k => q.sub.includes(k))
  const bySubject = subjects.map(k => [k, tally(q.id.filter((_, i) => q.sub[i] === k), st)] as const)
  const words = useMemo(() => {
    let learning = 0, known = 0
    for (const c of s.cards.values()) if (standing(c) === 'known') known++; else learning++
    return { learning, known, skipped: s.index.vocab.id.filter((id, row) => !s.cards.has(id) && (s.hid.has(id) || s.knownByLevel(row))).length }
  }, [s, s.version]) // eslint-disable-line react-hooks/exhaustive-deps
  const days = useMemo(() => {
    const out: { d: string; q: number; c: number }[] = []
    const now = Date.now()
    for (let i = 13; i >= 0; i--) { const d = dayOf(now - i * 86_400_000); out.push({ d, q: s.days[d]?.q ?? 0, c: s.days[d]?.c ?? 0 }) }
    return out
  }, [s, s.version]) // eslint-disable-line react-hooks/exhaustive-deps
  const most = Math.max(1, ...days.map(d => d.q + d.c))
  const h = bySection[0][1]
  return (
    <section className="panel">
      <h1>Stats</h1>
      <h2>Questions, by section</h2>
      <table className="table">
        <tbody>
          {bySection.map(([k, t]) => (
            <tr key={k}><th lang="ja">{SECTION_NAME[k][0]}<span className="muted small"> {SECTION_NAME[k][1]}</span></th>
              <td className="wide"><Bar t={t} need={k === 'h' ? needed(t.all, exam.pass.hisshu) : undefined} /></td>
              <td>{t.right}/{t.all}</td><td className="muted">{percent(t.right, t.done)} of answered</td></tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">Green: right the last time. Red: wrong the last time. The line on 必修 is the exam's 80%: you have {h.right} of the {needed(h.all, exam.pass.hisshu)} needed.</p>
      {bySubject.length > 0 && <>
        <h2>By subject</h2>
        <table className="table">
          <tbody>
            {bySubject.map(([k, t]) => (
              <tr key={k}><th lang="ja">{SUBJECTS[k as keyof typeof SUBJECTS][0]}<span className="muted small"> {SUBJECTS[k as keyof typeof SUBJECTS][1]}</span></th>
                <td className="wide"><Bar t={t} /></td><td>{t.right}/{t.all}</td><td className="muted">{percent(t.right, t.done)}</td></tr>
            ))}
          </tbody>
        </table>
      </>}
      <h2>Words</h2>
      <p>{words.known} known, {words.learning} learning, {words.skipped} taken as known, of {s.index.vocab.id.length} words in the exam.</p>
      <h2>The last 14 days</h2>
      <div className="days" role="img" aria-label="Questions and cards of each of the last 14 days">
        {days.map(d => <div key={d.d} title={`${d.d}: ${d.q} questions, ${d.c} cards`}><i className="q" style={{ height: `${100 * d.q / most}%` }} /><i className="c" style={{ height: `${100 * d.c / most}%` }} /><span>{+d.d.slice(8)}</span></div>)}
      </div>
      <p className="small muted">Dark: questions answered. Light: word cards.</p>
      {s.mocks.length > 0 && <>
        <h2>Mock exams</h2>
        <ul className="rows">{s.mocks.map((r, i) => <li key={r.at}><a href={`#mock/result/${i}`}><span>{new Date(r.at).toLocaleDateString()}</span><span className={r.pass ? 'good' : 'bad'}>{r.hisshu[1] > 0 && `必修 ${r.hisshu[0]}/${r.hisshu[1]} `}{r.rest[1] > 0 && `${r.rest[0]}/${r.rest[1]} `}{r.pass ? '✓' : '✗'}</span></a></li>)}</ul>
      </>}
    </section>
  )
}
