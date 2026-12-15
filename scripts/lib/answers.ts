// The official answer key (正答値表) and the notices about questions left out of the marking.
import { lines, type Page } from './pdf.ts'

/** For each question (A001 … B120) what the key prints: no entry where a question was left out of the marking,
 * one where there is one answer, more where any of several is marked right. An entry is as printed: "3", or "14"
 * for a question with two answers or two digits. */
export function parseKey(pages: Page[]): Map<string, string[]> {
  const key = new Map<string, string[]>()
  for (const p of pages) for (const l of lines(p.runs)) {
    let id: string | undefined
    for (const r of l.runs) {
      const s = r.str.trim()
      if (!s) continue
      if (/^[AB]\d{3}$/.test(s)) { id = s; if (key.has(id)) throw new Error(`the key has ${id} twice`); key.set(id, []) }
      else if (id && /^\d+$/.test(s)) key.get(id)!.push(s)
    }
  }
  return key
}

export type Notice = { paper: 'A' | 'B'; no: number; handling: string; reason: string }

const narrow = (s: string) => s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))

/** A notice (別紙): which question, how it is marked, and why. */
export function parseNotice(pages: Page[]): Notice {
  const text = pages.flatMap(p => lines(p.runs).map(l => narrow(l.runs.map(r => r.str).join('').replace(/\s+/g, ''))))
  const which = text.map(t => /^(午前|午後)第(\d+)問$/.exec(t)).find(Boolean)
  const after = (head: string) => { const i = text.indexOf(head); return i >= 0 ? text[i + 1] : undefined }
  const handling = after('採点上の取扱い'), reason = after('理由')
  if (!which || !handling || !reason) throw new Error(`a notice cannot be read: ${text.join(' / ')}`)
  return { paper: which[1] === '午前' ? 'A' : 'B', no: +which[2], handling, reason }
}
