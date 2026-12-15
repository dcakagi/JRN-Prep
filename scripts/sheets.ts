// Work sheets for writing and checking content: `node scripts/sheets.ts 115`. For each stretch of an exam, the
// questions as plain text: one sheet with the official answers (for writing explanations and reviewing them), one
// without (for solving blind). Written to content/.work, which is not committed.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { plain } from '../src/core/rich.ts'
import type { Official, OfficialQuestion } from '../src/data/types.ts'
import { readJson } from './lib/official.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const exam = process.argv[2]
const o = readJson<Official>(path.join(root, `data/official/${exam}.json`), undefined as never)
const out = path.join(root, 'content/.work', exam)
mkdirSync(path.join(out, 'img'), { recursive: true })
// the pictures as PNG, which every viewer opens
const img = (f: string) => `content/.work/${exam}/img/${f.replace(/\.webp$/, '.png')}`
for (const f of readdirSync(path.join(root, 'public/data/img'))) if (f.startsWith(exam)) await sharp(path.join(root, 'public/data/img', f)).png().toFile(path.join(root, img(f)))

export const BATCHES: [from: number, to: number][] = [[1, 25], [26, 45], [46, 65], [66, 90], [91, 105], [106, 120]]
const SECTION = { h: '必修 (compulsory)', i: '一般 (general)', j: '状況設定 (case-based)' }

function sheet(qs: OfficialQuestion[], key: boolean): string {
  const lines: string[] = []
  let lastScenario = ''
  for (const q of qs) {
    if (q.scenario && q.scenario !== lastScenario) {
      const s = o.scenarios.find(s => s.id === q.scenario)!
      lines.push(`## Scenario ${s.id} (questions ${s.from} to ${s.to})`, '', plain(s.text).replace(/\{#\d+\}/g, ''), '')
      for (const f of s.figs ?? []) lines.push(`Figure (look at it): ${img(f.f)}`, '')
      lastScenario = q.scenario
    }
    lines.push(`### ${q.id}`, '', `Section: ${SECTION[q.section]}. ${q.kind === 'two' ? 'Choose TWO.' : q.kind === 'calc' ? `Work out a number: ${q.calc}` : 'Choose one.'}${q.scenario ? ` Belongs to scenario ${q.scenario}.` : ''}`, '', plain(q.stem), '')
    for (const f of q.figs ?? []) lines.push(`Figure (look at it): ${img(f.f)}`, '')
    for (const f of q.booklet ?? []) lines.push(`Photograph from the booklet (look at it): ${img(f.f)}`, '')
    if (q.pictured) lines.push(`The ${q.pictured} options are the pictures numbered 1 to ${q.pictured} in the figure.`, '')
    q.options.forEach((x, i) => lines.push(`${i + 1}. ${plain(x)}`))
    if (q.options.length) lines.push('')
    if (key) {
      if (q.notice) lines.push(`Official notice: ${q.notice.handling} Reason: ${q.notice.reason}`)
      lines.push(q.answers.length ? `Official answer: ${q.answers.map(a => q.kind === 'calc' ? a.join('') : a.join(' and ')).join(' OR ')}` : 'Official answer: none (the question was left out of the marking)', '')
    }
  }
  return lines.join('\n')
}

for (const paper of ['A', 'B'] as const) for (const [from, to] of BATCHES) {
  const qs = o.questions.filter(q => q.paper === paper && q.no >= from && q.no <= to)
  const name = `${paper}${String(from).padStart(3, '0')}-${String(to).padStart(3, '0')}`
  writeFileSync(path.join(out, `${name}.md`), sheet(qs, true))
  writeFileSync(path.join(out, `${name}.blind.md`), sheet(qs, false))
}
console.log(`sheets written to ${out}`)
