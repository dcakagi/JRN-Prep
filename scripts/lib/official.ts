// The official exam file (data/official/NNN.json): the questions of both papers as the ministry published them,
// with the furigana of the ルビ付き edition, the English the papers print, the figures, and the answer key.
// Nothing here is written by this project; the two editions are read separately and must agree.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { build, type Gloss as RichGloss } from '../../src/core/rich.ts'
import { toHiragana } from '../../src/core/ja.ts'
import type { Img, Notice, Official, OfficialQuestion, OfficialScenario, OfficialTerm, Section } from '../../src/data/types.ts'
import { parseKey, parseNotice } from './answers.ts'
import { cut } from './images.ts'
import { parsePaper, type Block, type RawPaper } from './paper.ts'
import { readPdf } from './pdf.ts'

export type ExamManifest = {
  name: string; date: string; page: string; results: string
  files: Record<string, string>
  /** The pages of each paper's booklet (別冊) that hold the photographs of a numbered item. */
  booklet?: Record<string, Record<string, number[]>>
  pass: Official['pass']
}

export const fileOf = (url: string) => decodeURIComponent(url.slice(url.lastIndexOf('/') + 1))

/** A term the English stands under begins at `at`; where it ends is not printed. It runs on through kanji,
 * katakana, Latin letters and what is in 〈 〉, and stops at the first hiragana or punctuation: 脳梗塞|による.
 * A term that has hiragana of its own (麻しん, うつ病) is named in data/overrides/terms.json. */
export function termLength(text: string, at: number): number {
  let i = at
  const rest = () => text.slice(i)
  for (;;) {
    const m = /^(?:[\p{Script=Han}\p{Script=Katakana}ー々・A-Za-zÀ-ɏ0-9０-９-]+|〈[^〉]*〉)/u.exec(rest())
    if (m) { i += m[0].length; continue }
    // a person: マズロー, A. H.
    const who = /^, ?(?:[A-Z]\. ?)+/.exec(rest())
    if (who && i > at) { i += who[0].trimEnd().length; continue }
    break
  }
  return i - at
}

/** How a stretch of text is read: the furigana over its kanji and its kana as they are. Latin letters add
 * nothing; what follows them in 〈 〉 is their reading where it is katakana (Down〈ダウン〉), and is left out
 * where it is an abbreviation or another name (〈DVT〉, 〈境界性パーソナリティ障害〉). */
function reading(b: Block, at: number, len: number): string {
  let out = '', i = at
  while (i < at + len) {
    const r = b.ruby.find(x => x.at === i)
    if (r) { out += r.rt; i += r.len; continue }
    const ch = b.text[i]
    if (ch === '〈') {
      const end = b.text.indexOf('〉', i)
      const inside = b.text.slice(i + 1, end)
      if (/^[\p{Script=Katakana}ー]+$/u.test(inside)) out += inside
      i = end + 1
      continue
    }
    if (/[ぁ-ゖァ-ヺー]/.test(ch)) out += ch
    i++
  }
  return toHiragana(out)
}

export type Overrides = {
  /** For a term: "115B061.1|measles" → 麻しん. The term as printed, from where the English begins. */
  terms?: Record<string, string>
  /** For a question whose options are pictures: how many there are, where it is not four. */
  pictured?: Record<string, number>
}

export async function buildOfficial(exam: number, m: ExamManifest, rawDir: string, over: Overrides = {}): Promise<{ official: Official; images: Map<string, Buffer>; notes: string[] }> {
  const local = (key: string) => {
    const f = path.join(rawDir, fileOf(m.files[key] ?? ''))
    if (!m.files[key] || !existsSync(f)) throw new Error(`exam ${exam}: the file "${key}" is not there (${f})`)
    return f
  }
  const notes: string[] = []
  const images = new Map<string, Buffer>()
  const questions: OfficialQuestion[] = []
  const scenarios: OfficialScenario[] = []
  const terms = new Map<string, OfficialTerm>()
  const key = parseKey(await readPdf(local('key')))
  const notices = new Map<string, Notice>()
  for (const k of Object.keys(m.files).filter(k => k.startsWith('notice'))) {
    const n = parseNotice(await readPdf(local(k)))
    const kind = /除外/.test(n.handling) ? 'excluded' : /複数/.test(n.handling) ? 'several' : undefined
    if (!kind) throw new Error(`exam ${exam}: a notice with a handling not known: ${n.handling}`)
    notices.set(`${n.paper}${n.no}`, { kind, handling: n.handling, reason: n.reason, url: m.files[k] })
  }
  const usedTerms = new Set<string>()

  for (const paper of ['A', 'B'] as const) {
    const std = parsePaper(await readPdf(local(paper)))
    const rubyFile = local(`${paper}-ruby`)
    const rub = parsePaper(await readPdf(rubyFile), { ruby: true })
    for (const n of [...std.notes, ...rub.notes]) notes.push(`${exam}${paper}: ${n}`)
    agree(std, rub, `${exam}${paper}`)
    if (rub.questions.length !== 120) throw new Error(`${exam}${paper}: ${rub.questions.length} questions, not 120`)

    const pad = (n: number) => String(n).padStart(3, '0')
    const pictures = async (b: Block, name: string): Promise<Img[]> => {
      const out: Img[] = []
      for (const [i, f] of b.figs.entries()) {
        const pic = await cut(rubyFile, f.page, f.top, f.bottom)
        const file = `${name}-${i + 1}.webp`
        images.set(file, pic.webp)
        out.push({ f: file, w: pic.width, h: pic.height })
      }
      return out
    }
    const text = (b: Block, where: string): string => {
      const gloss: RichGloss[] = b.gloss.map(g => {
        const k = `${where}|${g.en}`
        const named = over.terms?.[k]
        if (named !== undefined) {
          usedTerms.add(k)
          if (!b.text.startsWith(named, g.at)) throw new Error(`${k}: the term named, ${named}, is not what the paper has there: ${b.text.slice(g.at, g.at + 12)}`)
        }
        const len = named?.length ?? termLength(b.text, g.at)
        if (!len) throw new Error(`${where}: no term for the English ${g.en}: ${b.text.slice(g.at, g.at + 12)}`)
        const term = b.text.slice(g.at, g.at + len)
        const t = terms.get(`${term}|${g.en}`) ?? { term, read: reading(b, g.at, len), en: g.en, in: [] }
        const id = where.replace(/\..*$/, '')
        if (!t.in.includes(id)) t.in.push(id)
        terms.set(`${term}|${g.en}`, t)
        return { at: g.at, len, en: g.en }
      })
      return build({ text: b.text, ruby: b.ruby, gloss, figs: b.figs.map((f, n) => ({ at: f.at, n })) })
    }

    const scIds: string[] = []
    for (const s of rub.scenarios) {
      const id = `${exam}${paper}${pad(s.from)}s`
      scIds.push(id)
      const figs = await pictures(s.text, id.toLowerCase())
      scenarios.push({ id, paper, from: s.from, to: s.to, text: text(s.text, id), ...(figs.length && { figs }) })
    }
    for (const q of rub.questions) {
      const id = `${exam}${paper}${pad(q.no)}`
      const section: Section = q.no <= 25 ? 'h' : q.no <= 90 ? 'i' : 'j'
      if ((section === 'j') !== (q.scenario !== undefined)) throw new Error(`${id}: a case-based question has a case, and no other has`)
      const figs = await pictures(q.stem, id.toLowerCase())
      for (const [i, o] of q.options.entries()) if (o.figs.length) throw new Error(`${id}: a figure inside option ${i + 1}`)
      const pictured = q.pictured ? over.pictured?.[id] ?? 4 : undefined
      const nOptions = pictured ?? q.options.length
      if (q.kind !== 'calc' && nOptions !== 4 && nOptions !== 5) throw new Error(`${id}: ${nOptions} options`)

      // the booklet: （別冊No. 1）
      const booklet: Img[] = []
      for (const ref of q.stem.text.matchAll(/別冊No\. ?(\d+)/g)) {
        const pagesOf = m.booklet?.[paper]?.[ref[1]]
        if (!pagesOf) throw new Error(`${id}: the booklet's item ${ref[1]} is not in the list of the exam's files`)
        for (const [i, pageNo] of pagesOf.entries()) {
          const pic = await cut(local(`${paper}-booklet`), pageNo, 30, 765, { maxWidth: 760, quality: 70 })
          const file = `${id.toLowerCase()}-b${i + 1}.webp`
          images.set(file, pic.webp)
          booklet.push({ f: file, w: pic.width, h: pic.height })
        }
      }

      const printed = key.get(`${paper}${pad(q.no)}`)
      if (!printed) throw new Error(`${id}: not in the answer key`)
      const notice = notices.get(`${paper}${q.no}`)
      const answers = printed.map(s => [...s].map(Number))
      if (!printed.length && notice?.kind !== 'excluded') throw new Error(`${id}: the key has no answer and no notice says why`)
      if (printed.length > 1 && notice?.kind !== 'several') throw new Error(`${id}: the key has several answers and no notice says why`)
      if (notice && (notice.kind === 'excluded') !== !printed.length) throw new Error(`${id}: the notice and the key do not agree`)
      for (const a of answers) {
        if (q.kind === 'one' && !(a.length === 1 && a[0] >= 1 && a[0] <= nOptions)) throw new Error(`${id}: the answer ${a.join('')} is not one of its options`)
        if (q.kind === 'two' && !(a.length === 2 && a[0] < a[1] && a[0] >= 1 && a[1] <= nOptions)) throw new Error(`${id}: the answer ${a.join('')} is not two of its options`)
        if (q.kind === 'calc' && a.length !== (q.calc!.match(/[①-⑨]/g) ?? []).length) throw new Error(`${id}: the answer ${a.join('')} does not fill ${q.calc}`)
      }
      questions.push({
        id, paper, no: q.no, section, kind: q.kind,
        stem: text(q.stem, id), options: q.options.map((o, i) => text(o, `${id}.${i + 1}`)),
        ...(pictured && { pictured }), ...(q.calc !== undefined && { calc: q.calc }),
        ...(figs.length && { figs }), ...(booklet.length && { booklet }),
        ...(q.scenario !== undefined && { scenario: scIds[q.scenario] }),
        answers, ...(notice && { notice }),
      })
    }
  }
  for (const k of Object.keys(over.terms ?? {})) if (k.startsWith(String(exam)) && !usedTerms.has(k)) throw new Error(`data/overrides/terms.json names ${k}, which the papers do not have`)
  for (const [k, n] of notices) if (!questions.some(q => `${q.paper}${q.no}` === k && q.notice === n)) throw new Error(`a notice is about ${k}, which is no question`)
  if (key.size !== questions.length) throw new Error(`the key has ${key.size} answers for ${questions.length} questions`)
  return {
    official: { exam, name: m.name, date: m.date, page: m.page, results: m.results, pass: m.pass, files: m.files, scenarios, questions, terms: [...terms.values()] },
    images, notes,
  }
}

/** The two editions of a paper hold the same questions in the same words: read apart, they must come out the same. */
function agree(a: RawPaper, b: RawPaper, where: string) {
  const flat = (p: RawPaper) => [
    ...p.questions.flatMap(q => [[`Q${q.no}`, q.stem] as const, ...q.options.map((o, i) => [`Q${q.no}.${i + 1}`, o] as const)]),
    ...p.scenarios.map(s => [`scenario ${s.from}`, s.text] as const),
  ]
  const x = flat(a), y = flat(b)
  if (x.length !== y.length) throw new Error(`${where}: the two editions differ in how many questions and options they have`)
  for (const [i, [name, block]] of x.entries()) {
    const other = y[i][1]
    if (name !== y[i][0] || block.text !== other.text) throw new Error(`${where} ${name}: the two editions differ:\n  ${block.text}\n  ${other.text}`)
    if (JSON.stringify(block.gloss) !== JSON.stringify(other.gloss)) throw new Error(`${where} ${name}: the two editions differ in their English`)
    if (block.figs.length !== other.figs.length) throw new Error(`${where} ${name}: the two editions differ in their figures`)
  }
  for (const [i, q] of a.questions.entries()) if (q.kind !== b.questions[i].kind || q.calc !== b.questions[i].calc) throw new Error(`${where} Q${q.no}: the two editions differ in kind`)
}

export const readJson = <T>(file: string, or: T): T => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : or
