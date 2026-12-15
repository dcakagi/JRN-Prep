// Words for what the app shows.
import { SECTION_NAME, SUBJECTS, type Section, type Subject } from '../data/types.ts'

export const levelName = (l: number) => l ? `N${l}` : 'no level'
/** 115A005 as words: 第115回 午前 5. A scenario (115A091s) by its first question. */
export function questionName(id: string): string {
  return `第${id.slice(0, 3)}回 ${id[3] === 'A' ? '午前' : '午後'} ${+id.slice(4, 7)}`
}
export const shortName = (id: string) => `${id[3] === 'A' ? '午前' : '午後'}${+id.slice(4, 7)}`
export const sectionName = (sec: string) => SECTION_NAME[sec as Section]
export const subjectName = (sub: string) => SUBJECTS[sub as Subject] as readonly [string, string] | undefined

/** A stretch of time in words: 2 h 40 min, 34 min, 50 s. */
export function span(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60)
  if (h) return `${h} h ${m} min`
  if (m) return `${m} min`
  return `${sec} s`
}
/** A countdown: 2:39:05, 12:07. */
export function clock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}
/** A wait in words: "in a few minutes", "in about 3 hours", "in about 9 days". */
export function wait(ms: number): string {
  const days = ms / 86_400_000
  const about = (n: number, unit: string) => `in about ${Math.round(n)} ${unit}${Math.round(n) === 1 ? '' : 's'}`
  if (days <= 0) return 'now'
  if (days < 20 / 1440) return 'in a few minutes'
  if (days < 1 / 24) return `in about ${Math.round(days * 144) * 10} minutes`
  if (days < 1) return about(days * 24, 'hour')
  if (days < 60) return about(days, 'day')
  return about(days / 30.4, 'month')
}
export const percent = (n: number, of: number) => of ? `${Math.round(100 * n / of)}%` : '–'

/** JMdict's part-of-speech tags in words. */
export const POS_WORDS: Record<string, string> = {
  n: 'noun', pn: 'pronoun', vs: 'する verb', 'vs-i': 'する verb', 'vs-s': 'する verb', vt: 'transitive', vi: 'intransitive',
  v1: 'ichidan verb', 'v1-s': 'ichidan verb', vk: 'verb (来る)', vz: 'ichidan verb (ずる)', 'adj-i': 'い-adjective', 'adj-ix': 'い-adjective',
  'adj-na': 'な-adjective', 'adj-no': 'の-adjective', 'adj-pn': 'pre-noun adjectival', 'adj-t': 'たる-adjective', 'adj-f': 'noun as adjective',
  adv: 'adverb', 'adv-to': 'adverb with と', exp: 'expression', prt: 'particle', conj: 'conjunction', int: 'interjection',
  suf: 'suffix', pref: 'prefix', 'n-suf': 'noun suffix', 'n-pref': 'noun prefix', ctr: 'counter', num: 'numeral', aux: 'auxiliary',
  'aux-v': 'auxiliary verb', 'aux-adj': 'auxiliary adjective', cop: 'copula', unc: '',
}
