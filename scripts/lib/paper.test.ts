// The parser on the real papers. They are downloaded by `npm run data` into data/raw, which is not committed:
// where they are not there (as in CI), these tests are skipped and data.test.ts checks what was built from them.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parseKey, parseNotice } from './answers.ts'
import { termLength } from './official.ts'
import { parsePaper } from './paper.ts'
import { readPdf } from './pdf.ts'

const raw = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/raw/115')
const file = (name: string) => path.join(raw, name)
const have = existsSync(file('tp260424-05a_01.pdf'))

test('a term the English stands under ends at the first hiragana or punctuation', () => {
  expect(termLength('脳梗塞による片麻痺', 0)).toBe(3)
  expect(termLength('Down〈ダウン〉症候群の原因', 0)).toBe(12)
  expect(termLength('深部静脈血栓症〈DVT〉の危険因子', 0)).toBe(12)
  expect(termLength('マズロー, A. H.の基本的欲求', 0)).toBe(11)
})

describe.skipIf(!have)('the 115th exam papers', () => {
  test('the answer key: 240 entries, one left out, one with two answers', async () => {
    const key = parseKey(await readPdf(file('tp260424-05seitou.pdf')))
    expect(key.size).toBe(240)
    expect(key.get('A001')).toEqual(['2'])
    expect(key.get('A032')).toEqual([])
    expect(key.get('A080')).toEqual(['4', '5'])
    expect(key.get('A090')).toEqual(['42'])
    expect(key.get('B115')).toEqual(['1'])
  })
  test('the notices', async () => {
    expect(parseNotice(await readPdf(file('kangoshi_am32.pdf')))).toMatchObject({ paper: 'A', no: 32, handling: '採点対象から除外する。' })
    expect(parseNotice(await readPdf(file('kangoshi_am80.pdf')))).toMatchObject({ paper: 'A', no: 80, handling: '複数の選択肢を正解として採点する。' })
  })
  test('the morning paper: questions, options, kinds, cases, English, furigana', async () => {
    const p = parsePaper(await readPdf(file('tp260424-05b_01.pdf')), { ruby: true })
    expect(p.notes).toEqual([])
    expect(p.questions).toHaveLength(120)
    expect(p.scenarios).toHaveLength(10)
    const q = (no: number) => p.questions[no - 1]
    expect(q(1).stem.text).toBe('令和5年（2023年）推計による日本の将来推計人口で、令和42年（2060年）の将来推計人口に最も近いのはどれか。')
    expect(q(1).options.map(o => o.text)).toEqual(['6,600万人', '9,600万人', '1億600万人', '1億2,600万人'])
    expect(q(7).stem.gloss).toEqual([{ at: 0, en: 'Down syndrome' }])
    expect(q(89).kind).toBe('two')
    expect(q(90)).toMatchObject({ kind: 'calc', calc: '①② 滴/分', options: [] })
    expect(q(16).pictured).toBe(true)
    expect(q(31).options[3].text).toContain(' ── 市町村への通報義務')
    expect(q(13).stem.figs).toHaveLength(1)
    expect(q(100).scenario).toBe(3)
    const r = q(1).stem.ruby.find(x => q(1).stem.text.slice(x.at, x.at + x.len) === '推')
    expect(r?.rt).toBe('すい')
  })
  test('the two editions agree', async () => {
    const a = parsePaper(await readPdf(file('tp260424-05c_01.pdf')))
    const b = parsePaper(await readPdf(file('tp260424-05d_01.pdf')), { ruby: true })
    expect(a.questions.map(q => [q.stem.text, ...q.options.map(o => o.text)])).toEqual(b.questions.map(q => [q.stem.text, ...q.options.map(o => o.text)]))
  })
})
