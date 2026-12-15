import { useEffect, useMemo, useState } from 'react'
import { DUE, standing } from '../core/cards.ts'
import { DAY } from '../core/srs.ts'
import { loadWord } from '../data/load.ts'
import type { Settings } from '../store/session.ts'
import { useApp, useLoaded, useSession } from './ctx.ts'
import { Rich } from './Rich.tsx'
import { levelName, questionName, wait } from './text.ts'
import { SOURCE } from './WordSheet.tsx'

/** Word cards: a word of the exam is shown; the learner says it to themselves, looks, and says whether they knew
 * it. What was not known comes back within minutes, what was known after days, then weeks. */
export function Cards() {
  const { s, openWord } = useApp()
  useSession(s)
  const v = s.index.vocab
  // the card on the table: kept while it is being answered, chosen anew after
  const [turn, setTurn] = useState(0)
  const ask = useMemo(() => s.nextCard(), [turn, s.settings.deck, s.settings.known]) // eslint-disable-line react-hooks/exhaustive-deps
  const [shown, setShown] = useState(false)
  useEffect(() => { setShown(false) }, [turn])
  const row = ask ? s.rowOf.get(ask.id) : undefined
  const detail = useLoaded(() => row === undefined ? Promise.resolve(undefined) : loadWord(row), `c${row}`)
  const d = detail instanceof Error ? undefined : detail
  const grade = (ok: boolean) => { if (ask) void s.grade(ask.id, ok).then(() => setTurn(t => t + 1)) }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.scrim') || !ask) return
      if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setShown(true) }
      else if (shown && e.key === '1') { e.preventDefault(); grade(false) }
      else if (shown && (e.key === '2' || e.key === 'Enter')) { e.preventDefault(); grade(true) }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  })

  const now = Date.now()
  const counts = useMemo(() => {
    let learning = 0, known = 0
    for (const c of s.cards.values()) if (standing(c) === 'known') known++; else learning++
    return { learning, known, due: s.dueNow(now), fresh: s.fresh().length }
  }, [s.version, turn]) // eslint-disable-line react-hooks/exhaustive-deps
  const soonest = useMemo(() => {
    let t = Infinity
    for (const c of s.cards.values()) t = Math.min(t, c.m.t + c.m.s * DAY * -Math.log(DUE))
    return t
  }, [s.version, turn]) // eslint-disable-line react-hooks/exhaustive-deps

  const head = (
    <div className="progress">
      <span>{counts.due} due · {counts.fresh} new · {counts.learning} learning · {counts.known} known</span>
      <label className="small">Take new words from{' '}
        <select value={s.settings.deck} onChange={e => void s.set({ deck: e.target.value as Settings['deck'] })}>
          <option value="all">all words, the questions' wording first</option>
          <option value="wording">the questions' own wording</option>
          <option value="terms">terms the exam gives in English</option>
        </select>
      </label>
    </div>
  )

  if (!ask || row === undefined) return (
    <section className="panel">
      <h1>Word cards</h1>
      {head}
      <p className="big">Nothing to ask just now.</p>
      <p className="muted">{s.cards.size ? `The next word is due ${wait(soonest - now)}.` : 'No word fits what is set: choose another group above, or lower the level taken as known in Settings.'}</p>
      <div className="buttons"><a className="button" href="#browse/words">Browse the words</a><a className="button" href="#practice">Practice questions</a></div>
    </section>
  )

  const ex = d?.ex[0]
  const level = +v.l[row]
  return (
    <section className="panel card">
      {head}
      <p className="small muted">{ask.fresh ? 'New word' : 'Again'}{v.t[row] === '1' && ' · the questions\' own wording'}</p>
      <div className="prompt" lang="ja">{v.f[row]}</div>
      {ex && !shown && <p className="context"><Rich text={ex.rich} mark={[ex.from, ex.to]} tap={false} ruby="none" /></p>}
      {!shown ? (
        <div className="buttons center">
          <button className="go" onClick={() => setShown(true)}>Show <kbd>Space</kbd></button>
        </div>
      ) : (
        <div className="answer">
          {v.r[row] && <p className="reading" lang="ja">{v.r[row]}</p>}
          <p className="meaning">{v.g[row]}</p>
          <p className="small muted"><span className={`src src-${v.k[row]}`}>{SOURCE[v.k[row] as keyof typeof SOURCE]}</span>{level > 0 && <> · <span className={`badge n${level}`}>{levelName(level)}</span></>} · in the exam {v.n[row]} {v.n[row] === 1 ? 'time' : 'times'}</p>
          {d && d.ex.length > 0 && (
            <ul className="examples">
              {d.ex.slice(0, 2).map((x, i) => <li key={i}>
                <span className="ja"><Rich text={x.rich} mark={[x.from, x.to]} tap={false} ruby="all" /></span>
                {x.en && <span className="en">{x.en}</span>}
                <a className="small" href={`#q/${x.q.replace(/s$/, '')}`}>{questionName(x.q)}</a>
              </li>)}
            </ul>
          )}
          <div className="after">
            <button onClick={() => grade(false)}>Did not know <kbd>1</kbd></button>
            <button className="go" onClick={() => grade(true)}>Knew it <kbd>2</kbd></button>
          </div>
          <div className="buttons">
            <button className="linkish" onClick={() => openWord(row)}>All of this word</button>
            <button className="linkish" onClick={() => { void s.hide(ask.id, true).then(() => setTurn(t => t + 1)) }}>I know this: never ask</button>
          </div>
        </div>
      )}
    </section>
  )
}
