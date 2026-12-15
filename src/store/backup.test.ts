import { expect, test } from 'vitest'
import type { Index } from '../data/types.ts'
import { exportBackup, importBackup, parseBackup } from './backup.ts'
import { memoryStore } from './db.ts'
import { Session } from './session.ts'

const index = {
  v: 1, built: 'test', exams: [],
  q: { id: ['115A001', '115A002', '115A003'], sec: 'hhh', kind: 'ooo', sub: ['', '', ''] },
  vocab: { id: ['1', '2'], f: ['看護', '患者'], r: ['かんご', 'かんじゃ'], g: ['nursing', 'patient'], l: '00', n: [3, 2], k: 'jj', t: '00' },
} as unknown as Index
const q = (id: string, a: number) => ({ id, section: 'h' as const, kind: 'one' as const, answers: [[a]] })
const t0 = 1_800_000_000_000

test('a backup brings back everything, through a file', async () => {
  const s = await Session.open(index, memoryStore(), t0)
  await s.answer(q('115A001', 2), [2], t0)
  await s.answer(q('115A002', 3), [1], t0 + 1000)
  await s.grade('1', true, t0)
  await s.star('115A002', true, t0)
  await s.note('115A001', 'remember 9,600万')
  await s.set({ known: 3, furi: 'level', setup: true })
  const text = JSON.stringify(exportBackup(s, t0 + 5000))

  const fresh = memoryStore()
  const other = await Session.open(index, fresh, t0)
  await importBackup(other, fresh, parseBackup(text), 'replace')
  const back = await Session.open(index, fresh, t0)
  expect(back.standingOf('115A001')).toBe('right')
  expect(back.standingOf('115A002')).toBe('wrong')
  expect(back.cards.get('1')?.n).toBe(1)
  expect(back.stars['115A002']).toBe(t0)
  expect(back.notes['115A001']).toBe('remember 9,600万')
  expect(back.settings).toMatchObject({ known: 3, furi: 'level', setup: true })
})

test('putting two devices together keeps the newer of each record, and both sets of stars', async () => {
  const phone = await Session.open(index, memoryStore(), t0)
  await phone.answer(q('115A001', 2), [1], t0)           // wrong, early
  await phone.answer(q('115A003', 1), [1], t0 + 9000)    // only on the phone
  await phone.star('115A003', true, t0)
  const file = parseBackup(JSON.stringify(exportBackup(phone, t0 + 10_000)))

  const store = memoryStore()
  const laptop = await Session.open(index, store, t0)
  await laptop.answer(q('115A001', 2), [2], t0 + 5000)   // right, later: kept
  await laptop.star('115A002', true, t0)
  const r = await importBackup(laptop, store, file, 'merge')
  expect(r.had).toBe(2)
  const both = await Session.open(index, store, t0)
  expect(both.standingOf('115A001')).toBe('right')
  expect(both.standingOf('115A003')).toBe('right')
  expect(Object.keys(both.stars).sort()).toEqual(['115A002', '115A003'])
})

test('a file that is not a backup is refused with a reason', () => {
  expect(() => parseBackup('hello')).toThrow(/not JSON/)
  expect(() => parseBackup('{"app":"other"}')).toThrow(/not a JRN Prep backup/)
  expect(() => parseBackup('{"app":"jrn-prep","v":2}')).toThrow(/newer version/)
  expect(() => parseBackup('{"app":"jrn-prep","v":1,"answers":{"x":{"n":"a"}},"cards":{}}')).toThrow(/damaged/)
})
