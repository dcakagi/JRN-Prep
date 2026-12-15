import { useRef, useState } from 'react'
import { exportBackup, importBackup, parseBackup, type Backup } from '../store/backup.ts'
import type { Settings as Set } from '../store/session.ts'
import { useApp, useSession } from './ctx.ts'
import { applyTheme, loadTheme, type Theme } from './theme.ts'

export const LEVELS: [value: number, label: string][] = [
  [0, 'None: every word is new to me'], [5, 'N5 words'], [4, 'N5 and N4 words'], [3, 'N5 to N3 words'], [2, 'N5 to N2 words'], [1, 'N5 to N1 words'],
]

/** The choices about reading help: asked on the first day, and found again in Settings. */
export function ReadingChoices() {
  const { s } = useApp()
  const set = s.settings
  return (
    <div className="form">
      <label>Words I already know
        <select value={set.known} onChange={e => void s.set({ known: +e.target.value })}>
          {LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <span className="small muted">By JLPT level. These words are not made into cards. No list is official: levels are community estimates.</span>
      </label>
      <label>Furigana
        <select value={set.furi} onChange={e => void s.set({ furi: e.target.value as Set['furi'] })}>
          <option value="all">Over every kanji (the exam's ルビ付き edition)</option>
          <option value="level">Only over words above the level I know</option>
          <option value="none">None (the exam's standard edition)</option>
        </select>
      </label>
      <label>English of a question
        <select value={set.en} onChange={e => void s.set({ en: e.target.value as Set['en'] })}>
          <option value="after">After I answer</option>
          <option value="always">Always</option>
          <option value="never">Only when I ask for it</option>
        </select>
      </label>
    </div>
  )
}

export function Settings() {
  const { s } = useApp()
  useSession(s)
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [said, setSaid] = useState<{ text: string; bad?: boolean }>()
  const [held, setHeld] = useState<Backup>()
  const file = useRef<HTMLInputElement>(null)

  const save = () => {
    const now = Date.now()
    const blob = new Blob([JSON.stringify(exportBackup(s, now))], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `jrn-prep-${new Date(now).toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    void s.backedUp(now)
    setSaid({ text: `Saved ${s.answers.size} answered questions and ${s.cards.size} cards to your downloads.` })
  }
  const read = async (f: File | undefined) => {
    if (!f) return
    try { setHeld(parseBackup(await f.text())); setSaid(undefined) } catch (e) { setHeld(undefined); setSaid({ text: (e as Error).message, bad: true }) }
    if (file.current) file.current.value = ''
  }
  const take = async (how: 'replace' | 'merge') => {
    if (!held) return
    if (how === 'replace' && !confirm('Replace everything on this device with the backup?')) return
    await importBackup(s, s.store, held, how)
    location.reload()
  }
  return (
    <section className="panel">
      <h1>Settings</h1>
      <h2>Reading help</h2>
      <ReadingChoices />
      <h2>Look</h2>
      <div className="form">
        <label>Theme
          <select value={theme} onChange={e => { const t = e.target.value as Theme; setTheme(t); applyTheme(t) }}>
            <option value="system">As the device</option><option value="light">Light</option><option value="dark">Dark</option>
          </select>
        </label>
      </div>
      <h2>Your progress</h2>
      <p>Progress is kept in this browser only{s.store.lasting ? '' : ' (and this browser is not keeping it: private browsing?)'}. Save it to a file to keep a copy, or to carry it to another device.</p>
      <p className="small muted">{s.answers.size} questions answered, {s.cards.size} word cards{s.meta.backup ? `. Last saved ${new Date(s.meta.backup).toLocaleDateString()}` : '. Never saved to a file'}.</p>
      <div className="buttons">
        <button onClick={save}>Save to a file</button>
        <button onClick={() => file.current?.click()}>Open a saved file…</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => void read(e.target.files?.[0])} />
      </div>
      {held && (
        <div className="resume">
          <p>The file is from {new Date(held.at).toLocaleString()}: {Object.keys(held.answers).length} answered questions, {Object.keys(held.cards).length} cards.</p>
          <div className="buttons">
            <button className="go" onClick={() => void take('merge')}>Put it together with this device</button>
            <button onClick={() => void take('replace')}>Replace this device with it</button>
            <button className="linkish" onClick={() => setHeld(undefined)}>Cancel</button>
          </div>
          <p className="small muted">Together: of each question and each card, the one touched more recently is kept.</p>
        </div>
      )}
      {said && <p className={`verdict ${said.bad ? 'bad' : 'good'}`}>{said.text}</p>}
      <h2>Start over</h2>
      <div className="buttons">
        <button className="danger" onClick={() => { if (confirm('Forget all answers, cards, stars and notes on this device? This cannot be undone.')) void s.reset().then(() => location.reload()) }}>Forget everything on this device</button>
      </div>
    </section>
  )
}
