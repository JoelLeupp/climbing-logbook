import { expect, it } from 'vitest'
import { GRADES, gradeRank, gradeTier } from '../index.ts'

it('orders the scale and puts climbs without a grade last', () => {
  expect([GRADES[0], GRADES.at(-1), GRADES.length]).toEqual(['4a', '9c+', 36])
  expect(['7a', '6c+', '7a+', null].sort((a, b) => gradeRank(b) - gradeRank(a))).toEqual(['7a+', '7a', '6c+', null])
})

it('gives every grade one of seven colours', () => {
  expect(['4a', '5a+', '5b', '6b', '6b+', '7a', '7b+', '8a', '9c+', null].map(gradeTier)).toEqual([
    1, 1, 2, 3, 4, 5, 6, 7, 7, 0,
  ])
  expect(GRADES.every((grade) => gradeTier(grade) > 0)).toBe(true)
})
