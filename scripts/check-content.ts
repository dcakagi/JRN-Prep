// Checks a file of content: `node scripts/check-content.ts content/115/A001-025.json`. The file's name says which
// questions it must cover. Says what is wrong, or that nothing is.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Official } from '../src/data/types.ts'
import { problems, type ContentFile } from './lib/content.ts'
import { readJson } from './lib/official.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
let failed = false
for (const arg of process.argv.slice(2)) {
  const m = /(\d+)[\\/]([AB])(\d{3})-(\d{3})\.json$/.exec(arg)
  if (!m) { console.error(`${arg}: name it like content/115/A001-025.json`); failed = true; continue }
  const o = readJson<Official>(path.join(root, `data/official/${m[1]}.json`), undefined as never)
  let file: ContentFile
  try { file = JSON.parse(readFileSync(arg, 'utf8')) as ContentFile } catch (e) { console.error(`${arg}: not JSON: ${(e as Error).message}`); failed = true; continue }
  const found = problems(o, file, { paper: m[2] as 'A' | 'B', from: +m[3], to: +m[4] })
  if (found.length) { failed = true; console.error(`${arg}: ${found.length} problems`); for (const p of found) console.error(`  ${p}`) }
  else console.log(`${arg}: ok (${file.questions?.length ?? 0} questions, ${file.scenarios?.length ?? 0} scenarios)`)
}
process.exit(failed ? 1 : 0)
