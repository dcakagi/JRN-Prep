import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { REPO } from '../config.ts'
import { isRight } from '../core/score.ts'
import type { Question, Scenario, Span } from '../data/types.ts'
import { useApp, useSession } from './ctx.ts'
import { Figure, Rich } from './Rich.tsx'
import { questionName, sectionName, subjectName } from './text.ts'

const CIRCLED = '①②③④⑤⑥⑦⑧⑨'

/** How a line on an option begins (scripts/lib/content.ts): cut off, and shown as a sign. */
const verdictOf = (line: string) => {
  const m = /^(Correct|Incorrect|Not scored): /.exec(line)
  return m ? { kind: m[1] === 'Correct' ? 'right' : m[1] === 'Incorrect' ? 'wrong' : 'none', text: line.slice(m[0].length) } : { kind: 'none', text: line }
}

/** A question, to answer and then to learn from.
 * practice: an option is chosen, then checked; the answer, the English and the explanation follow.
 * mock: an option is chosen and can be changed; nothing is said until the exam is over (`given`, `onGiven`).
 * `after`: what follows an answered question (the way on). */
export function QuestionView({ q, scenario, mode, given, onGiven, onDone, after }: {
  q: Question; scenario?: Scenario; mode: 'practice' | 'mock'
  given?: number[]; onGiven?: (g: number[]) => void
  /** practice: the question was answered (`ok`: right, wrong, or not marked), or its answer only shown. */
  onDone?: (how: 'answered' | 'shown', ok?: boolean) => void
  after?: ReactNode
}) {
  const { s, openWord } = useApp()
  useSession(s)
  const slots = q.kind === 'calc' ? [...(q.calc ?? '')].filter(ch => CIRCLED.includes(ch)).length : 0
  const count = q.pictured ?? q.options.length
  const [sel, setSel] = useState<number[]>(mode === 'mock' ? given ?? [] : [])
  /** What was answered; 'shown' when the answer was asked for without answering. */
  const [done, setDone] = useState<number[] | 'shown'>()
  const [english, setEnglish] = useState(false)
  useEffect(() => { setSel(mode === 'mock' ? given ?? [] : []); setDone(undefined); setEnglish(false) }, [q.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const answered = done !== undefined
  const c = q.c
  const showEn = !!c && mode === 'practice' && (english || s.settings.en === 'always' || (answered && s.settings.en === 'after'))
  const right = useMemo(() => new Set(q.answers.flat()), [q])
  const rec = s.answers.get(q.id)
  const starred = !!s.stars[q.id]
  const ok = Array.isArray(done) ? isRight(q, done) : undefined

  const choose = (n: number) => {
    if (answered) return
    let next: number[]
    if (q.kind === 'two') next = sel.includes(n) ? sel.filter(x => x !== n) : sel.length < 2 ? [...sel, n] : [sel[1], n]
    else next = sel.length === 1 && sel[0] === n && mode === 'mock' ? [] : [n]
    setSel(next)
    if (mode === 'mock') onGiven?.(q.kind === 'two' ? [...next].sort((a, b) => a - b) : next)
  }
  const digit = (i: number, v: string) => {
    if (answered) return
    const next = Array.from({ length: slots }, (_, k) => sel[k] ?? -1)
    next[i] = /^\d$/.test(v) ? +v : -1
    setSel(next)
    if (mode === 'mock') onGiven?.(next.every(x => x >= 0) ? next : [])
  }
  const ready = q.kind === 'calc' ? sel.length === slots && sel.every(x => x >= 0) : q.kind === 'two' ? sel.length === 2 : sel.length === 1
  const check = () => {
    if (!ready || answered) return
    const g = q.kind === 'two' ? [...sel].sort((a, b) => a - b) : sel
    setDone(g)
    const result = isRight(q, g)
    void s.answer(q, g)
    onDone?.('answered', result)
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey) return
      if (document.querySelector('.scrim')) return
      if (q.kind !== 'calc' && /^[1-5]$/.test(e.key) && +e.key <= count) { e.preventDefault(); choose(+e.key) }
      else if (e.key === 'Enter' && mode === 'practice' && !answered && ready) { e.preventDefault(); check() }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  })

  // the words of the question that are not of a level taken as known, each once, in the order met
  const words = useMemo(() => {
    const seen = new Set<number>(), out: number[] = []
    const take = (spans: Span[] | undefined) => { for (const w of spans ?? []) if (!seen.has(w[2])) { seen.add(w[2]); if (!s.knownByLevel(w[2]) && !s.hid.has(s.index.vocab.id[w[2]])) out.push(w[2]) } }
    take(scenario?.w); for (const part of q.w) take(part)
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, scenario, s.settings.known, s.version])
  const [allWords, setAllWords] = useState(false)

  const optionClass = (n: number) => {
    if (!answered) return sel.includes(n) ? 'opt chosen' : 'opt'
    if (!q.answers.length) return Array.isArray(done) && done.includes(n) ? 'opt chosen' : 'opt'
    if (right.has(n)) return 'opt right'
    return Array.isArray(done) && done.includes(n) ? 'opt wrong' : 'opt other'
  }
  const sub = c ? subjectName(c.subject) : undefined

  return (
    <article className="question">
      <header className="q-head">
        <span className="q-name" lang="ja">{questionName(q.id)}</span>
        <span className={`badge sec-${q.section}`} lang="ja" title={sectionName(q.section)[1]}>{sectionName(q.section)[0].replace('問題', '')}</span>
        <button className="star" onClick={() => s.star(q.id, !starred)} aria-pressed={starred} aria-label={starred ? 'Remove the star' : 'Star this question'}>{starred ? '★' : '☆'}</button>
      </header>
      {sub && mode === 'practice' && <p className="small muted subject"><span lang="ja">{sub[0]}</span> · {sub[1]}</p>}
      {rec && mode === 'practice' && !answered && <p className="small muted last">Answered {rec.n} {rec.n === 1 ? 'time' : 'times'}; last time {rec.right === null ? 'not marked' : rec.right ? 'right' : 'wrong'}.</p>}

      {scenario && (
        <details className="scenario" open>
          <summary>Case for questions {scenario.from} to {scenario.to}</summary>
          <p className="passage"><Rich text={scenario.text} spans={scenario.w} figs={scenario.figs} /></p>
          {showEn && scenario.en && <p className="en">{scenario.en}</p>}
        </details>
      )}

      <p className="stem"><Rich text={q.stem} spans={q.w[0]} figs={q.figs} /></p>
      {q.booklet?.map(img => <Figure key={img.f} img={img} alt="Photograph from the exam's booklet" />)}
      {showEn && c && <p className="en">{c.en.stem}</p>}
      {q.kind === 'two' && !answered && <p className="small muted">Choose two.</p>}

      {q.kind === 'calc' ? (
        <div className="calc">
          <span className="asks">解答：</span>
          {(() => {
            let i = 0
            return [...(q.calc ?? '')].map((ch, k) => {
              if (!CIRCLED.includes(ch)) return <span key={k} lang="ja">{ch}</span>
              const at = i++
              const want = q.answers[0]?.[at]
              const cls = !answered || !q.answers.length ? '' : Array.isArray(done) && done[at] === want ? ' right' : ' wrong'
              return <input key={k} className={`digit${cls}`} inputMode="numeric" maxLength={1} aria-label={`Digit ${at + 1}`} readOnly={answered}
                value={answered && done === 'shown' ? String(want ?? '') : sel[at] !== undefined && sel[at] >= 0 ? String(sel[at]) : ''}
                onChange={e => { digit(at, e.target.value.slice(-1)); if (/^\d$/.test(e.target.value.slice(-1))) (e.target.nextElementSibling as HTMLElement | null)?.focus?.() }} />
            })
          })()}
          {answered && Array.isArray(done) && ok === false && <span className="muted"> The answer is {q.answers.map(a => a.join('')).join(' or ')}.</span>}
        </div>
      ) : (
        <ol className="opts">
          {Array.from({ length: count }, (_, i) => {
            const n = i + 1
            const note = answered && c?.each[i] ? verdictOf(c.each[i]) : undefined
            return (
              <li key={n}>
                <div className={optionClass(n)} role="button" tabIndex={answered ? -1 : 0} aria-pressed={sel.includes(n)} aria-disabled={answered}
                  onClick={() => choose(n)} onKeyDown={e => { if (e.key === ' ' || (e.key === 'Enter' && !sel.includes(n))) { e.preventDefault(); e.stopPropagation(); choose(n) } }}>
                  <span className="num">{n}</span>
                  <span className="body">
                    {q.pictured ? <span className="muted">Picture {n}</span> : <Rich text={q.options[i]} spans={q.w[i + 1]} tap={answered} />}
                    {showEn && c?.en.options[i] && c.en.options[i] !== q.options[i] && <span className="en">{c.en.options[i]}</span>}
                  </span>
                </div>
                {note && <p className={`each ${note.kind}`}><span className="sign" aria-hidden="true">{note.kind === 'right' ? '✓' : note.kind === 'wrong' ? '✗' : '–'}</span>{note.text}</p>}
              </li>
            )
          })}
        </ol>
      )}

      {mode === 'practice' && !answered && (
        <div className="buttons">
          <button className="go" disabled={!ready} onClick={check}>Check answer <kbd>Enter</kbd></button>
          {c && s.settings.en !== 'always' && <button onClick={() => setEnglish(x => !x)} aria-pressed={english}>{english ? 'Hide English' : 'Show English'}</button>}
          <button onClick={() => { setDone('shown'); onDone?.('shown') }}>Show the answer</button>
        </div>
      )}

      {answered && mode === 'practice' && (
        <section className="explained">
          {!q.answers.length ? <p className="verdict">This question was left out of the marking, so it has no official answer.</p>
            : done === 'shown' ? <p className="verdict">The official answer is {answerText(q)}.</p>
            : ok ? <p className="verdict good">Right. {q.answers.length > 1 && <span className="muted">The ministry accepted {answerText(q)}.</span>}</p>
            : <p className="verdict bad">Not this time. <span className="muted">The official answer is {answerText(q)}.</span></p>}
          {q.notice && <p className="small notice">The ministry's notice: <span lang="ja">{q.notice.handling}</span> <span lang="ja">（理由：{q.notice.reason}）</span> <a href={q.notice.url} target="_blank" rel="noreferrer">PDF</a></p>}
          {c ? <>
            <h2>Why</h2>
            <p className="why">{c.why}</p>
            {c.japan && <div className="japan"><h2>In Japan</h2><p>{c.japan}</p></div>}
            {c.refs && c.refs.length > 0 && <p className="small">Sources: {c.refs.map((r, i) => <span key={r.url}>{i > 0 && ', '}<a href={r.url} target="_blank" rel="noreferrer">{r.label}</a></span>)}</p>}
          </> : <p className="muted">No explanation has been written for this question yet.</p>}
          {words.length > 0 && <>
            <h2>Words in this question</h2>
            <ul className="chips">
              {(allWords ? words : words.slice(0, 12)).map(row => (
                <li key={row}><button onClick={() => openWord(row)}>
                  <span className="f" lang="ja">{s.index.vocab.f[row]}</span>
                  {s.index.vocab.r[row] && <span className="r" lang="ja">{s.index.vocab.r[row]}</span>}
                  <span className="g">{s.index.vocab.g[row]}</span>
                </button></li>
              ))}
            </ul>
            {!allWords && words.length > 12 && <button className="linkish" onClick={() => setAllWords(true)}>All {words.length} words</button>}
          </>}
          <p className="small muted unofficial">
            The question, its furigana, the English under terms and the answer are the ministry's. {c && <>The translation and the explanation are this site's, not official{c.check.reviewed ? '' : ', and this one has not been through its second check yet'}. </>}
            {REPO && <a href={`${REPO}/issues/new?title=${encodeURIComponent(`${q.id}: `)}&body=${encodeURIComponent(`Question ${q.id} (${questionName(q.id)})\n\nWhat is wrong:\n`)}`} target="_blank" rel="noreferrer">Report a problem</a>}
          </p>
          <Note id={q.id} />
        </section>
      )}
      {answered && after}
    </article>
  )
}

function answerText(q: Question): string {
  return q.answers.map(a => q.kind === 'calc' ? a.join('') : a.join(' and ')).join(' or ')
}

/** The learner's own note on a question. */
function Note({ id }: { id: string }) {
  const { s } = useApp()
  const [open, setOpen] = useState(!!s.notes[id])
  const [text, setText] = useState(s.notes[id] ?? '')
  useEffect(() => { setText(s.notes[id] ?? ''); setOpen(!!s.notes[id]) }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return <button className="linkish" onClick={() => setOpen(true)}>Add a note</button>
  return <textarea className="note" rows={2} placeholder="Your note on this question" value={text} onChange={e => setText(e.target.value)} onBlur={() => void s.note(id, text)} />
}
