import { TRACE_MAX_POINTS, type Trace } from '@logbook/shared'
import type { RecordedPoint } from './db.ts'
import { distance, type Place } from './view.ts'

/** Metres a point of the finished trace may be off. */
const TOLERANCE = 12
/** Worse positions say more about the rock face above than about the person. */
const MAX_ACCURACY = 60
/** GPS wanders by some metres while a person belays. Shorter moves than this are not real. */
const MIN_MOVE = 15
const PIECE = 250

type TracePoint = Trace['points'][number]

/** Turns recorded positions into a trace. Null when there are too few to draw a line. */
export function buildTrace(recorded: RecordedPoint[], startedAt: number, endedAt: number): Trace | null {
  const kept: RecordedPoint[] = []
  const good = recorded.filter((point) => point.accuracy <= MAX_ACCURACY && point.time >= startedAt)
  good.forEach((point, index) => {
    const last = kept.at(-1)
    const moved = !last || distance(last, point) >= Math.max(MIN_MOVE, point.accuracy)
    const before = good[index - 1]
    // A stay is two points in one place: when the person came and when they were last there.
    if (moved && last && before !== last) kept.push({ ...last, time: before!.time })
    if (moved) kept.push(point)
    else if (index === good.length - 1) kept.push({ ...last, time: point.time })
  })
  if (kept.length < 2) return null

  let simple = simplify(kept, TOLERANCE)
  for (let limit = TOLERANCE * 2; simple.length > TRACE_MAX_POINTS; limit *= 2) simple = simplify(simple, limit)
  const round = (degrees: number) => Math.round(degrees * 1e5) / 1e5
  return {
    startedAt,
    endedAt: Math.max(endedAt, kept.at(-1)!.time),
    points: simple.map(({ lat, lng, time }): TracePoint => [
      round(lat),
      round(lng),
      Math.round((time - startedAt) / 1000),
    ]),
  }
}

/**
 * Douglas-Peucker, but it compares each point with where the line is at that moment. So a rest on a
 * straight path stays in the trace, and the time at every place stays right.
 */
function simplify(points: RecordedPoint[], tolerance: number): RecordedPoint[] {
  const keep = new Set<number>()
  const open: [number, number][] = []
  // In pieces, because the time it takes can grow with the square of the length.
  for (let from = 0; from < points.length - 1; from += PIECE) {
    const to = Math.min(from + PIECE, points.length - 1)
    keep.add(from).add(to)
    open.push([from, to])
  }
  for (let range = open.pop(); range; range = open.pop()) {
    const [from, to] = range
    let worst = tolerance
    let split = -1
    for (let i = from + 1; i < to; i++) {
      const off = distance(points[i]!, between(points[from]!, points[to]!, points[i]!.time))
      if (off > worst) [worst, split] = [off, i]
    }
    if (split < 0) continue
    keep.add(split)
    open.push([from, split], [split, to])
  }
  return points.filter((_, index) => keep.has(index))
}

function between(a: Place & { time: number }, b: Place & { time: number }, time: number): Place {
  const part = b.time > a.time ? Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time))) : 0
  return { lat: a.lat + (b.lat - a.lat) * part, lng: a.lng + (b.lng - a.lng) * part }
}

const pointAt = (trace: Trace, index: number) => {
  const [lat, lng, seconds] = trace.points[index]!
  return { lat, lng, time: trace.startedAt + seconds * 1000 }
}

/** The line walked until a moment, ending exactly where the person was then. */
export function pathUntil(trace: Trace, time: number): Place[] {
  const seconds = (time - trace.startedAt) / 1000
  const next = trace.points.findIndex((point) => point[2] > seconds)
  const whole = trace.points.slice(0, next < 0 ? undefined : Math.max(1, next)).map(([lat, lng]) => ({ lat, lng }))
  if (next > 0) whole.push(between(pointAt(trace, next - 1), pointAt(trace, next), time))
  return whole
}

export const placeAt = (trace: Trace, time: number): Place => pathUntil(trace, time).at(-1)!

export const lengthOf = (trace: Trace): number =>
  trace.points.reduce((sum, _, i) => (i ? sum + distance(pointAt(trace, i - 1), pointAt(trace, i)) : 0), 0)
