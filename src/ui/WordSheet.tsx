import { useEffect } from 'react'
import { standing } from '../core/cards.ts'
import { recall } from '../core/srs.ts'
import { loadWord } from '../data/load.ts'
import { useApp, useLoaded, useSession } from './ctx.ts'
import { Rich } from './Rich.tsx'
import { POS_WORDS, levelName, questionName } from './text.ts'

/** Where a word's short meaning is from, in a few words. */
export const SOURCE = { e: 'English printed in the exam', j: 'JMdict', o: 'Cited source' } as const

/** A word in full: how it is read, what it means and who says so, sentences of the exam that have it, and where
 * it stands with the learner. Shown over the page; closed by a tap outside it, or Escape. */
export function WordSheet({ row, onClose }: { row: number; onClose: () => void }) {
  const { s } = useApp()
  useSession(s)
  const v = s.index.vocab
  const id = v.id[row]
  const detail = useLoaded(() => loadWord(row), `w${row}`)
  const card = s.cards.get(id)
  const starred = !!s.stars[`w:${id}`]
  const hidden = s.hid.has(id)
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [onClose])
  const level = +v.l[row]
  const d = detail instanceof Error ? undefined : detail
  return (
    <div className="scrim" onClick={onClose}>
      <aside className="sheet" role="dialog" aria-label={`The word ${v.f[row]}`} onClick={e => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <div className="form" lang="ja">{v.f[row]}</div>
            {v.r[row] && <div className="reading" lang="ja">{v.r[row]}</div>}
          </div>
          <button className="close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="meaning">{v.g[row]}</p>
        <p className="small muted">
          <span className={`src src-${v.k[row]}`}>{SOURCE[v.k[row] as keyof typeof SOURCE]}</span>
          {level > 0 && <> · <span className={`badge n${level}`}>{levelName(level)}</span></>}
          {' '}· in the exam {v.n[row]} {v.n[row] === 1 ? 'time' : 'times'}
          {v.t[row] === '1' && <> · the questions' own wording</>}
        </p>
        <div className="buttons">
          <button onClick={() => s.star(`w:${id}`, !starred)} aria-pressed={starred}>{starred ? '★ Starred' : '☆ Star'}</button>
          <button onClick={() => s.hide(id, !hidden)} aria-pressed={hidden}>{hidden ? 'Ask me this again' : 'I know this: never ask'}</button>
        </div>
        <p className="small muted">
          {card ? `Card: ${standing(card)}, asked ${card.n} ${card.n === 1 ? 'time' : 'times'}, held at about ${Math.round(recall(card.m, Date.now()) * 100)}%.`
            : hidden ? 'Marked as known: not asked.' : s.knownByLevel(row) ? `Taken as known (${levelName(level)}): not asked.` : 'Not yet met as a card.'}
        </p>
        {detail instanceof Error && <p className="verdict bad">The rest could not be read: {detail.message}</p>}
        {d && <>
          {d.en && v.k[row] === 'e' && d.s.length > 0 && <p className="small muted">The exam prints “{d.en}” under this term. JMdict's own entry follows.</p>}
          {d.s.length > 0 && <>
            <h2>All senses (JMdict)</h2>
            <ol className="senses">
              {d.s.map((x, i) => <li key={i} className={d.main?.includes(i) && d.s.length > 1 ? 'main' : undefined}>
                {x.g.join('; ')}
                <span className="tag"> {[posWords(x.p), x.n].filter(Boolean).join(' · ')}</span>
              </li>)}
            </ol>
          </>}
          {d.ex.length > 0 && <>
            <h2>In the exam</h2>
            <ul className="examples">
              {d.ex.map((x, i) => <li key={i}>
                <span className="ja"><Rich text={x.rich} mark={[x.from, x.to]} tap={false} ruby="all" /></span>
                {x.en && <span className="en">{x.en} <span className="src">(this site's translation)</span></span>}
                <a className="small" href={`#q/${x.q.replace(/s$/, '')}`} onClick={onClose}>{questionName(x.q)}</a>
              </li>)}
            </ul>
          </>}
          <p className="small muted">
            Meaning from: {d.src.url ? <a href={d.src.url} target="_blank" rel="noreferrer">{d.src.name}</a> : d.src.name}.
            {d.q.length > d.ex.length && <> In {d.q.length} questions.</>}
          </p>
        </>}
        {!detail && <p className="muted small">Reading…</p>}
      </aside>
    </div>
  )
}

function posWords(tags: string): string {
  const out = tags.split(',').filter(Boolean).map(t => POS_WORDS[t] ?? (t.startsWith('v5') ? 'godan verb' : t)).filter(Boolean)
  return [...new Set(out)].join(', ')
}
