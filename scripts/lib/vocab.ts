// The vocabulary: the words of the exam's own text, each with a meaning that is not this project's.
//
// A meaning is, in this order: the English the exam prints under the term; a sense of JMdict, as written there;
// or an entry of data/overrides/glossary.json, which names where it is from. A word with none of these gets no
// card, and is listed in the report.
//
// Words are found by splitting the text with kuromoji and looking up, at each place, the longest run of pieces
// that JMdict has as one word (誤 + 嚥 + 性 + 肺炎 is 誤嚥性肺炎). Where JMdict has several words written the same,
// the exam's own furigana says which is meant.
import { tokenize } from 'kuromojin'
import { hasKanji, isKanji, toHiragana } from '../../src/core/ja.ts'
import { build, parse, slice, type Parsed } from '../../src/core/rich.ts'
import type { Content, Example, Official, Span, VocabDetail, VocabIndex } from '../../src/data/types.ts'
import { appliesTo, odd, type JMdict, type JSense, type JWord } from './jmdict.ts'

/** Forms of kanji the papers print (the traditional ones of the 2010 jōyō list) and JMdict lists under the simpler. */
const VARIANT: Record<string, string> = {
  囊: '嚢', 剝: '剥', 頰: '頬', 搔: '掻', 瘦: '痩', 塡: '填', 顚: '顛', 禱: '祷', 瀆: '涜', 繫: '繋', 蠟: '蝋', 摑: '掴', 簞: '箪',
  噓: '嘘', 軀: '躯', 鷗: '鴎', 屛: '屏', 麴: '麹', 麵: '麺', 攪: '撹', 萊: '莱', 俠: '侠', 醬: '醤', 潑: '溌', 焰: '焔', 蟬: '蝉', 驒: '騨',
  頸: '頸', 鹸: '鹸', 腟: '膣', 瘻: '瘻', 啞: '唖', 嚙: '噛', 吞: '呑', 姸: '妍', 屢: '屡', 幷: '并', 徵: '徴', 揭: '掲', 曆: '暦', 鷄: '鶏',
}
export const fold = (s: string) => [...s].map(ch => VARIANT[ch] ?? ch).join('')
const DIGIT: Record<string, string> = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六', 7: '七', 8: '八', 9: '九' }

/** Fields of JMdict that mark a sense as the one a nurse meets. */
const MEDICAL = new Set(['med', 'anat', 'physiol', 'pharm', 'psych', 'psy', 'surg', 'dent', 'pathol', 'biochem', 'biol', 'genet', 'embryo', 'psyanal', 'vet'])

const trim = (g: string) => { const cut = g.replace(/\s*\([^()]*\)\s*$/, '').trim(); return cut.length >= 3 ? cut : g }
const few = (sense: JSense, most: number, room: number) => {
  const out: string[] = []
  let length = 0
  for (const t of sense.gloss.slice(0, most)) {
    const g = trim(t.text)
    if (out.includes(g)) continue
    if (out.length && length + g.length > room) break
    out.push(g); length += g.length + 2
  }
  return out.join('; ')
}

/** A word's short meaning, all of it JMdict's words: the first glosses of its first sense, and after "·" the first
 * of its medical sense where that is another. Where the senses that fit the exam are named for the word
 * (data/overrides/senses.json), those, in that order. */
export type SenseChoice = number | number[] | { s: number[]; n: number }
export function shortGloss(senses: JSense[], main?: SenseChoice): { g: string; main: number[] } {
  if (main !== undefined) {
    // { s, n }: the senses, and at most n glosses of the first (体位: "posture; (body) position", not the third)
    const list = typeof main === 'number' ? [main] : Array.isArray(main) ? main : main.s
    const most = typeof main === 'object' && !Array.isArray(main) ? main.n : 3
    for (const i of list) if (!senses[i]) throw new Error(`no sense ${i} (the entry has ${senses.length})`)
    return { g: list.map((i, k) => few(senses[i], k ? 2 : most, k ? 30 : 42)).join(' · '), main: list }
  }
  let g = few(senses[0], 3, 42)
  const med = senses.findIndex(s => s.field.some(f => MEDICAL.has(f)))
  if (med > 0) g += ` · ${few(senses[med], 2, 30)}`
  return { g, main: med > 0 ? [0, med] : [0] }
}

type Token = { s: string; base: string; pos: string; pos1: string; at: number }
const CONTENT1 = new Set(['一般', 'サ変接続', '形容動詞語幹', '副詞可能', 'ナイ形容詞語幹', '代名詞', '接尾', '固有名詞'])

function contentful(t: Token): boolean {
  if (t.pos === '名詞') return CONTENT1.has(t.pos1)
  if (t.pos === '動詞' || t.pos === '形容詞') return t.pos1 === '自立'
  return t.pos === '副詞' || t.pos === '連体詞' || t.pos === '接続詞' || t.pos === '接頭詞'
}

/** How a stretch of the text is read, from the exam's furigana: nothing if a kanji in it has none. */
function readingOf(p: Parsed, at: number, len: number): string | undefined {
  let out = '', i = at
  while (i < at + len) {
    const r = p.ruby.find(x => x.at === i)
    if (r) { if (r.at + r.len > at + len) return undefined; out += r.rt; i += r.len; continue }
    const ch = p.text[i]
    if (isKanji(ch) || ch === '々' || /\d/.test(ch)) return undefined
    out += ch; i++
  }
  return toHiragana(out)
}

/** Whether a word written `form` and read `kana` in the dictionary can be what is written `surface` and read
 * `reading` in the text: the two may end differently (取り扱う, 取り扱い), and must agree before that. */
export function sameReading(form: string, kana: string, surface: string, reading: string): boolean {
  const F = [...form], S = [...surface]
  let p = 0
  while (p < F.length && p < S.length && F[p] === S[p]) p++
  const ft = F.slice(p).join(''), st = toHiragana(S.slice(p).join(''))
  const K = toHiragana(kana), R = toHiragana(reading)
  if (!ft && !st) return K === R
  if (/[^ぁ-ゖー]/.test(ft) || /[^ぁ-ゖー]/.test(st)) return false
  if (!K.endsWith(ft) || !R.endsWith(st)) return false
  return K.slice(0, K.length - ft.length) === R.slice(0, R.length - st.length)
}

export type GlossaryEntry = { term: string; read: string; en: string; source: string; url: string }
export type VocabOverrides = {
  /** The senses of a JMdict entry that the short meaning is taken from, by entry number: 0 is the first. Several
   * where the exam uses the word in several ways (時: 骨折時 "when", 6時 "o'clock"), the commoner first. */
  senses?: Record<string, SenseChoice>
  /** Terms JMdict does not have, each with where its English is from. */
  glossary?: GlossaryEntry[]
  /** Words not to make cards of or mark in the text: wrong finds, by the form found and JMdict's number. */
  drop?: string[]
  /** Where the exam reads a word another way than JMdict lists it, and it is that word all the same (the medical
   * reading: 足関節 そくかんせつ): form → the exam's reading, which is then the one shown. Several separated by |
   * where the exam reads it both ways (薬: くすり and, in 降圧薬, やく). */
  readings?: Record<string, string>
}

export type VocabReport = {
  words: number; spans: number
  bySource: Record<string, number>
  /** Words of the text that no source has: the form, and how often. */
  unknown: [form: string, n: number][]
  /** Words whose reading in the exam no entry of JMdict has: form, the exam's reading, JMdict's. */
  readings: [form: string, exam: string, dict: string][]
  /** The exam's English terms, and whether JMdict has the term, and what it says. */
  terms: [term: string, en: string, dict: string][]
  wording: string[]
}

type Entry = {
  id: string; form: string; read: string; g: string; k: 'e' | 'j' | 'o'; level: number
  n: number; tn: number
  word?: JWord; main?: number[]; en?: string
  src: { name: string; url?: string }
  spans: { block: string; at: number; len: number }[]
}

export type Blocks = { key: string; qid: string; part: number; rich: string }[]

/** The texts of an exam, each with a name: the question's id for its text, id.1 … for its options, and the
 * scenario's id. */
export function blocksOf(o: Official): Blocks {
  return [
    ...o.scenarios.map(s => ({ key: s.id, qid: s.id, part: -1, rich: s.text })),
    ...o.questions.flatMap(q => [{ key: q.id, qid: q.id, part: 0, rich: q.stem }, ...q.options.map((x, i) => ({ key: `${q.id}.${i + 1}`, qid: q.id, part: i + 1, rich: x }))]),
  ]
}

export async function buildVocab(officials: Official[], jm: JMdict, levels: Map<string, number>, over: VocabOverrides, content: Map<string, Content>): Promise<{
  index: VocabIndex; details: VocabDetail[]; spans: Map<string, Span[]>; report: VocabReport
}> {
  // every way a word is written, to the words written so
  const byForm = new Map<string, JWord[]>()
  const add = (form: string, w: JWord) => { const k = fold(form); const list = byForm.get(k); if (list) { if (!list.includes(w)) list.push(w) } else byForm.set(k, [w]) }
  for (const w of jm.words) { for (const k of w.kanji) add(k.text, w); for (const k of w.kana) add(k.text, w) }
  const drop = new Set(over.drop ?? [])
  const usedSenses = new Set<string>(), usedDrops = new Set<string>()

  // the exam's own English: by the term as printed, and as it is written without what is in brackets
  const termKeys = (term: string): string[] => {
    const out = new Set<string>([term])
    out.add(term.replace(/〈[A-Za-z0-9 -]+〉/g, ''))
    out.add(term.replace(/[A-Za-zÀ-ɏ]+〈([\p{Script=Katakana}ー]+)〉/gu, '$1'))
    out.add(term.replace(/〈[^〉]*〉/g, ''))
    return [...out].filter(Boolean)
  }
  const examEnglish = new Map<string, { en: string; read: string; term: string }>()
  for (const o of officials) for (const t of o.terms) for (const k of termKeys(t.term)) if (!examEnglish.has(fold(k))) examEnglish.set(fold(k), { en: t.en, read: t.read, term: t.term })
  const glossary = new Map((over.glossary ?? []).map(g => [fold(g.term), g]))

  const entries = new Map<string, Entry>()
  const unknown = new Map<string, number>()
  const badReadings = new Map<string, [string, string, string]>()
  const perBlock = new Map<string, { at: number; len: number; id: string }[]>()
  const wording = new Map<string, number>()

  const posOk = (w: JWord, t: Token | undefined): number => {
    if (!t) return 0
    const tags = w.sense.flatMap(s => s.partOfSpeech)
    if (t.pos === '動詞') return tags.some(x => /^v/.test(x)) ? 1 : -1
    if (t.pos === '形容詞') return tags.some(x => x.startsWith('adj-i')) ? 1 : -1
    if (t.pos === '名詞') return tags.some(x => x === 'n' || x === 'vs' || x.startsWith('n-') || x === 'pn' || x === 'adj-na' || x === 'adj-no' || x === 'suf' || x === 'ctr') ? 1 : -1
    if (t.pos === '副詞') return tags.some(x => x.startsWith('adv')) ? 1 : 0
    if (t.pos === '接頭詞') return tags.some(x => x === 'pref' || x === 'n-pref') ? 1 : 0
    return 0
  }

  /** The word of JMdict that is `form` here, where `surface` is what is written and `reading` how the exam reads it. */
  const choose = (form: string, surface: string, reading: string | undefined, t: Token | undefined): { w: JWord; kana: string; agrees: boolean } | undefined => {
    const list = byForm.get(fold(form))
    if (!list) return undefined
    let best: { w: JWord; kana: string; agrees: boolean; score: number } | undefined
    const kanaOnly = !hasKanji(form) && !/\d/.test(form)
    for (const w of list) {
      if (drop.has(`${form}:${w.id}`)) { usedDrops.add(`${form}:${w.id}`); continue }
      const kj = w.kanji.find(k => fold(k.text) === fold(form))
      const kanas = kj ? w.kana.filter(k => appliesTo(k.appliesToKanji, kj.text)) : w.kana.filter(k => k.text === form)
      if (!kanas.length) continue
      // a word of kana in the text is the word JMdict writes in kana (or says is usually written so)
      const uk = w.sense.some(s => s.misc.includes('uk'))
      if (kanaOnly && w.kanji.length && !uk && !w.kanji.every(k => odd(k.tags))) {
        // written in kana here though it has kanji: taken only if nothing fitter is found
      }
      for (const k of kanas) {
        const agrees = reading === undefined ? true : kj ? sameReading(fold(kj.text), k.text, fold(surface), reading) || !!over.readings?.[form]?.split('|').includes(reading) : true
        let score = 0
        if (reading !== undefined && kj) score += agrees ? 100 : -100
        if (kj && !odd(kj.tags)) score += 8
        if (kj?.common || (!kj && k.common)) score += 6
        if (kanaOnly) score += !w.kanji.length ? 10 : uk ? 7 : 0
        score += 4 * posOk(w, t)
        if (odd(k.tags)) score -= 5
        if (w.sense.every(s => s.misc.some(m => m === 'arch' || m === 'obs' || m === 'rare' || m === 'dated'))) score -= 20
        if (w.sense.every(s => s.partOfSpeech.every(p => p === 'prt' || p === 'aux' || p === 'aux-v' || p === 'cop'))) score -= 200
        if (!best || score > best.score) best = { w, kana: k.text, agrees, score }
      }
    }
    if (!best || best.score <= -140) return undefined
    return best
  }

  for (const o of officials) for (const b of blocksOf(o)) {
    const p = parse(b.rich)
    const found: { at: number; len: number; id: string }[] = []
    perBlock.set(b.key, found)
    // the question's own wording: its last sentence (…はどれか。), and 2つ選べ after it
    const tail = b.part === 0 ? [...p.text.matchAll(/[^。、\n]{0,12}(?:どれか|選べ|求めよ)。/g)].map(m => ({ at: m.index, text: m[0] })) : []
    const inTail = (at: number) => tail.some(s => at >= s.at && at < s.at + s.text.length)

    const raw = await tokenize(p.text)
    const all: Token[] = raw.map(t => ({ s: t.surface_form, base: t.basic_form && t.basic_form !== '*' ? t.basic_form : t.surface_form, pos: t.pos, pos1: t.pos_detail_1, at: t.word_position - 1 }))
    const record = (at: number, len: number, e: Entry) => {
      e.n++; if (inTail(at)) e.tn++
      e.spans.push({ block: b.key, at, len })
      found.push({ at, len, id: e.id })
    }
    // first the terms the exam prints English under, exactly where it prints it
    for (const g of p.gloss) {
      const surface = p.text.slice(g.at, g.at + g.len)
      const reading = readingOf(p, g.at, g.len)
      let hit: ReturnType<typeof choose>
      for (const k of termKeys(surface)) { hit = choose(k, k, k === surface ? reading : undefined, undefined); if (hit) break }
      const id = hit ? hit.w.id : `x:${fold(termKeys(surface).at(-1)!)}`
      let e = entries.get(id)
      if (!e) {
        const t = examEnglish.get(fold(surface))!
        e = { id, form: termKeys(surface).at(-1)!, read: hit ? hit.kana : t.read, g: g.en, k: 'e', level: hit ? levels.get(hit.w.id) ?? 0 : 0, n: 0, tn: 0, word: hit?.w, en: g.en, src: { name: `English printed in the exam (第${o.exam}回)`, url: o.page }, spans: [] }
        entries.set(id, e)
      } else if (e.k !== 'e') { e.k = 'e'; e.g = g.en; e.en = g.en; e.src = { name: `English printed in the exam (第${o.exam}回)`, url: o.page } }
      record(g.at, g.len, e)
    }
    const taken = (t: Token) => p.gloss.some(g => t.at < g.at + g.len && t.at + t.s.length > g.at)
    const toks = all.filter(t => !taken(t))
    const gapAfter = (i: number) => toks[i + 1] !== undefined && toks[i + 1].at !== toks[i].at + toks[i].s.length
    let i = 0
    while (i < toks.length) {
      let took = 0
      for (let n = Math.min(8, toks.length - i); n >= 1 && !took; n--) {
        const run = toks.slice(i, i + n)
        if (run.some(t => t.pos === '記号' || /\s/.test(t.s)) || run.some((_, j) => j < n - 1 && gapAfter(i + j))) continue
        const first = run[0], last = run[n - 1]
        const at = first.at, len = last.at + last.s.length - at
        const surface = p.text.slice(at, at + len)
        if (n === 1 && !contentful(first)) continue
        if (n > 1 && !/[\p{Script=Han}\p{Script=Katakana}]/u.test(surface)) continue
        if (/^[A-Za-z0-9０-９.,%/ ]+$/.test(surface)) continue
        const reading = readingOf(p, at, len)
        // 1人, 2日: a figure for a kanji numeral
        const counted = /^[1-9][^\d]/.test(surface) ? DIGIT[surface[0]] + surface.slice(1) : surface
        const next = toks[i + n]
        const nounLike = next && next.pos === '助詞' && /^(格助詞|係助詞|並立助詞|連体化|副助詞)$/.test(next.pos1)
        const stemmed = surface.slice(0, surface.length - last.s.length) + last.base
        const forms = last.base !== last.s
          ? (last.pos === '動詞' && nounLike ? [counted, stemmed] : [stemmed, counted])
          : [counted]

        // the exam's own English first: for a term as printed
        const official = examEnglish.get(fold(surface))
        const cited = glossary.get(fold(surface))
        let hit: ReturnType<typeof choose>
        let formHit = ''
        for (const f of forms) { hit = choose(f, f === stemmed ? counted.slice(0, counted.length - last.s.length) + last.s : counted, reading, n === 1 ? first : undefined); if (hit) { formHit = f; break } }
        if (!hit && !official && !cited) continue
        if (hit && !hit.agrees && reading !== undefined) {
          // the exam reads it another way than any word written so: not that word (膝 read しつ is a piece of 膝関節)
          if (n > 1 || [...surface].length > 1) badReadings.set(surface, [surface, reading, hit.w.kana.map(k => k.text).join('、')])
          hit = undefined
          if (!official && !cited) continue
        }
        const id = hit ? hit.w.id : `x:${fold(surface)}`
        let e = entries.get(id)
        if (!e) {
          const level = hit ? levels.get(hit.w.id) ?? 0 : 0
          if (official) {
            e = { id, form: hit ? formHit === stemmed ? stemmed : surface : surface, read: hit ? hit.kana : official.read, g: official.en, k: 'e', level, n: 0, tn: 0, word: hit?.w, en: official.en, src: { name: `English printed in the exam (第${o.exam}回)`, url: o.page }, spans: [] }
          } else if (hit) {
            let sg: ReturnType<typeof shortGloss>
            try { sg = shortGloss(hit.w.sense, over.senses?.[hit.w.id]) } catch (err) { throw new Error(`data/overrides/senses.json, ${hit.w.id} (${formHit}): ${(err as Error).message}`) }
            usedSenses.add(hit.w.id)
            e = { id, form: formHit === stemmed ? stemmed : surface, read: hit.kana, g: sg.g, k: 'j', level, n: 0, tn: 0, word: hit.w, main: sg.main, src: { name: 'JMdict', url: `https://www.edrdg.org/jmwsgi/entr.py?svc=jmdict&q=${hit.w.id}` }, spans: [] }
          } else {
            e = { id, form: surface, read: cited!.read, g: cited!.en, k: 'o', level: 0, n: 0, tn: 0, en: cited!.en, src: { name: cited!.source, url: cited!.url }, spans: [] }
          }
          const named = hit && (over.readings?.[e.form] ?? over.readings?.[surface])
          if (named) e.read = named.split('|').join('、')
          entries.set(id, e)
        }
        record(at, len, e)
        took = n
      }
      if (!took) {
        const t = toks[i]
        if (contentful(t) && t.pos !== '接頭詞' && t.pos1 !== '接尾' && t.pos1 !== '代名詞' && /[\p{Script=Han}\p{Script=Katakana}]/u.test(t.s) && !/^[ァ-ヺー]{1,2}$/.test(t.s)) {
          // with the kanji or katakana around it: the compound it is a piece of
          let a = t.at, z = t.at + t.s.length
          const kind = /\p{Script=Han}/u.test(t.s) ? /[\p{Script=Han}々]/u : /[\p{Script=Katakana}ー・]/u
          while (a > 0 && kind.test(p.text[a - 1])) a--
          while (z < p.text.length && kind.test(p.text[z])) z++
          const whole = p.text.slice(a, z)
          unknown.set(whole, (unknown.get(whole) ?? 0) + 1)
        }
        took = 1
      }
      i += took
    }
  }

  // the questions' own wording: words met mostly in the sentence that asks
  for (const e of entries.values()) if (e.tn >= 3 && e.tn / e.n >= 0.3) wording.set(e.form, e.tn)

  const rows = [...entries.values()].sort((a, b) => +wording.has(b.form) - +wording.has(a.form) || b.n - a.n || (a.id < b.id ? -1 : 1))
  const rowOf = new Map(rows.map((e, i) => [e.id, i]))
  const spans = new Map<string, Span[]>()
  for (const [key, list] of perBlock) spans.set(key, list.sort((a, b) => a.at - b.at).map(s => [s.at, s.len, rowOf.get(s.id)!]))

  // example sentences: short whole sentences of the exam that have the word, from different questions
  const blocks = new Map(officials.flatMap(o => blocksOf(o)).map(b => [b.key, b]))
  const parsed = new Map<string, Parsed>()
  const parsedOf = (key: string) => { let p = parsed.get(key); if (!p) { p = parse(blocks.get(key)!.rich); parsed.set(key, p) } return p }
  const examples = (e: Entry): Example[] => {
    const cands: (Example & { score: number })[] = []
    for (const s of e.spans) {
      const b = blocks.get(s.block)!, p = parsedOf(s.block)
      // the sentence around the word
      let from = s.at, to = s.at + s.len
      while (from > 0 && !/[。\n]/.test(p.text[from - 1])) from--
      while (to < p.text.length && !/[。\n]/.test(p.text[to])) to++
      if (to < p.text.length && p.text[to] === '。') to++
      const whole = from === 0 && to === p.text.length
      const text = p.text.slice(from, to)
      if (text.length < 4 || text.length > 70) continue
      const c = content.get(b.qid)
      const en = !c || !whole ? undefined : b.part === 0 ? c.en.stem : b.part > 0 ? c.en.options[b.part - 1] : undefined
      const score = (en ? 30 : 0) + (text.length >= 8 && text.length <= 40 ? 10 : 0) - Math.abs(text.length - 22) / 4 + (text === e.form ? -40 : 0)
      cands.push({ rich: build(slice(p, from, to)), q: b.qid, part: b.part, from: s.at - from, to: s.at - from + s.len, ...(en && { en }), score })
    }
    cands.sort((a, b) => b.score - a.score)
    const out: Example[] = []
    for (const c of cands) {
      if (out.length >= 3) break
      if (out.some(x => x.q === c.q || x.rich === c.rich)) continue
      const { score: _, ...ex } = c
      out.push(ex)
    }
    return out
  }

  const index: VocabIndex = { id: [], f: [], r: [], g: [], l: '', n: [], k: '', t: '' }
  const details: VocabDetail[] = []
  for (const e of rows) {
    index.id.push(e.id); index.f.push(e.form); index.r.push(hasKanji(e.form) || /\d/.test(e.form) || e.read !== e.form ? e.read : ''); index.g.push(e.g)
    index.l += String(e.level); index.n.push(e.n); index.k += e.k; index.t += wording.has(e.form) ? '1' : '0'
    const qs = [...new Set(e.spans.map(s => blocks.get(s.block)!.qid))]
    details.push({
      s: (e.word?.sense ?? []).map(s => ({
        p: s.partOfSpeech.join(','), g: s.gloss.map(g => g.text),
        ...((s.field.length || s.misc.length || s.info.length) && { n: [...s.field, ...s.misc, ...s.info].join('; ') }),
      })),
      ...(e.main !== undefined && { main: e.main }), ...(e.en && { en: e.en }),
      src: e.src, ex: examples(e), q: qs,
    })
  }
  for (const id of Object.keys(over.senses ?? {})) if (!usedSenses.has(id)) throw new Error(`data/overrides/senses.json names ${id}, which no word of the exams is`)
  for (const d of drop) if (!usedDrops.has(d)) throw new Error(`data/overrides/drop.json names ${d}, which is never found`)
  const bySource: Record<string, number> = {}
  for (const e of rows) bySource[e.k] = (bySource[e.k] ?? 0) + 1
  const terms: VocabReport['terms'] = officials.flatMap(o => o.terms).map(t => {
    const w = termKeys(t.term).map(k => byForm.get(fold(k))).find(Boolean)
    return [t.term, t.en, w ? w.map(x => x.sense[0].gloss.map(g => g.text).join('; ')).join(' / ') : '(not in JMdict)']
  })
  return {
    index, details, spans,
    report: {
      words: rows.length, spans: [...spans.values()].reduce((n, s) => n + s.length, 0), bySource,
      unknown: [...unknown].sort((a, b) => b[1] - a[1]), readings: [...badReadings.values()], terms,
      wording: [...wording].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f} (${n})`),
    },
  }
}
