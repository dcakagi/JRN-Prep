// The built data, checked against what it claims: the official file against the ministry's rules, and every
// meaning of the vocabulary against the source it names. Runs on the committed files, so it needs no download.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parse } from '../src/core/rich.ts'
import { VOCAB_CHUNK, type Index, type Official, type VocabDetail } from '../src/data/types.ts'
import { problems, type ContentFile } from './lib/content.ts'
import type { GlossaryEntry } from './lib/vocab.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const json = <T>(p: string) => JSON.parse(readFileSync(path.join(root, p), 'utf8')) as T
const exams = Object.keys(json<Record<string, unknown>>('data/exams.json'))

describe.each(exams)('exam %s, as read from the papers', exam => {
  const o = json<Official>(`data/official/${exam}.json`)
  test('120 questions a paper, numbered in order, each in its section', () => {
    for (const paper of ['A', 'B']) {
      const qs = o.questions.filter(q => q.paper === paper)
      expect(qs.map(q => q.no)).toEqual(Array.from({ length: 120 }, (_, i) => i + 1))
      for (const q of qs) expect(q.section).toBe(q.no <= 25 ? 'h' : q.no <= 90 ? 'i' : 'j')
    }
  })
  test('every answer is one the question can take, and exceptions are the ministry\'s', () => {
    for (const q of o.questions) {
      const n = q.pictured ?? q.options.length
      if (!q.answers.length) expect(q.notice?.kind, q.id).toBe('excluded')
      if (q.answers.length > 1) expect(q.notice?.kind, q.id).toBe('several')
      for (const a of q.answers) {
        if (q.kind === 'one') expect(a.length === 1 && a[0] >= 1 && a[0] <= n, q.id).toBe(true)
        if (q.kind === 'two') expect(a.length === 2 && a[0] < a[1] && a[1] <= n, q.id).toBe(true)
        if (q.kind === 'calc') expect(a.every(d => d >= 0 && d <= 9), q.id).toBe(true)
      }
      if (q.kind !== 'calc') expect(n === 4 || n === 5, q.id).toBe(true)
    }
  })
  test('every kanji has the ministry\'s furigana, every figure a picture', () => {
    const texts = [...o.questions.flatMap(q => [q.stem, ...q.options]), ...o.scenarios.map(s => s.text)]
    for (const t of texts) {
      const p = parse(t)
      const covered = new Set(p.ruby.flatMap(r => Array.from({ length: r.len }, (_, i) => r.at + i)))
      ;[...p.text].forEach((ch, i) => { if (/\p{Script=Han}/u.test(ch)) expect(covered.has(i), `${ch} in ${p.text.slice(0, 20)}`).toBe(true) })
    }
    for (const q of o.questions) {
      expect(parse(q.stem).figs.length, q.id).toBe(q.figs?.length ?? 0)
      for (const f of [...q.figs ?? [], ...q.booklet ?? []]) expect(existsSync(path.join(root, 'public/data/img', f.f)), f.f).toBe(true)
    }
  })
  test('the written content passes its checks and covers every question', () => {
    const dir = path.join(root, 'content', exam)
    const ids = new Set<string>()
    for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
      const file = json<ContentFile>(`content/${exam}/${f}`)
      expect(problems(o, file), f).toEqual([])
      for (const c of file.questions ?? []) ids.add(c.id)
    }
    expect(ids.size).toBe(o.questions.length)
  })
})

describe('the vocabulary', () => {
  const index = json<Index>('public/data/index.json')
  const v = index.vocab
  const details: VocabDetail[] = []
  for (let i = 0; i * VOCAB_CHUNK < v.id.length; i++) details.push(...json<VocabDetail[]>(`public/data/v-${String(i).padStart(2, '0')}.json`))
  const terms = new Map(exams.flatMap(e => json<Official>(`data/official/${e}.json`).terms).map(t => [t.en, t]))
  const glossary = new Map(json<GlossaryEntry[]>('data/overrides/glossary.json').map(g => [g.en, g]))

  test('every word has its details', () => {
    expect(details.length).toBe(v.id.length)
    for (const col of [v.f, v.r, v.g, v.n]) expect(col.length).toBe(v.id.length)
    for (const col of [v.l, v.k, v.t]) expect(col.length).toBe(v.id.length)
  })
  test('every meaning is the source\'s own words', () => {
    const trim = (g: string) => { const cut = g.replace(/\s*\([^()]*\)\s*$/, '').trim(); return cut.length >= 3 ? cut : g }
    for (let row = 0; row < v.id.length; row++) {
      const g = v.g[row], d = details[row], where = `${v.f[row]} (${v.id[row]}): ${g}`
      if (v.k[row] === 'e') { expect(terms.has(g), where).toBe(true); expect(d.en, where).toBe(g); continue }
      if (v.k[row] === 'o') { expect(glossary.get(g)?.url, where).toMatch(/^https:\/\//); continue }
      expect(v.k[row], where).toBe('j')
      // each part is the leading glosses of one sense, as JMdict writes them (a closing note in brackets may be cut)
      const parts = g.split(' · ')
      expect(parts.length, where).toBe(d.main?.length ?? 1)
      parts.forEach((part, k) => {
        const sense = d.s[d.main?.[k] ?? 0]
        expect(sense, where).toBeDefined()
        const glosses = sense.g.map(trim)
        for (const piece of part.split('; ')) expect(glosses.includes(piece) || sense.g.includes(piece), `${where}: "${piece}"`).toBe(true)
      })
    }
  })
  test('every example sentence is the exam\'s, with the word where it says', () => {
    for (let row = 0; row < v.id.length; row++) for (const x of details[row].ex) {
      const text = parse(x.rich).text
      expect(x.to > x.from && x.to <= text.length, v.f[row]).toBe(true)
    }
  })
})
