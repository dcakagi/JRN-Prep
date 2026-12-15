// Builds the study data: `npm run data`. Run by hand when a source, an exam or the written content changes; what
// it writes (data/official, public/data, data/report.md, data/lock.json) is committed.
//
//   the ministry's papers (PDF)  →  data/official/NNN.json      questions, furigana, English terms, answers
//   content/NNN/*.json           →  translations and explanations written for this site
//   JMdict, JLPT word lists      →  the vocabulary: meanings, readings, levels
//   all of it                    →  public/data: what the app reads
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '../src/core/rich.ts'
import { SUBJECTS, VOCAB_CHUNK, type Content, type Index, type Official, type PaperFile, type ScenarioContent } from '../src/data/types.ts'
import { csv, fetchAll, untarOne, type Source } from './lib/fetch.ts'
import { closeAll } from './lib/images.ts'
import type { JMdict } from './lib/jmdict.ts'
import { buildOfficial, fileOf, readJson, type ExamManifest } from './lib/official.ts'
import { blocksOf, buildVocab, type GlossaryEntry } from './lib/vocab.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = (...p: string[]) => path.join(root, ...p)
const json = (file: string, value: unknown, pretty = false) => writeFileSync(file, JSON.stringify(value, null, pretty ? 1 : 0) + (pretty ? '\n' : ''))

const exams = readJson<Record<string, ExamManifest>>(at('data/exams.json'), {})
const sources = readJson<Record<string, Source>>(at('data/sources.json'), {})
// only the vocabulary, from the official files already built: for work on the dictionary side
const vocabOnly = process.argv.includes('--vocab')

console.log('fetching what is not there yet')
const all: Record<string, Source> = { ...sources }
for (const [n, m] of Object.entries(exams)) for (const [key, url] of Object.entries(m.files)) all[`${n}/${key}`] = { url, file: `${n}/${fileOf(url)}` }
const lock = fetchAll(all, at('data/raw'))
json(at('data/lock.json'), lock, true)

const notes: string[] = []
const officials: Official[] = []
mkdirSync(at('data/official'), { recursive: true })
mkdirSync(at('public/data/img'), { recursive: true })
for (const [n, m] of Object.entries(exams)) {
  if (vocabOnly) { officials.push(readJson<Official>(at(`data/official/${n}.json`), undefined as never)); continue }
  console.log(`reading the papers of exam ${n}`)
  const { official, images, notes: more } = await buildOfficial(+n, m, at('data/raw', n), {
    terms: readJson(at('data/overrides/terms.json'), {}), pictured: readJson(at('data/overrides/pictured.json'), {}),
  })
  notes.push(...more)
  officials.push(official)
  json(at(`data/official/${n}.json`), official, true)
  for (const f of readdirSync(at('public/data/img'))) if (f.startsWith(n)) rmSync(at('public/data/img', f))
  for (const [name, data] of images) writeFileSync(at('public/data/img', name), data)
}
await closeAll()

// what is written for this site
const content = new Map<string, Content>(), scenarioContent = new Map<string, ScenarioContent>()
for (const o of officials) {
  const dir = at('content', String(o.exam))
  const ids = new Map(o.questions.map(q => [q.id, q])), sids = new Set(o.scenarios.map(s => s.id))
  for (const f of readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile() && f.name.endsWith('.json')).map(f => f.name).sort()) {
    const file = readJson<{ questions?: Content[]; scenarios?: ScenarioContent[] }>(path.join(dir, f), {})
    for (const c of file.questions ?? []) {
      const q = ids.get(c.id)
      const bad = (why: string) => { throw new Error(`content/${o.exam}/${f}: ${c.id}: ${why}`) }
      if (!q) bad('no such question')
      if (content.has(c.id)) bad('written twice')
      if (!(c.subject in SUBJECTS)) bad(`no such subject: ${c.subject}`)
      const n = q!.pictured ?? q!.options.length
      if (c.en.options.length !== q!.options.length) bad(`${c.en.options.length} options in English for ${q!.options.length}`)
      if (c.each.length !== n) bad(`${c.each.length} notes on options for ${n}`)
      if (!c.en.stem.trim() || !c.why.trim()) bad('an empty translation or explanation')
      content.set(c.id, c)
    }
    for (const s of file.scenarios ?? []) {
      if (!sids.has(s.id)) throw new Error(`content/${o.exam}/${f}: ${s.id}: no such scenario`)
      scenarioContent.set(s.id, s)
    }
  }
}

console.log('the vocabulary')
const jm = JSON.parse(untarOne(at('data/raw', sources.jmdict.file))) as JMdict
const levels = new Map<string, number>()
for (const l of [1, 2, 3, 4, 5]) for (const row of csv(readFileSync(at('data/raw', sources[`vocab${l}`].file), 'utf8'))) if (row.jmdict_seq) levels.set(row.jmdict_seq, Math.max(levels.get(row.jmdict_seq) ?? 0, l))
const vocab = await buildVocab(officials, jm, levels, {
  senses: readJson(at('data/overrides/senses.json'), {}),
  glossary: readJson<GlossaryEntry[]>(at('data/overrides/glossary.json'), []),
  drop: readJson<string[]>(at('data/overrides/drop.json'), []),
  readings: readJson(at('data/overrides/readings.json'), {}),
}, content)

// what the app reads
for (const f of readdirSync(at('public/data'))) if (/^(q|v)-.*\.json$/.test(f)) rmSync(at('public/data', f))
const index: Index = {
  v: 1, built: jm.dictDate,
  exams: officials.map(o => ({ exam: o.exam, name: o.name, date: o.date, page: o.page, results: o.results, pass: o.pass, count: o.questions.length, written: o.questions.filter(q => content.has(q.id)).length })),
  q: { id: [], sec: '', kind: '', sub: [] },
  vocab: vocab.index,
}
for (const o of officials) {
  for (const paper of ['A', 'B'] as const) {
    const file: PaperFile = {
      exam: o.exam, paper,
      scenarios: o.scenarios.filter(s => s.paper === paper).map(s => ({ ...s, ...(scenarioContent.has(s.id) && { en: scenarioContent.get(s.id)!.en }), w: vocab.spans.get(s.id) ?? [] })),
      questions: o.questions.filter(q => q.paper === paper).map(q => {
        const c = content.get(q.id)
        const { id: _, ...rest } = c ?? { id: '' }
        return { ...q, ...(c && { c: rest as Omit<Content, 'id'> }), w: [vocab.spans.get(q.id) ?? [], ...q.options.map((_, i) => vocab.spans.get(`${q.id}.${i + 1}`) ?? [])] }
      }),
    }
    json(at(`public/data/q-${o.exam}${paper.toLowerCase()}.json`), file)
  }
  for (const q of o.questions) { index.q.id.push(q.id); index.q.sec += q.section; index.q.kind += q.kind[0]; index.q.sub.push(content.get(q.id)?.subject ?? '') }
}
for (let i = 0; i * VOCAB_CHUNK < vocab.details.length; i++) json(at(`public/data/v-${String(i).padStart(2, '0')}.json`), vocab.details.slice(i * VOCAB_CHUNK, (i + 1) * VOCAB_CHUNK))
json(at('public/data/index.json'), index)

// the report
const r = vocab.report
const unreviewed = officials.flatMap(o => o.questions).filter(q => content.has(q.id) && !content.get(q.id)!.check.reviewed).map(q => q.id)
const disagree = officials.flatMap(o => o.questions).filter(q => { const b = content.get(q.id)?.check.blind; return b && !q.answers.some(a => a.join() === b.join()) && q.answers.length > 0 }).map(q => `${q.id} (official ${q.answers.map(a => a.join('')).join(' or ')}, solver ${content.get(q.id)!.check.blind!.join('')})`)
const kanji = officials.flatMap(o => blocksOf(o)).reduce((n, b) => n + [...parse(b.rich).text].filter(ch => /\p{Script=Han}/u.test(ch)).length, 0)
const lines = [
  '# What the last build found', '',
  `Built from JMdict of ${jm.dictDate}. Written by \`npm run data\`; do not edit.`, '',
  '## The exams', '',
  '| Exam | Questions | Scenarios | Terms with English | Pictures | Written for | Reviewed |', '|---|---|---|---|---|---|---|',
  ...officials.map(o => `| ${o.name} | ${o.questions.length} | ${o.scenarios.length} | ${o.terms.length} | ${o.questions.reduce((n, q) => n + (q.figs?.length ?? 0) + (q.booklet?.length ?? 0), 0) + o.scenarios.reduce((n, s) => n + (s.figs?.length ?? 0), 0)} | ${o.questions.filter(q => content.has(q.id)).length} | ${o.questions.filter(q => content.get(q.id)?.check.reviewed).length} |`), '',
  `Kanji in the texts: ${kanji}, every one with the furigana of the ministry's ルビ付き edition. The two editions of each paper were read separately and agree word for word.`, '',
  ...officials.flatMap(o => o.questions.filter(q => q.notice).map(q => `- ${q.id}: ${q.notice!.handling} (${q.notice!.reason})`)), '',
  '## Notes from reading the papers', '', ...(notes.length ? notes.map(n => `- ${n}`) : ['None.']), '',
  '## Written content', '',
  `Written but not yet reviewed: ${unreviewed.length ? unreviewed.join(', ') : 'none'}.`, '',
  `Questions a solver who was not shown the key answered otherwise (each was looked at again): ${disagree.length ? disagree.join('; ') : 'none'}.`, '',
  '## The vocabulary', '',
  `${r.words} words, found ${r.spans} times. Meanings: ${r.bySource.e ?? 0} from the English the exam prints, ${r.bySource.j ?? 0} from JMdict, ${r.bySource.o ?? 0} from other cited sources. None is written by this project.`, '',
  `The questions' own wording: ${r.wording.join(', ')}.`, '',
  '### Words no source has (no card, nothing to tap)', '',
  'Pieces of text in kanji or katakana that JMdict has no entry for as they stand, with how often they occur.', '',
  r.unknown.map(([f, n]) => n > 1 ? `${f} ×${n}` : f).join(', '), '',
  '### Readings the exam and JMdict give differently', '',
  'Where the papers\' furigana is not a reading JMdict lists for the word written so. Most are two words that happen to be written alike across a word boundary, and are rightly not matched; a word that is the same word read the medical way is named in `data/overrides/readings.json` and shown with the exam\'s reading.', '',
  '| Written | The exam reads | JMdict reads |', '|---|---|---|', ...r.readings.map(x => `| ${x[0]} | ${x[1]} | ${x[2]} |`), '',
  '### The English the exam prints, beside JMdict', '',
  '| Term | The exam | JMdict |', '|---|---|---|', ...r.terms.map(x => `| ${x[0]} | ${x[1]} | ${x[2].slice(0, 90)} |`), '',
]
writeFileSync(at('data/report.md'), lines.join('\n'))
console.log(`done: ${officials.map(o => `${o.questions.length} questions of exam ${o.exam}`).join(', ')}; ${content.size} written for; ${r.words} words`)
