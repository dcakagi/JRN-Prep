import { expect, test } from 'vitest'
import { isRight, needed, passes, score, type Markable } from './score.ts'

const q = (id: string, section: Markable['section'], answers: number[][], kind: Markable['kind'] = 'one'): Markable => ({ id, section, kind, answers })

test('an answer is right when it is one of those accepted', () => {
  expect(isRight(q('a', 'h', [[2]]), [2])).toBe(true)
  expect(isRight(q('a', 'h', [[2]]), [3])).toBe(false)
  expect(isRight(q('a', 'h', [[2]]), undefined)).toBe(false)
  // several accepted (115A080)
  expect(isRight(q('a', 'i', [[4], [5]]), [5])).toBe(true)
  // two to choose, in any order; one of the two is not enough
  expect(isRight(q('a', 'i', [[1, 4]], 'two'), [4, 1])).toBe(true)
  expect(isRight(q('a', 'i', [[1, 4]], 'two'), [1])).toBe(false)
  // a number: its digits in order
  expect(isRight(q('a', 'i', [[4, 2]], 'calc'), [4, 2])).toBe(true)
  expect(isRight(q('a', 'i', [[4, 2]], 'calc'), [2, 4])).toBe(false)
})

test('a question left out of the marking is neither right nor wrong, and counts for nothing', () => {
  expect(isRight(q('a', 'i', []), [1])).toBeUndefined()
  const s = score([q('a', 'i', []), q('b', 'i', [[1]])], () => [1])
  expect(s).toEqual({ hisshu: [0, 0], rest: [1, 1], right: 1, marked: 1, left: 1 })
})

test('case-based questions count double, compulsory ones apart', () => {
  const qs = [q('h1', 'h', [[1]]), q('h2', 'h', [[1]]), q('i1', 'i', [[1]]), q('j1', 'j', [[1]]), q('j2', 'j', [[2]])]
  const s = score(qs, id => id === 'h2' ? [3] : [1])
  expect(s.hisshu).toEqual([1, 2])
  expect(s.rest).toEqual([3, 5])
})

test('the pass marks of the 115th exam, whole and in part', () => {
  const marks = { hisshu: [40, 50] as [number, number], rest: [166, 249] as [number, number] }
  expect(needed(50, marks.hisshu)).toBe(40)
  expect(needed(249, marks.rest)).toBe(166)
  expect(needed(25, marks.hisshu)).toBe(20)
  expect(passes({ hisshu: [40, 50], rest: [166, 249], right: 0, marked: 0, left: 0 }, marks).all).toBe(true)
  expect(passes({ hisshu: [39, 50], rest: [249, 249], right: 0, marked: 0, left: 0 }, marks)).toMatchObject({ hisshu: false, rest: true, all: false })
  expect(passes({ hisshu: [50, 50], rest: [165, 249], right: 0, marked: 0, left: 0 }, marks).all).toBe(false)
  // a part with no questions does not fail
  expect(passes({ hisshu: [0, 0], rest: [10, 12], right: 0, marked: 0, left: 0 }, marks).all).toBe(true)
})
