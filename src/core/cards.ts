// Word cards: what is kept of a word, and which to ask next. The memory model is JLPT Prep's (srs.ts): a memory
// is a time s and the moment it was last asked, and the chance it still holds falls with the wait. There are no
// due dates: a word is asked again once enough of it is likely lost.
import { asked, recall, S0, type Mem } from './srs.ts'

/** n: times asked; l: of them, not known; c: when it was first met. */
export type WCard = { m: Mem; n: number; l: number; c: number }

/** A word known at first sight may have been known for years or met last week: asked again within days. */
export const FIRST_KNOWN = 4

export const first = (ok: boolean, now: number): WCard => ({ m: { s: ok ? FIRST_KNOWN : S0, t: now }, n: 1, l: ok ? 0 : 1, c: now })
export const again = (c: WCard, ok: boolean, now: number): WCard => ({ ...c, m: asked(c.m, ok, now), n: c.n + 1, l: c.l + (ok ? 0 : 1) })

export type Standing = 'new' | 'learning' | 'known'
/** Learning while the memory is shorter than a day. */
export const standing = (c: WCard | undefined): Standing => !c ? 'new' : c.m.s >= 1 ? 'known' : 'learning'

/** A word is asked again once the chance it is still held falls below this. */
export const DUE = 0.9
/** With words waiting, a new one all the same once in this many questions. */
export const EVERY = 6

export const isDue = (c: WCard, now: number) => recall(c.m, now) < DUE
export const dueCount = (cards: Iterable<WCard>, now: number) => { let n = 0; for (const c of cards) if (isDue(c, now)) n++; return n }

/** What to ask next: the word most nearly forgotten of those due, or a new one (the first of `fresh`) when none
 * is due or it is a new one's turn. `recent`: the words just asked, not to be asked straight again.
 * Nothing when nothing is due and nothing is new. */
export function next(cards: Map<string, WCard>, fresh: string[], now: number, recent: string[], sinceNew: number): { id: string; fresh: boolean } | undefined {
  let due: string | undefined, least = DUE, waiting = 0
  for (const [id, c] of cards) {
    const p = recall(c.m, now)
    if (p >= DUE) continue
    waiting++
    if (recent.includes(id)) continue
    if (p < least) { least = p; due = id }
  }
  // too many waiting: no new ones until they are fewer
  const turn = fresh.length > 0 && (due === undefined || (sinceNew >= EVERY && waiting < 30))
  if (turn) return { id: fresh[0], fresh: true }
  if (due !== undefined) return { id: due, fresh: false }
  // only the words just asked are due: one of them
  for (const id of recent) { const c = cards.get(id); if (c && isDue(c, now)) return { id, fresh: false } }
  return undefined
}
