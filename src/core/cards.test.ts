import { expect, test } from 'vitest'
import { again, first, next, standing, type WCard } from './cards.ts'
import { DAY, MIN } from './srs.ts'

const now = 1_800_000_000_000

test('a word missed comes back within minutes, a word known within days', () => {
  const missed = first(false, now), known = first(true, now)
  expect(standing(missed)).toBe('learning')
  expect(standing(known)).toBe('known')
  const cards = new Map<string, WCard>([['a', missed], ['b', known]])
  expect(next(cards, [], now + 5 * MIN, [], 0)).toEqual({ id: 'a', fresh: false })
  expect(next(new Map([['b', known]]), [], now + 5 * MIN, [], 0)).toBeUndefined()
  expect(next(new Map([['b', known]]), [], now + 2 * DAY, [], 0)).toEqual({ id: 'b', fresh: false })
})

test('recalled after a wait, a memory grows; missed, it falls back', () => {
  let c = first(false, now)
  c = again(c, true, now + 20 * MIN)
  expect(c.m.s).toBeGreaterThan(1)
  expect(standing(c)).toBe('known')
  const fallen = again(c, false, now + 3 * DAY)
  expect(standing(fallen)).toBe('learning')
  expect(fallen.l).toBe(2)
})

test('new words come when nothing is due, and now and then when something is', () => {
  const cards = new Map<string, WCard>([['a', first(false, now)]])
  const later = now + 10 * MIN
  expect(next(new Map(), ['x', 'y'], later, [], 0)).toEqual({ id: 'x', fresh: true })
  expect(next(cards, ['x'], later, [], 0)).toEqual({ id: 'a', fresh: false })
  expect(next(cards, ['x'], later, [], 6)).toEqual({ id: 'x', fresh: true })
  // the word just asked is not asked straight again while there is something else
  expect(next(cards, ['x'], later, ['a'], 0)).toEqual({ id: 'x', fresh: true })
  expect(next(cards, [], later, ['a'], 0)).toEqual({ id: 'a', fresh: false })
})
