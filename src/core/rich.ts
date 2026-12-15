// The exam's text as one string: what is written, with what the paper prints around it.
//
//   [漢字|かん|じ]   furigana, a reading for each character; [大人|おとな] one reading for all of them
//   {…|english}     English the exam prints under a term (the term may hold furigana)
//   {#0}            the question's figure number 0 stands here
//   a line break    where the paper begins a new line
//
// The marks [ ] { } | never occur in the papers' own text; the build checks that.

/** Furigana over text[at, at + len). */
export type Ruby = { at: number; len: number; rt: string }
/** English under text[at, at + len). */
export type Gloss = { at: number; len: number; en: string }
/** Figure `n` stands before text[at]. */
export type FigAt = { at: number; n: number }
export type Parsed = { text: string; ruby: Ruby[]; gloss: Gloss[]; figs: FigAt[] }

export function parse(rich: string): Parsed {
  const out: Parsed = { text: '', ruby: [], gloss: [], figs: [] }
  const open: number[] = []
  let i = 0
  while (i < rich.length) {
    const ch = rich[i]
    if (ch === '[') {
      const end = rich.indexOf(']', i)
      const [base, ...read] = rich.slice(i + 1, end).split('|')
      const chars = [...base]
      if (read.length === chars.length && chars.length > 1) {
        let at = out.text.length
        for (const [j, c] of chars.entries()) { out.ruby.push({ at, len: c.length, rt: read[j] }); at += c.length }
      } else out.ruby.push({ at: out.text.length, len: base.length, rt: read.join('') })
      out.text += base
      i = end + 1
    } else if (ch === '{' && rich[i + 1] === '#') {
      const end = rich.indexOf('}', i)
      out.figs.push({ at: out.text.length, n: +rich.slice(i + 2, end) })
      i = end + 1
    } else if (ch === '{') { open.push(out.text.length); i++ }
    else if (ch === '|') {
      const end = rich.indexOf('}', i)
      const at = open.pop()!
      out.gloss.push({ at, len: out.text.length - at, en: rich.slice(i + 1, end) })
      i = end + 1
    } else { out.text += ch; i++ }
  }
  out.gloss.sort((a, b) => a.at - b.at)
  return out
}

/** The text alone. */
export const plain = (rich: string) => parse(rich).text

/** The other way: the marks put into the text. Neighbouring single characters with furigana share one bracket. */
export function build(p: Parsed): string {
  if (/[[\]{}|]/.test(p.text)) throw new Error(`the text has a character used as a mark: ${p.text}`)
  const starts = new Map<number, Gloss[]>(), ends = new Map<number, Gloss[]>()
  for (const g of p.gloss) {
    if (/[|}{[\]]/.test(g.en)) throw new Error(`the English has a character used as a mark: ${g.en}`)
    starts.set(g.at, [...(starts.get(g.at) ?? []), g]); ends.set(g.at + g.len, [...(ends.get(g.at + g.len) ?? []), g])
  }
  const figs = new Map<number, number[]>()
  for (const f of p.figs) figs.set(f.at, [...(figs.get(f.at) ?? []), f.n])
  const rubyAt = new Map(p.ruby.map(r => [r.at, r]))
  const edge = (i: number) => starts.has(i) || ends.has(i) || figs.has(i)
  let out = '', i = 0
  const marks = (at: number) => {
    for (const g of ends.get(at) ?? []) out += `|${g.en}}`
    for (const n of figs.get(at) ?? []) out += `{#${n}}`
    for (const _ of starts.get(at) ?? []) out += '{'
  }
  while (i < p.text.length) {
    marks(i)
    const r = rubyAt.get(i)
    if (!r) { out += p.text[i++]; continue }
    const one = (x: Ruby) => [...p.text.slice(x.at, x.at + x.len)].length === 1
    if (!one(r)) { out += `[${p.text.slice(r.at, r.at + r.len)}|${r.rt}]`; i += r.len; continue }
    // a run of single characters, each with its reading
    let base = '', read: string[] = [], j = i
    for (;;) {
      const x = rubyAt.get(j)
      if (!x || !one(x) || (j > i && edge(j))) break
      base += p.text.slice(x.at, x.at + x.len); read.push(x.rt); j += x.len
    }
    out += `[${base}|${read.join('|')}]`
    i = j
  }
  marks(p.text.length)
  return out
}

/** A stretch of a text, text[from, to), with the marks that lie wholly inside it; figures are left out. */
export function slice(p: Parsed, from: number, to: number): Parsed {
  return {
    text: p.text.slice(from, to),
    ruby: p.ruby.filter(r => r.at >= from && r.at + r.len <= to).map(r => ({ ...r, at: r.at - from })),
    gloss: p.gloss.filter(g => g.at >= from && g.at + g.len <= to).map(g => ({ ...g, at: g.at - from })),
    figs: [],
  }
}
