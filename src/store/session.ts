// One learner's progress: what was answered, the word cards, what was set, and the count of each day. Kept in
// memory while the app runs, and written after every answer.
import { again, dueCount, first, next, standing, type Standing, type WCard } from '../core/cards.ts'
import { hasKanji } from '../core/ja.ts'
import { isRight, type Markable } from '../core/score.ts'
import type { Index } from '../data/types.ts'
import type { Put, Store } from './db.ts'

/** What is kept of a question: times answered, times right, the last answer and whether it was right (null for a
 * question left out of the marking), when, and whether the first answer was right. */
export type QRec = { n: number; ok: number; last: number[]; right: boolean | null; t: number; first: boolean | null }

/** furi: furigana over every kanji, over the words above the level taken as known, or over none.
 * known: the JLPT level taken as known, with all easier ones: 5 to 1, or 0 for none.
 * en: the English of a question shown once it is answered, always, or never.
 * deck: which words the cards take new ones from. setup: the first choices were made. */
export type Settings = { furi: 'all' | 'level' | 'none'; known: number; en: 'after' | 'always' | 'never'; deck: 'all' | 'wording' | 'terms'; setup: boolean }
export const DEFAULTS: Settings = { furi: 'all', known: 0, en: 'after', deck: 'all', setup: false }

/** A day's count: questions answered and those right, cards gone through and the new ones among them. */
export type Day = { q: number; ok: number; c: number; fresh: number }

/** A run of practice: the questions chosen, how far it has got, what it was chosen by, and how each went
 * (right, wrong, or null where the answer was only shown or the question is not marked). */
export type Run = { ids: string[]; at: number; label: string; res: Record<string, boolean | null> }

/** A mock exam under way. kind: the morning paper, the afternoon one, the compulsory questions, or a short mix.
 * given: the answers so far. flags: questions marked to come back to. limit: the time allowed, in ms. */
export type Mock = { kind: 'A' | 'B' | 'H' | 'S'; exam: number; ids: string[]; given: Record<string, number[]>; flags: string[]; started: number; limit: number; at: number }
/** One that was finished: when, the points of each part, whether it passed, how long it took, and the answers. */
export type MockResult = { at: number; kind: Mock['kind']; exam: number; hisshu: [number, number]; rest: [number, number]; pass: boolean; took: number; ids: string[]; given: Record<string, number[]> }

export type Meta = { created: number; sinceNew: number; backup?: number }
const DAYS_KEPT = 800, MOCKS_KEPT = 30

export function dayOf(now: number): string {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export class Session {
  readonly index: Index
  readonly store: Store
  answers = new Map<string, QRec>()
  cards = new Map<string, WCard>()
  settings: Settings = { ...DEFAULTS }
  days: Record<string, Day> = {}
  /** What is starred, questions and words, by id: when. */
  stars: Record<string, number> = {}
  /** Words never to be asked: marked as known already. */
  hid = new Set<string>()
  notes: Record<string, string> = {}
  run?: Run
  mock?: Mock
  mocks: MockResult[] = []
  meta: Meta
  /** The words just asked, not to be asked straight again. */
  recent: string[] = []
  version = 0
  private listeners = new Set<() => void>()
  readonly rowOf = new Map<string, number>()
  readonly qAt = new Map<string, number>()

  private constructor(index: Index, store: Store, now: number) {
    this.index = index; this.store = store
    this.meta = { created: now, sinceNew: 0 }
    index.vocab.id.forEach((id, i) => this.rowOf.set(id, i))
    index.q.id.forEach((id, i) => this.qAt.set(id, i))
  }

  static async open(index: Index, store: Store, now = Date.now()): Promise<Session> {
    const s = new Session(index, store, now)
    const [answers, cards, kv] = await Promise.all([store.all<QRec>('answers'), store.all<WCard>('cards'), store.all<unknown>('kv')])
    s.answers = answers; s.cards = cards
    const get = <T>(k: string, or: T) => (kv.get(k) as T | undefined) ?? or
    s.settings = { ...DEFAULTS, ...get<Partial<Settings>>('settings', {}) }
    s.days = get('days', {}); s.stars = get('stars', {}); s.notes = get('notes', {})
    s.hid = new Set(get<string[]>('hid', []))
    s.run = get<Run | undefined>('run', undefined); s.mock = get<Mock | undefined>('mock', undefined)
    s.mocks = get('mocks', []); s.meta = { ...s.meta, ...get<Partial<Meta>>('meta', {}) }
    if (!kv.has('meta')) await store.write([{ store: 'kv', key: 'meta', value: s.meta }])
    return s
  }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private changed(puts: Put[]) { this.version++; for (const f of this.listeners) f(); return this.store.write(puts) }
  private kv = (key: string, value: unknown): Put => ({ store: 'kv', key, value })

  private day(now: number): Day {
    const d = dayOf(now)
    const day = this.days[d] ??= { q: 0, ok: 0, c: 0, fresh: 0 }
    const all = Object.keys(this.days)
    if (all.length > DAYS_KEPT) for (const k of all.sort().slice(0, all.length - DAYS_KEPT)) delete this.days[k]
    return day
  }

  // ── questions ──

  /** Records an answer; says whether it was right (undefined: the question is not marked). */
  answer(q: Markable, given: number[], now = Date.now(), count = true): Promise<void> {
    const ok = isRight(q, given)
    const was = this.answers.get(q.id)
    const rec: QRec = { n: (was?.n ?? 0) + 1, ok: (was?.ok ?? 0) + (ok ? 1 : 0), last: given, right: ok ?? null, t: now, first: was ? was.first : ok ?? null }
    this.answers.set(q.id, rec)
    const puts: Put[] = [{ store: 'answers', key: q.id, value: rec }]
    if (count) { const d = this.day(now); d.q++; if (ok) d.ok++; puts.push(this.kv('days', this.days)) }
    return this.changed(puts)
  }

  /** How a question stands: not yet answered, right or wrong the last time, or not marked. */
  standingOf(id: string): 'new' | 'right' | 'wrong' | 'unmarked' {
    const r = this.answers.get(id)
    return !r ? 'new' : r.right === null ? 'unmarked' : r.right ? 'right' : 'wrong'
  }

  setRun(run: Run | undefined) { this.run = run; return this.changed([this.kv('run', run)]) }
  setMock(mock: Mock | undefined) { this.mock = mock; return this.changed([this.kv('mock', mock)]) }
  /** A mock exam finished: its answers go into each question's history, and its result is kept. */
  finishMock(result: MockResult, qs: Markable[], now = Date.now()) {
    const puts: Put[] = []
    const d = this.day(now)
    for (const q of qs) {
      const given = result.given[q.id]
      if (!given?.length) continue
      const ok = isRight(q, given), was = this.answers.get(q.id)
      const rec: QRec = { n: (was?.n ?? 0) + 1, ok: (was?.ok ?? 0) + (ok ? 1 : 0), last: given, right: ok ?? null, t: now, first: was ? was.first : ok ?? null }
      this.answers.set(q.id, rec)
      puts.push({ store: 'answers', key: q.id, value: rec })
      d.q++; if (ok) d.ok++
    }
    this.mocks = [result, ...this.mocks].slice(0, MOCKS_KEPT)
    this.mock = undefined
    return this.changed([...puts, this.kv('days', this.days), this.kv('mocks', this.mocks), this.kv('mock', undefined)])
  }

  // ── words ──

  /** Whether a word is of a level taken as known. */
  knownByLevel(row: number): boolean {
    const l = +this.index.vocab.l[row]
    return this.settings.known > 0 && l >= this.settings.known
  }
  wordStanding(row: number): Standing | 'skipped' {
    const id = this.index.vocab.id[row]
    const c = this.cards.get(id)
    if (c) return standing(c)
    return this.hid.has(id) || this.knownByLevel(row) ? 'skipped' : 'new'
  }
  /** The words not yet met that the cards may bring, in the order they come: the questions' own wording first,
   * then the commonest in the exam. */
  fresh(): string[] {
    const v = this.index.vocab, out: string[] = []
    for (let row = 0; row < v.id.length; row++) {
      const id = v.id[row]
      if (this.cards.has(id) || this.hid.has(id) || this.knownByLevel(row)) continue
      if (this.settings.deck === 'wording' && v.t[row] !== '1') continue
      if (this.settings.deck === 'terms' && v.k[row] !== 'e') continue
      // a word of one or two kana says little by itself
      if (!hasKanji(v.f[row]) && v.f[row].length <= 2 && v.k[row] !== 'e') continue
      out.push(id)
    }
    return out
  }
  nextCard(now = Date.now()) { return next(this.cards, this.fresh(), now, this.recent, this.meta.sinceNew) }
  dueNow(now = Date.now()) { return dueCount(this.cards.values(), now) }

  /** A card answered: known or not. */
  grade(id: string, ok: boolean, now = Date.now()): Promise<void> {
    const was = this.cards.get(id)
    const card = was ? again(was, ok, now) : first(ok, now)
    this.cards.set(id, card)
    this.recent = [id, ...this.recent.filter(x => x !== id)].slice(0, 2)
    const d = this.day(now)
    d.c++; if (!was) d.fresh++
    this.meta.sinceNew = was ? this.meta.sinceNew + 1 : 0
    return this.changed([{ store: 'cards', key: id, value: card }, this.kv('days', this.days), this.kv('meta', this.meta)])
  }
  /** A word marked as known already (never asked), or given back to the cards. */
  hide(id: string, on: boolean) {
    const puts: Put[] = []
    if (on) { this.hid.add(id); if (this.cards.delete(id)) puts.push({ store: 'cards', key: id, value: undefined }) } else this.hid.delete(id)
    return this.changed([...puts, this.kv('hid', [...this.hid])])
  }

  // ── the rest ──

  star(id: string, on: boolean, now = Date.now()) {
    if (on) this.stars[id] = now; else delete this.stars[id]
    return this.changed([this.kv('stars', this.stars)])
  }
  note(id: string, text: string) {
    if (text.trim()) this.notes[id] = text; else delete this.notes[id]
    return this.changed([this.kv('notes', this.notes)])
  }
  set(change: Partial<Settings>) { this.settings = { ...this.settings, ...change }; return this.changed([this.kv('settings', this.settings)]) }
  backedUp(now: number) { this.meta.backup = now; return this.changed([this.kv('meta', this.meta)]) }

  /** Everything forgotten: as on the first day. */
  async reset() {
    await Promise.all([this.store.clear('answers'), this.store.clear('cards'), this.store.clear('kv')])
  }
}
