import { useMemo, useState } from 'react'
import { toHiragana } from '../core/ja.ts'
import { plain } from '../core/rich.ts'
import { loadPaper } from '../data/load.ts'
import { SECTION_NAME, SUBJECTS, type Section } from '../data/types.ts'
import { useApp, useLoaded, useSession } from './ctx.ts'
import { levelName, shortName } from './text.ts'

export function Browse({ rest }: { rest: string }) {
  const words = rest.startsWith('words')
  return (
    <section className="panel">
      <div className="tabs" role="tablist">
        <a role="tab" aria-selected={!words} href="#browse">Questions</a>
        <a role="tab" aria-selected={words} href="#browse/words">Words</a>
      </div>
      {words ? <Words /> : <Questions />}
    </section>
  )
}

const MARK = { new: '·', right: '✓', wrong: '✗', unmarked: '–' } as const

function Questions() {
  const { s } = useApp()
  useSession(s)
  const q = s.index.q
  const [sec, setSec] = useState<'all' | Section>('all')
  const [sub, setSub] = useState('all')
  const [which, setWhich] = useState<'all' | 'new' | 'wrong' | 'starred' | 'noted'>('all')
  const [find, setFind] = useState('')
  // the texts, to show a line of each and to search in: read once the list is open
  const exams = [...new Set(q.id.map(id => id.slice(0, 4)))]
  const papers = useLoaded(() => Promise.all(exams.map(e => loadPaper(`${e}001`))), exams.join())
  const texts = useMemo(() => {
    const m = new Map<string, { ja: string; en: string }>()
    if (Array.isArray(papers)) for (const p of papers) for (const x of p.questions) m.set(x.id, { ja: plain(x.stem).replace(/\n/g, ' '), en: x.c?.en.stem ?? '' })
    return m
  }, [papers])
  const subjects = useMemo(() => Object.keys(SUBJECTS).filter(k => q.sub.includes(k)), [q])
  const needle = find.trim().toLowerCase()
  const rows = q.id.filter((id, i) => {
    if (sec !== 'all' && q.sec[i] !== sec) return false
    if (sub !== 'all' && q.sub[i] !== sub) return false
    const st = s.standingOf(id)
    if (which === 'new' && st !== 'new') return false
    if (which === 'wrong' && st !== 'wrong') return false
    if (which === 'starred' && !s.stars[id]) return false
    if (which === 'noted' && !s.notes[id]) return false
    if (needle) { const t = texts.get(id); if (!(shortName(id).includes(needle) || id.toLowerCase().includes(needle) || t?.ja.includes(find.trim()) || t?.en.toLowerCase().includes(needle))) return false }
    return true
  })
  return <>
    <div className="filters">
      <input type="search" placeholder="Search the questions (Japanese or English)" value={find} onChange={e => setFind(e.target.value)} aria-label="Search the questions" />
      <select value={sec} onChange={e => setSec(e.target.value as typeof sec)} aria-label="Section">
        <option value="all">All sections</option>
        {(['h', 'i', 'j'] as Section[]).map(k => <option key={k} value={k}>{SECTION_NAME[k][0]}</option>)}
      </select>
      {subjects.length > 0 && <select value={sub} onChange={e => setSub(e.target.value)} aria-label="Subject">
        <option value="all">All subjects</option>
        {subjects.map(k => <option key={k} value={k}>{SUBJECTS[k as keyof typeof SUBJECTS][0]}</option>)}
      </select>}
      <select value={which} onChange={e => setWhich(e.target.value as typeof which)} aria-label="Which questions">
        <option value="all">All</option><option value="new">Not yet answered</option><option value="wrong">Missed last time</option><option value="starred">Starred</option><option value="noted">With a note</option>
      </select>
    </div>
    <p className="small muted">{rows.length} of {q.id.length} questions. ✓ right last time, ✗ wrong, · not yet answered.</p>
    <ul className="rows qlist">
      {rows.map(id => {
        const st = s.standingOf(id)
        return <li key={id}><a href={`#q/${id}`}>
          <span className={`mark ${st}`} aria-label={st}>{MARK[st]}</span>
          <span className="name" lang="ja">{shortName(id)}</span>
          <span className="line" lang="ja">{texts.get(id)?.ja ?? ''}</span>
          {s.stars[id] && <span aria-label="starred">★</span>}
        </a></li>
      })}
    </ul>
  </>
}

function Words() {
  const { s, openWord } = useApp()
  useSession(s)
  const v = s.index.vocab
  const [find, setFind] = useState('')
  const [group, setGroup] = useState<'all' | 'wording' | 'terms' | 'starred' | 'learning' | 'known' | 'new'>('all')
  const [more, setMore] = useState(100)
  const needle = find.trim().toLowerCase(), kana = toHiragana(needle)
  const rows = useMemo(() => {
    const out: number[] = []
    for (let row = 0; row < v.id.length; row++) {
      if (group === 'wording' && v.t[row] !== '1') continue
      if (group === 'terms' && v.k[row] !== 'e') continue
      if (group === 'starred' && !s.stars[`w:${v.id[row]}`]) continue
      if ((group === 'learning' || group === 'known' || group === 'new') && s.wordStanding(row) !== group) continue
      if (needle && !(v.f[row].includes(find.trim()) || toHiragana(v.r[row] || v.f[row]).includes(kana) || v.g[row].toLowerCase().includes(needle))) continue
      out.push(row)
    }
    return out
  }, [v, group, needle, s.version]) // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <div className="filters">
      <input type="search" placeholder="Search: kanji, kana or English" value={find} onChange={e => { setFind(e.target.value); setMore(100) }} aria-label="Search the words" />
      <select value={group} onChange={e => { setGroup(e.target.value as typeof group); setMore(100) }} aria-label="Which words">
        <option value="all">All words</option><option value="wording">The questions' own wording</option><option value="terms">Terms the exam gives in English</option>
        <option value="starred">Starred</option><option value="new">Not yet met</option><option value="learning">Learning</option><option value="known">Known</option>
      </select>
    </div>
    <p className="small muted">{rows.length} of {v.id.length} words of the exam, the commonest first. Every meaning is from the exam's own English or from JMdict.</p>
    <ul className="rows wlist">
      {rows.slice(0, more).map(row => {
        const level = +v.l[row]
        return <li key={row}><button onClick={() => openWord(row)}>
          <span className="f" lang="ja">{v.f[row]}</span>
          <span className="r" lang="ja">{v.r[row]}</span>
          <span className="g">{v.g[row]}</span>
          {v.k[row] === 'e' && <span className="badge exam" title="English printed in the exam">exam</span>}
          {level > 0 && <span className={`badge n${level}`}>{levelName(level)}</span>}
          <span className="muted small n">×{v.n[row]}</span>
        </button></li>
      })}
    </ul>
    {rows.length > more && <div className="buttons"><button onClick={() => setMore(m => m + 200)}>More ({rows.length - more} left)</button></div>}
  </>
}
