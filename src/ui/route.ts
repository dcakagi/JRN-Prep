export const TABS = ['home', 'practice', 'mock', 'cards', 'browse', 'stats', 'settings', 'about'] as const
export type Tab = typeof TABS[number]
/** Where a single question is shown: #q/115A001. It is no tab of its own; Browse is lit for it. */
export type Place = Tab | 'q'

/** The place and what follows it in the hash: `#browse/words` is `browse` with the rest `words`. */
export function route(hash: string): { tab: Place; rest: string } {
  let path = hash.replace(/^#\/?/, '')
  try { path = decodeURIComponent(path) } catch { /* a stray %, taken as written */ }
  const [head, ...rest] = path.split('/')
  const tab = head === 'q' || (TABS as readonly string[]).includes(head) ? head as Place : 'home'
  return { tab, rest: rest.join('/') }
}
