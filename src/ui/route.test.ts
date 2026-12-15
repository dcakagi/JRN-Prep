import { expect, test } from 'vitest'
import { route } from './route.ts'

test('the hash says where', () => {
  expect(route('')).toEqual({ tab: 'home', rest: '' })
  expect(route('#practice')).toEqual({ tab: 'practice', rest: '' })
  expect(route('#browse/words')).toEqual({ tab: 'browse', rest: 'words' })
  expect(route('#q/115A001')).toEqual({ tab: 'q', rest: '115A001' })
  expect(route('#mock/result/0')).toEqual({ tab: 'mock', rest: 'result/0' })
  expect(route('#nowhere/x')).toEqual({ tab: 'home', rest: 'x' })
  expect(route('#%E0')).toEqual({ tab: 'home', rest: '' })
})
