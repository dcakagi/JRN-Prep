// Marking, by the exam's own rules: a compulsory or general question is one point, a case-based one two; the
// compulsory questions have their own pass mark, the rest share another; a question the ministry left out of the
// marking counts for nobody, and one with several accepted answers is right with any of them.
import { POINTS, type Section } from '../data/types.ts'

export type Markable = { id: string; section: Section; kind: 'one' | 'two' | 'calc'; answers: number[][] }

/** Whether an answer is marked right; undefined for a question left out of the marking. */
export function isRight(q: Markable, given: number[] | undefined): boolean | undefined {
  if (!q.answers.length) return undefined
  if (!given?.length) return false
  const g = q.kind === 'two' ? [...given].sort((a, b) => a - b) : given
  return q.answers.some(a => a.length === g.length && a.every((x, i) => x === g[i]))
}

/** Points got and points possible: of the compulsory questions, and of the rest. */
export type Score = { hisshu: [got: number, of: number]; rest: [got: number, of: number]; right: number; marked: number; left: number }

export function score(qs: Markable[], given: (id: string) => number[] | undefined): Score {
  const s: Score = { hisshu: [0, 0], rest: [0, 0], right: 0, marked: 0, left: 0 }
  for (const q of qs) {
    const ok = isRight(q, given(q.id))
    if (ok === undefined) { s.left++; continue }
    const part = q.section === 'h' ? s.hisshu : s.rest
    part[1] += POINTS[q.section]; s.marked++
    if (ok) { part[0] += POINTS[q.section]; s.right++ }
  }
  return s
}

export type PassMarks = { hisshu: [need: number, of: number]; rest: [need: number, of: number] }
/** The points needed of `of`, at the share the exam's pass mark is of its whole: 40 of 50 is 20 of 25. */
export const needed = (of: number, mark: [number, number]) => Math.ceil(of * mark[0] / mark[1] - 1e-9)

/** Whether a score passes, each part by its own mark; a part with no questions passes. */
export function passes(s: Score, marks: PassMarks): { hisshu: boolean; rest: boolean; needH: number; needR: number; all: boolean } {
  const needH = needed(s.hisshu[1], marks.hisshu), needR = needed(s.rest[1], marks.rest)
  const hisshu = s.hisshu[0] >= needH, rest = s.rest[0] >= needR
  return { hisshu, rest, needH, needR, all: hisshu && rest }
}
