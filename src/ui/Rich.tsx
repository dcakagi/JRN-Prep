import { useMemo, type ReactNode } from 'react'
import { parse } from '../core/rich.ts'
import { imgUrl } from '../data/load.ts'
import type { Img, Span } from '../data/types.ts'
import { useApp } from './ctx.ts'

/** A text of the exam (core/rich.ts) as it is shown: furigana as the learner has set it, the English the paper
 * prints after its term, figures in their places, and every word that has an entry made to be tapped.
 * spans: the words found in the text. tap: false where a tap means something else (an option not yet answered).
 * mark: a stretch to set off, [from, to). ruby: 'all' or 'none' to overrule what is set. */
export function Rich({ text, spans, figs, tap = true, mark, ruby }: { text: string; spans?: Span[]; figs?: Img[]; tap?: boolean; mark?: [number, number]; ruby?: 'all' | 'none' }) {
  const { s, openWord } = useApp()
  const p = useMemo(() => parse(text), [text])
  const mode = ruby ?? s.settings.furi
  const known = s.settings.known
  const nodes = useMemo(() => {
    const spanOf = (i: number) => spans?.find(w => i >= w[0] && i < w[0] + w[1])
    // Readings of neighbouring kanji of one word are shown as one, over the whole of it (点滴静脈内注射 てんてき…),
    // as Japanese books set them: one reading per kanji spreads the kanji apart wherever a reading is longer than
    // two kana. A group ends where a word, an English term or a mark begins or ends, and after six kanji.
    const hard = new Set<number>()
    for (const w of spans ?? []) { hard.add(w[0]); hard.add(w[0] + w[1]) }
    for (const g of p.gloss) { hard.add(g.at); hard.add(g.at + g.len) }
    for (const f of p.figs) hard.add(f.at)
    if (mark) { hard.add(mark[0]); hard.add(mark[1]) }
    const groups: { at: number; len: number; rt: string }[] = []
    for (const r of [...p.ruby].sort((a, b) => a.at - b.at)) {
      const last = groups[groups.length - 1]
      if (last && last.at + last.len === r.at && !hard.has(r.at) && last.len + r.len <= 6 && spanOf(last.at) === spanOf(r.at)) { last.len += r.len; last.rt += r.rt }
      else groups.push({ ...r })
    }
    // where the text is cut: at the ends of words, of readings, of what is marked, at figures and line breaks
    const cuts = new Set<number>([0, p.text.length, ...hard])
    for (const r of groups) { cuts.add(r.at); cuts.add(r.at + r.len) }
    for (let i = p.text.indexOf('\n'); i >= 0; i = p.text.indexOf('\n', i + 1)) { cuts.add(i); cuts.add(i + 1) }
    // never inside what one reading stands over
    for (const r of groups) for (let i = r.at + 1; i < r.at + r.len; i++) cuts.delete(i)
    const at = [...cuts].filter(c => c >= 0 && c <= p.text.length).sort((a, b) => a - b)
    const rubyAt = new Map(groups.map(r => [r.at, r]))
    const out: ReactNode[] = []
    let word: { span: Span; kids: ReactNode[] } | undefined
    const flush = () => {
      if (!word) return
      const { span, kids } = word
      out.push(tap
        ? <span key={`w${span[0]}`} className="w" role="button" tabIndex={0} onClick={e => { e.stopPropagation(); openWord(span[2]) }} onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); openWord(span[2]) } }}>{kids}</span>
        : <span key={`w${span[0]}`}>{kids}</span>)
      word = undefined
    }
    for (let k = 0; k + 1 < at.length; k++) {
      const a = at[k], b = at[k + 1]
      for (const f of p.figs) if (f.at === a && figs?.[f.n]) { flush(); out.push(<Figure key={`f${f.n}`} img={figs[f.n]} />) }
      const piece = p.text.slice(a, b)
      if (piece === '\n') { flush(); out.push(<br key={`n${a}`} />) }
      else {
        const span = spanOf(a)
        const r = rubyAt.get(a)
        const easy = span !== undefined && known > 0 && +s.index.vocab.l[span[2]] >= known
        const show = r && (mode === 'all' || (mode === 'level' && !easy))
        // a reading wider than what it stands over is set smaller, as the printed exam sets it, not spread out
        const fit = r ? Math.max(0.36, Math.min(0.5, [...piece].length / [...r.rt].length)) : 0.5
        let node: ReactNode = show ? <ruby key={a}>{piece}<rt style={fit < 0.5 ? { fontSize: `${fit.toFixed(2)}em` } : undefined}>{r.rt}</rt></ruby> : piece
        if (mark && a >= mark[0] && b <= mark[1]) node = <mark key={`m${a}`}>{node}</mark>
        if (span) {
          if (word && word.span !== span) flush()
          word ??= { span, kids: [] }
          word.kids.push(node)
        } else { flush(); out.push(typeof node === 'string' ? node : <span key={`p${a}`}>{node}</span>) }
      }
      for (const g of p.gloss) if (g.at + g.len === b) { flush(); out.push(<span key={`g${b}`} className="gloss" lang="en">{g.en}</span>) }
    }
    flush()
    for (const f of p.figs) if (f.at >= p.text.length && figs?.[f.n]) out.push(<Figure key={`f${f.n}`} img={figs[f.n]} />)
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, spans, figs, tap, mode, known, mark?.[0], mark?.[1]])
  return <span lang="ja" className="furi">{nodes}</span>
}

/** A figure of the paper: black on white, as printed, whatever the theme. */
export function Figure({ img, alt = 'Figure from the exam paper' }: { img: Img; alt?: string }) {
  return <img className="fig" src={imgUrl(img.f)} width={img.w} height={img.h} alt={alt} loading="lazy" />
}
