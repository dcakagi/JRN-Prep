import { expect, test } from 'vitest'
import { build, parse, plain } from './rich.ts'

test('furigana, a reading for each character or one for all', () => {
  const p = parse('[居宅|きょ|たく]サービスと[大人|おとな]の[日|に][本|ほん]')
  expect(p.text).toBe('居宅サービスと大人の日本')
  expect(p.ruby).toEqual([{ at: 0, len: 1, rt: 'きょ' }, { at: 1, len: 1, rt: 'たく' }, { at: 7, len: 2, rt: 'おとな' }, { at: 10, len: 1, rt: 'に' }, { at: 11, len: 1, rt: 'ほん' }])
})

test('English under a term, and a figure', () => {
  const p = parse('{[廃用|はい|よう][症候群|しょう|こう|ぐん]|disuse syndrome}の{#0}\n[説明|せつ|めい]')
  expect(p.text).toBe('廃用症候群の\n説明')
  expect(p.gloss).toEqual([{ at: 0, len: 5, en: 'disuse syndrome' }])
  expect(p.figs).toEqual([{ at: 6, n: 0 }])
})

test('building and parsing are each other\'s inverse', () => {
  for (const s of [
    '{[廃用症候群|はい|よう|しょう|こう|ぐん]|disuse syndrome}の[説明|せつ|めい]で[適切|てき|せつ]なのはどれか。',
    '[腹部|ふく|ぶ]の[図|ず]を[示|しめ]す。{#0}\n{[胆囊炎|たん|のう|えん]|cholecystitis}でみられる',
    '1．{Down〈ダウン〉[症候群|しょう|こう|ぐん]|Down syndrome}',
    '[大人|おとな]と[子|こ]ども',
    'ただの文。',
  ]) expect(build(parse(s))).toBe(s)
  expect(plain('[大人|おとな]と[子|こ]ども')).toBe('大人と子ども')
})

test('a mark in the text itself is refused', () => {
  expect(() => build({ text: 'a|b', ruby: [], gloss: [], figs: [] })).toThrow()
})
