import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { Session } from '../store/session.ts'

/** What every screen has at hand: the learner's progress, and a way to show a word. */
export type Ctx = { s: Session; openWord: (row: number) => void }
export const AppCtx = createContext<Ctx | undefined>(undefined)
export function useApp(): Ctx {
  const c = useContext(AppCtx)
  if (!c) throw new Error('no session')
  return c
}
/** Shows a session, and shows it again whenever it changes. */
export const useSession = (s: Session) => useSyncExternalStore(s.subscribe, () => s.version)

/** Something read once it is asked for: undefined until it is there, an Error if it cannot be read. */
export function useLoaded<T>(load: () => Promise<T>, key: string): T | Error | undefined {
  const [got, setGot] = useState<{ key: string; value: T | Error }>()
  useEffect(() => {
    let live = true
    load().then(value => { if (live) setGot({ key, value }) }, e => { if (live) setGot({ key, value: e instanceof Error ? e : new Error(String(e)) }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return got?.key === key ? got.value : undefined
}

/** The time now, told again every `ms`. */
export function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}
