import { byTime, toMoment, type Moment } from './journey.ts'
import { distance, placeOf, type ClimbItem, type Place } from './view.ts'

/** A place on the web, with everything the person climbed there in the order they did it. */
export interface Knot {
  place: Place
  moments: Moment[]
}
/** Between two places that were climbed at one after the other. */
export interface Strand {
  from: Place
  to: Place
  /** How often, in both directions. */
  times: number
}

/** Metres. Climbs next to each other share a knot, otherwise nobody could read the labels. */
export const SAME_SPOT = 40

/** Connects what a person climbed in the order they did it: area by area, or spot by spot inside one. */
export function webOf(climbs: ClimbItem[], userId: string, by: 'area' | 'spot'): { knots: Knot[]; strands: Strand[] } {
  const moments = climbs
    .flatMap((climb) => climb.logs.map((log) => ({ climb, log })))
    .filter(({ log }) => log.createdBy === userId && log.status !== 'todo')
    .map(toMoment)
    .sort((a, b) => a.log.date.localeCompare(b.log.date) || byTime(a, b))

  const knots: Knot[] = []
  const strands = new Map<string, Strand>()
  let last = -1
  for (const moment of moments) {
    const place = by === 'area' ? moment.climb.area : placeOf(moment.climb)
    let index = knots.findIndex((knot) => (by === 'area' ? knot.place === place : distance(knot.place, place) <= SAME_SPOT))
    if (index < 0) index = knots.push({ place, moments: [] }) - 1
    knots[index]!.moments.push(moment)
    if (last >= 0 && last !== index) {
      const key = [last, index].sort((a, b) => a - b).join(' ')
      const strand = strands.get(key) ?? { from: knots[last]!.place, to: knots[index]!.place, times: 0 }
      strand.times++
      strands.set(key, strand)
    }
    last = index
  }
  return { knots, strands: [...strands.values()] }
}
