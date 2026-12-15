// Records what the solver who was not shown the key answered, in each question's check.blind:
// `node scripts/blind.ts 115`. Reads content/.work/<exam>/*.blind.json (written by the solvers, one object keyed by
// question id: { answer: number[], sure: boolean, why: string }) and writes into content/<exam>/*.json.
// data/report.md then lists every question where the solver and the key differ.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ContentFile } from './lib/content.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const exam = process.argv[2]
const work = path.join(root, 'content/.work', exam), dir = path.join(root, 'content', exam)
const blind = new Map<string, { answer: number[] }>()
for (const f of readdirSync(work).filter(f => f.endsWith('.blind.json'))) for (const [id, v] of Object.entries(JSON.parse(readFileSync(path.join(work, f), 'utf8')) as Record<string, { answer: number[] }>)) blind.set(id, v)
let set = 0, missing = 0
for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const file = path.join(dir, f)
  const c = JSON.parse(readFileSync(file, 'utf8')) as ContentFile
  for (const q of c.questions ?? []) {
    const b = blind.get(q.id)
    if (!b) { missing++; continue }
    q.check.blind = b.answer
    set++
  }
  writeFileSync(file, JSON.stringify(c, null, 2) + '\n')
}
console.log(`the solver's answer recorded for ${set} questions; ${missing} had none`)
