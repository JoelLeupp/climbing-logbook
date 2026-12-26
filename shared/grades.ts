/** The French / Fontainebleau scale from 4a to 9c+, easiest first. Routes and boulders share it. */
export const GRADES = [4, 5, 6, 7, 8, 9].flatMap((number) =>
  ['a', 'a+', 'b', 'b+', 'c', 'c+'].map((letter) => `${number}${letter}`),
)

const order = new Map(GRADES.map((grade, index) => [grade, index]))

/** Position on the scale. Climbs without a grade rank below every graded one. */
export function gradeRank(grade: string | null | undefined): number {
  return grade ? (order.get(grade) ?? -1) : -1
}

/** Seven colour bands. The label is always shown too, so colour is never the only signal. */
export const GRADE_TIERS = [
  { tier: 1, from: '4a', to: '5a+' },
  { tier: 2, from: '5b', to: '5c+' },
  { tier: 3, from: '6a', to: '6b' },
  { tier: 4, from: '6b+', to: '6c+' },
  { tier: 5, from: '7a', to: '7b' },
  { tier: 6, from: '7b+', to: '7c+' },
  { tier: 7, from: '8a', to: '9c+' },
] as const

/** 1 to 7, or 0 for a climb without a grade. */
export function gradeTier(grade: string | null | undefined): number {
  const rank = gradeRank(grade)
  if (rank < 0) return 0
  return GRADE_TIERS.find((band) => rank <= gradeRank(band.to))?.tier ?? 0
}
