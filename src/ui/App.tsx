import { useCallback, useEffect, useMemo, useState } from 'react'
import { APP } from '../config.ts'
import { loadIndex } from '../data/load.ts'
import { applyUpdate } from '../pwa/update.ts'
import { openStore } from '../store/db.ts'
import { Session } from '../store/session.ts'
import { About } from './About.tsx'
import { Browse } from './Browse.tsx'
import { Cards } from './Cards.tsx'
import { AppCtx, type Ctx } from './ctx.ts'
import { Home } from './Home.tsx'
import { Mock } from './Mock.tsx'
import { One, Practice } from './Practice.tsx'
import { TABS, route, type Place } from './route.ts'
import { Settings } from './Settings.tsx'
import { Stats } from './Stats.tsx'
import { WordSheet } from './WordSheet.tsx'

function Screen({ tab, rest }: { tab: Place; rest: string }) {
  if (tab === 'practice') return <Practice />
  if (tab === 'q') return <One id={rest} />
  if (tab === 'mock') return <Mock rest={rest} />
  if (tab === 'cards') return <Cards />
  if (tab === 'browse') return <Browse rest={rest} />
  if (tab === 'stats') return <Stats />
  if (tab === 'settings') return <Settings />
  if (tab === 'about') return <About />
  return <Home />
}

export default function App() {
  const [at, setAt] = useState(() => route(location.hash))
  const [session, setSession] = useState<Session>()
  const [failed, setFailed] = useState<string>()
  const [word, setWord] = useState<number>()
  useEffect(() => {
    const on = () => { applyUpdate(); setWord(undefined); setAt(route(location.hash)) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  useEffect(() => {
    let live = true
    Promise.all([loadIndex(), openStore()])
      .then(([index, store]) => Session.open(index, store))
      .then(s => { if (live) setSession(s) }, e => { if (live) setFailed(String((e as Error).message ?? e)) })
    return () => { live = false }
  }, [])
  const openWord = useCallback((row: number) => setWord(row), [])
  const ctx = useMemo<Ctx | undefined>(() => session && { s: session, openWord }, [session, openWord])
  const lit = at.tab === 'q' ? 'browse' : at.tab

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#home">{APP}</a>
        <nav aria-label="Sections">
          {TABS.filter(t => t !== 'home').map(t => <a key={t} href={`#${t}`} aria-current={lit === t ? 'page' : undefined}>{t}</a>)}
        </nav>
      </header>
      <main>
        {ctx ? <AppCtx.Provider value={ctx}>
          <Screen tab={at.tab} rest={at.rest} />
          {word !== undefined && <WordSheet row={word} onClose={() => setWord(undefined)} />}
        </AppCtx.Provider>
          : failed ? <section className="panel"><h1>Could not start</h1><p className="verdict bad">{failed}</p><p className="muted">Reload the page. If you are offline and have not opened the app on this device before, connect once so it can keep its data.</p></section>
          : <section className="panel"><p className="muted">Loading…</p></section>}
      </main>
    </div>
  )
}
