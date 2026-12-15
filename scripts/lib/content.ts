// What is written for this site (content/NNN/*.json), checked against the official questions it is about.
import { SUBJECTS, type Content, type Official, type ScenarioContent } from '../../src/data/types.ts'

export type ContentFile = { questions?: Content[]; scenarios?: ScenarioContent[] }

/** How each line on an option must begin: it says, apart from the official key, which options the explanation
 * takes to be right, so that the two can be compared. */
export const VERDICT = { right: 'Correct:', wrong: 'Incorrect:', none: 'Not scored:' } as const

/** What is wrong with a file of content: nothing, if it can be built. `from`, `to`, `paper`: the questions the
 * file is to cover, where it is to cover a stretch of a paper wholly. */
export function problems(o: Official, file: ContentFile, cover?: { paper: 'A' | 'B'; from: number; to: number }): string[] {
  const out: string[] = []
  const qs = new Map(o.questions.map(q => [q.id, q])), ss = new Map(o.scenarios.map(s => [s.id, s]))
  const seen = new Set<string>()
  for (const c of file.questions ?? []) {
    const bad = (why: string) => out.push(`${c.id}: ${why}`)
    const q = qs.get(c.id)
    if (!q) { bad('no such question'); continue }
    if (seen.has(c.id)) bad('written twice')
    seen.add(c.id)
    if (!(c.subject in SUBJECTS)) bad(`subject must be one of ${Object.keys(SUBJECTS).join(', ')}`)
    if (typeof c.en?.stem !== 'string' || !c.en.stem.trim()) bad('en.stem is empty')
    if (!Array.isArray(c.en?.options) || c.en.options.length !== q.options.length) bad(`en.options must have ${q.options.length} entries`)
    else if (c.en.options.some(x => typeof x !== 'string' || !x.trim())) bad('an empty entry in en.options')
    if (typeof c.why !== 'string' || c.why.trim().length < 40) bad('why is missing or too short')
    const n = q.pictured ?? q.options.length
    if (!Array.isArray(c.each) || c.each.length !== n) bad(`each must have ${n} entries`)
    else {
      const right = new Set(q.answers.flat())
      c.each.forEach((line, i) => {
        const want = !q.answers.length ? VERDICT.none : q.kind !== 'calc' && right.has(i + 1) ? VERDICT.right : VERDICT.wrong
        if (typeof line !== 'string' || !line.startsWith(want + ' ')) bad(`each[${i}] must begin "${want} " (the official answer is ${q.answers.map(a => a.join(' and ')).join(' or ') || 'none'})`)
        else if (line.length < want.length + 12) bad(`each[${i}] says nothing`)
      })
    }
    for (const t of [c.en?.stem, ...(c.en?.options ?? []), c.why, ...(c.each ?? []), c.japan ?? '']) if (typeof t === 'string' && /[[\]{}]|\*\*|^#|<\/?[a-z]/m.test(t)) bad(`markup in the text: ${t.slice(0, 40)}`)
    if (c.japan !== undefined && (typeof c.japan !== 'string' || !c.japan.trim())) bad('japan is empty: leave it out')
    for (const r of c.refs ?? []) if (!r.label || !/^https:\/\//.test(r.url)) bad('a reference needs a label and an https address')
    if (typeof c.check?.reviewed !== 'boolean') bad('check.reviewed must be true or false')
  }
  for (const s of file.scenarios ?? []) {
    if (!ss.has(s.id)) out.push(`${s.id}: no such scenario`)
    else if (typeof s.en !== 'string' || s.en.trim().length < 40) out.push(`${s.id}: en is missing or too short`)
    if (seen.has(s.id)) out.push(`${s.id}: written twice`)
    seen.add(s.id)
  }
  if (cover) {
    for (const q of o.questions) if (q.paper === cover.paper && q.no >= cover.from && q.no <= cover.to && !seen.has(q.id)) out.push(`${q.id}: not written`)
    for (const s of o.scenarios) if (s.paper === cover.paper && s.from >= cover.from && s.from <= cover.to && !seen.has(s.id)) out.push(`${s.id}: scenario not translated`)
    for (const id of seen) { const no = +id.slice(4, 7); if (id[3] !== cover.paper || no < cover.from || no > cover.to) out.push(`${id}: not in this file's stretch`) }
  }
  return out
}
