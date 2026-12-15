// Progress as one file: to keep a copy, and to carry it between a phone and a computer. Nothing is sent anywhere.
// The pattern is JLPT Prep's (https://github.com/dcakagi/JLPT-Prep), MIT.
import type { WCard } from '../core/cards.ts'
import type { Put, Store } from './db.ts'
import type { Day, Meta, MockResult, QRec, Session, Settings } from './session.ts'

export type Backup = {
  app: 'jrn-prep'; v: 1; at: number
  answers: Record<string, QRec>
  cards: Record<string, WCard>
  settings: Settings
  days: Record<string, Day>
  stars: Record<string, number>
  notes: Record<string, string>
  hid: string[]
  mocks: MockResult[]
  meta: Meta
}

export function exportBackup(s: Session, now: number): Backup {
  return {
    app: 'jrn-prep', v: 1, at: now,
    answers: Object.fromEntries(s.answers), cards: Object.fromEntries(s.cards),
    settings: s.settings, days: s.days, stars: s.stars, notes: s.notes, hid: [...s.hid], mocks: s.mocks,
    meta: { ...s.meta, backup: now },
  }
}

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const isRec = (r: unknown): r is QRec => !!r && typeof r === 'object' && num((r as QRec).n) && num((r as QRec).ok) && num((r as QRec).t) && Array.isArray((r as QRec).last)
const isCard = (c: unknown): c is WCard => !!c && typeof c === 'object' && !!(c as WCard).m && num((c as WCard).m.s) && (c as WCard).m.s > 0 && num((c as WCard).m.t) && num((c as WCard).n)

/** A backup file's text as a backup, or an error that says what is wrong with it. */
export function parseBackup(text: string): Backup {
  let b: Backup
  try { b = JSON.parse(text) as Backup } catch { throw new Error('This is not a backup file: it is not JSON.') }
  if (!b || b.app !== 'jrn-prep') throw new Error('This file is not a JRN Prep backup.')
  if (b.v !== 1) throw new Error(`This backup is from a newer version of the app (format ${b.v}). Update the app, then import it.`)
  if (!b.answers || typeof b.answers !== 'object' || !b.cards || typeof b.cards !== 'object') throw new Error('This backup has no progress in it.')
  for (const [id, r] of Object.entries(b.answers)) if (!isRec(r)) throw new Error(`This backup is damaged: the record of ${id} cannot be read.`)
  for (const [id, c] of Object.entries(b.cards)) if (!isCard(c)) throw new Error(`This backup is damaged: the card ${id} cannot be read.`)
  return b
}

/** Writes a backup into the store. replace: this device's progress is dropped for the backup's. merge: of each
 * question and each card the one touched more recently is kept, of each day the fuller count; stars, notes and
 * the words marked as known of both are kept; mock exams of both, by when they were taken; what was set on this
 * device stays. Returns how many records the backup had and how many were taken.
 * The session in memory is stale afterwards: open it again. */
export async function importBackup(s: Session, store: Store, b: Backup, how: 'replace' | 'merge'): Promise<{ had: number; taken: number }> {
  const puts: Put[] = []
  let taken = 0
  const had = Object.keys(b.answers).length + Object.keys(b.cards).length
  if (how === 'replace') {
    await Promise.all([store.clear('answers'), store.clear('cards'), store.clear('kv')])
    for (const [id, r] of Object.entries(b.answers)) puts.push({ store: 'answers', key: id, value: r })
    for (const [id, c] of Object.entries(b.cards)) puts.push({ store: 'cards', key: id, value: c })
    taken = had
    puts.push(
      { store: 'kv', key: 'settings', value: b.settings }, { store: 'kv', key: 'days', value: b.days ?? {} },
      { store: 'kv', key: 'stars', value: b.stars ?? {} }, { store: 'kv', key: 'notes', value: b.notes ?? {} },
      { store: 'kv', key: 'hid', value: b.hid ?? [] }, { store: 'kv', key: 'mocks', value: b.mocks ?? [] },
      { store: 'kv', key: 'meta', value: b.meta },
    )
  } else {
    for (const [id, r] of Object.entries(b.answers)) { const mine = s.answers.get(id); if (!mine || r.t > mine.t) { puts.push({ store: 'answers', key: id, value: r }); taken++ } }
    for (const [id, c] of Object.entries(b.cards)) { const mine = s.cards.get(id); if (!mine || c.m.t > mine.m.t) { puts.push({ store: 'cards', key: id, value: c }); taken++ } }
    const days = { ...s.days }
    for (const [d, x] of Object.entries(b.days ?? {})) { const mine = days[d]; if (!mine || x.q + x.c > mine.q + mine.c) days[d] = x }
    const stars = { ...(b.stars ?? {}), ...s.stars }
    const notes = { ...(b.notes ?? {}), ...s.notes }
    const hid = [...new Set([...(b.hid ?? []), ...s.hid])]
    const seen = new Set(s.mocks.map(m => m.at))
    const mocks = [...s.mocks, ...(b.mocks ?? []).filter(m => !seen.has(m.at))].sort((x, y) => y.at - x.at).slice(0, 30)
    puts.push(
      { store: 'kv', key: 'days', value: days }, { store: 'kv', key: 'stars', value: stars }, { store: 'kv', key: 'notes', value: notes },
      { store: 'kv', key: 'hid', value: hid }, { store: 'kv', key: 'mocks', value: mocks },
      { store: 'kv', key: 'meta', value: { ...s.meta, created: Math.min(s.meta.created, b.meta?.created ?? s.meta.created) } },
    )
  }
  await store.write(puts)
  return { had, taken }
}
