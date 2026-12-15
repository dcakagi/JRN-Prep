import { useEffect, useMemo, useState } from 'react'
import { shuffled } from '../core/rng.ts'
import { loadQuestion } from '../data/load.ts'
import { SECTION_NAME, SUBJECTS, type Section } from '../data/types.ts'
import type { Run } from '../store/session.ts'
import { useApp, useLoaded, useSession } from './ctx.ts'
import { QuestionView } from './QuestionView.tsx'
import { percent, questionName, shortName } from './text.ts'

type Filter = { sec: 'all' | Section; sub: string; status: 'all' | 'new' | 'wrong' | 'starred'; shuffle: boolean }

/** The questions of a case go together: 91 to 93, 94 to 96, and so on. */
const groupOf = (id: string) => { const no = +id.slice(4, 7); return no >= 91 ? `${id.slice(0, 4)}c${Math.floor((no - 91) / 3)}` : id }

export function Practice() {
  const { s } = useApp()
  useSession(s)
  const run = s.run
  if (run && run.at < run.ids.length) return <Running run={run} />
  if (run) return <Summary run={run} />
  return <Setup />
}

function Setup() {
  const { s } = useApp()
  const [f, setF] = useState<Filter>({ sec: 'all', sub: 'all', status: 'all', shuffle: false })
  const q = s.index.q
  const ids = useMemo(() => q.id.filter((id, i) => {
    if (f.sec !== 'all' && q.sec[i] !== f.sec) return false
    if (f.sub !== 'all' && q.sub[i] !== f.sub) return false
    const st = s.standingOf(id)
    if (f.status === 'new' && st !== 'new') return false
    if (f.status === 'wrong' && st !== 'wrong') return false
    if (f.status === 'starred' && !s.stars[id]) return false
    return true
  }), [f, q, s, s.version]) // eslint-disable-line react-hooks/exhaustive-deps
  const subjects = useMemo(() => Object.keys(SUBJECTS).filter(k => q.sub.includes(k)), [q])
  const start = () => {
    let order = ids
    if (f.shuffle) {
      const groups = new Map<string, string[]>()
      for (const id of ids) groups.set(groupOf(id), [...(groups.get(groupOf(id)) ?? []), id])
      order = shuffled([...groups.values()], Date.now() % 2 ** 31).flat()
    }
    const label = [f.sec === 'all' ? 'All sections' : SECTION_NAME[f.sec][1], f.sub !== 'all' && SUBJECTS[f.sub as keyof typeof SUBJECTS][1], f.status !== 'all' && { new: 'not yet answered', wrong: 'missed last time', starred: 'starred' }[f.status]].filter(Boolean).join(', ')
    void s.setRun({ ids: order, at: 0, label, res: {} })
  }
  const exam = s.index.exams[0]
  return (
    <section className="panel">
      <h1>Practice</h1>
      <p className="muted">Real questions of the {exam.name}, one at a time. After each: the official answer, the question in English, and why.</p>
      <div className="form">
        <label>Section
          <select value={f.sec} onChange={e => setF({ ...f, sec: e.target.value as Filter['sec'] })}>
            <option value="all">All sections</option>
            {(['h', 'i', 'j'] as Section[]).map(k => <option key={k} value={k}>{SECTION_NAME[k][0]} · {SECTION_NAME[k][1]}</option>)}
          </select>
        </label>
        {subjects.length > 0 && <label>Subject
          <select value={f.sub} onChange={e => setF({ ...f, sub: e.target.value })}>
            <option value="all">All subjects</option>
            {subjects.map(k => <option key={k} value={k}>{SUBJECTS[k as keyof typeof SUBJECTS][0]} · {SUBJECTS[k as keyof typeof SUBJECTS][1]}</option>)}
          </select>
        </label>}
        <label>Which
          <select value={f.status} onChange={e => setF({ ...f, status: e.target.value as Filter['status'] })}>
            <option value="all">All of them</option>
            <option value="new">Not yet answered</option>
            <option value="wrong">Missed last time</option>
            <option value="starred">Starred</option>
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={f.shuffle} onChange={e => setF({ ...f, shuffle: e.target.checked })} /> Shuffle (a case's questions stay together)</label>
      </div>
      <div className="buttons">
        <button className="go" disabled={!ids.length} onClick={start}>{ids.length ? `Start: ${ids.length} ${ids.length === 1 ? 'question' : 'questions'}` : 'No question fits'}</button>
      </div>
    </section>
  )
}

function Running({ run }: { run: Run }) {
  const { s } = useApp()
  const id = run.ids[run.at]
  const loaded = useLoaded(() => loadQuestion(id), id)
  const [done, setDone] = useState(false)
  useEffect(() => { setDone(false); scrollTo({ top: 0 }) }, [id])
  const next = () => void s.setRun({ ...run, at: run.at + 1 })
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Enter' && done && !document.querySelector('.scrim') && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); next() } }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  })
  const last = run.at + 1 === run.ids.length
  return (
    <section className="panel">
      <div className="progress">
        <span>Question {run.at + 1} of {run.ids.length}</span>
        <span className="muted small">{run.label}</span>
        <button className="linkish" onClick={() => { if (confirm('End this run? Your answers so far are kept.')) void s.setRun({ ...run, at: run.ids.length }) }}>End</button>
      </div>
      <div className="meter" aria-hidden="true"><i style={{ width: `${100 * run.at / run.ids.length}%` }} /></div>
      {loaded instanceof Error ? <p className="verdict bad">The question could not be read: {loaded.message}</p>
        : !loaded ? <p className="muted">Reading…</p>
        : <QuestionView key={id} q={loaded.q} scenario={loaded.scenario} mode="practice"
            onDone={(how, ok) => { setDone(true); void s.setRun({ ...run, res: { ...run.res, [id]: how === 'answered' ? ok ?? null : null } }) }}
            after={<div className="after"><button className="go" onClick={next}>{last ? 'Finish' : 'Next question'} <kbd>Enter</kbd></button></div>} />}
    </section>
  )
}

function Summary({ run }: { run: Run }) {
  const { s } = useApp()
  const answered = Object.entries(run.res).filter(([, ok]) => ok !== null)
  const right = answered.filter(([, ok]) => ok).length
  const missed = answered.filter(([, ok]) => ok === false).map(([id]) => id)
  return (
    <section className="panel">
      <h1>Run finished</h1>
      <p className="big">{right} of {answered.length} right <span className="muted">({percent(right, answered.length)})</span></p>
      <p className="muted small">{run.label}. {run.ids.length - Object.keys(run.res).length > 0 && `${run.ids.length - Object.keys(run.res).length} not reached.`}</p>
      {missed.length > 0 && <>
        <h2>Missed</h2>
        <ul className="rows">{missed.map(id => <li key={id}><a href={`#q/${id}`}><span lang="ja">{questionName(id)}</span><span className="muted small">{shortName(id)}</span></a></li>)}</ul>
      </>}
      <div className="buttons">
        <button className="go" onClick={() => void s.setRun(undefined)}>New run</button>
        {missed.length > 0 && <button onClick={() => void s.setRun({ ids: missed, at: 0, label: 'Missed in the last run', res: {} })}>Again, the {missed.length} missed</button>}
      </div>
    </section>
  )
}

/** One question by itself: #q/115A001. */
export function One({ id }: { id: string }) {
  const { s } = useApp()
  const known = s.qAt.has(id)
  const loaded = useLoaded(() => known ? loadQuestion(id) : Promise.reject(new Error('There is no such question.')), id)
  useEffect(() => { scrollTo({ top: 0 }) }, [id])
  const at = s.qAt.get(id) ?? -1
  const before = s.index.q.id[at - 1], after = s.index.q.id[at + 1]
  return (
    <section className="panel">
      <div className="progress">
        <a href="#browse">← All questions</a>
        <span className="pager">
          {before && <a href={`#q/${before}`} aria-label="The question before">‹ {shortName(before)}</a>}
          {after && <a href={`#q/${after}`} aria-label="The next question">{shortName(after)} ›</a>}
        </span>
      </div>
      {loaded instanceof Error ? <p className="verdict bad">{loaded.message}</p>
        : !loaded ? <p className="muted">Reading…</p>
        : <QuestionView key={id} q={loaded.q} scenario={loaded.scenario} mode="practice" />}
    </section>
  )
}
