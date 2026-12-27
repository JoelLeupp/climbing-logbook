import { traceSchema, type DataByType, type Entity, type EntityType, type LogStatus, type Trace } from '@logbook/shared'
import { expect, it } from 'vitest'
import { localTime, timeOf } from '../src/lib/day.ts'
import type { RecordedPoint } from '../src/lib/db.ts'
import { frameAt, placeOfMoment, scenesOf, spotsOf, momentsOn, stopsOf, totalsAt } from '../src/lib/journey.ts'
import { buildTrace, pathUntil, placeAt } from '../src/lib/trace.ts'
import { markersOf } from '../src/lib/spots.ts'
import { buildView, distance } from '../src/lib/view.ts'
import { yearOf } from '../src/lib/year.ts'

const at = (time: string) => new Date(`2026-08-01T${time}`).getTime()
const entity = <T extends EntityType>(type: T, id: string, data: Partial<DataByType[T]>, createdAt = 1, by = 'me'): Entity => ({
  id,
  type,
  data: data as DataByType[T],
  createdBy: by,
  updatedBy: by,
  createdAt,
  updatedAt: createdAt,
  deleted: false,
})
const log = (climbId: string, status: LogStatus, date: string, extra: { time?: string | null; at?: number; by?: string } = {}) =>
  entity('log', `${climbId}-${date}-${status}-${extra.by ?? 'me'}`, { climbId, status, date, time: extra.time, attempts: 1, notes: '' }, extra.at, extra.by)
const climb = (id: string, sectorId: string, extra = {}) =>
  entity('climb', id, { sectorId, name: id, grade: '6a', kind: 'route', tags: [], lat: null, lng: null, ...extra })

const crag = { lat: 46.5, lng: 9.4 }
const base = [
  entity('area', 'wood', { name: 'Wood', ...crag }),
  entity('sector', 'w', { areaId: 'wood', name: 'W', lat: null, lng: null }),
  entity('area', 'ceuse', { name: 'Céüse', lat: 44.5, lng: 5.9 }),
  entity('sector', 'c', { areaId: 'ceuse', name: 'C', lat: null, lng: null }),
  climb('a', 'w'),
  climb('b', 'w'),
  climb('x', 'c'),
]

const lengthOf = ({ points }: Trace) =>
  points.reduce((sum, [lat, lng], i) => sum + (i ? distance({ lat: points[i - 1]![0], lng: points[i - 1]![1] }, { lat, lng }) : 0), 0)

/** Metres north of the crag, minutes after 10:00. */
const point = (metres: number, minutes: number, accuracy = 5): RecordedPoint => ({
  time: at('10:00') + minutes * 60_000,
  lat: crag.lat + metres / 111_195,
  lng: crag.lng,
  accuracy,
})

it('takes the moment of the tap as the time, unless it was corrected or entered on another day', () => {
  const entry = { date: '2026-08-01', createdAt: at('14:32') }
  expect(localTime(timeOf(entry)!)).toBe('14:32')
  expect(localTime(timeOf({ ...entry, time: '09:05' })!)).toBe('09:05')
  expect(timeOf({ ...entry, time: null })).toBeNull()
  expect(timeOf({ ...entry, date: '2026-07-31' })).toBeNull()
})

it('draws a straight walk with two points and keeps its length', () => {
  const walk = Array.from({ length: 61 }, (_, i) => point(i * 20, i / 2))
  const trace = buildTrace(walk, at('10:00'), at('11:00'))!
  expect(trace.points).toHaveLength(2)
  expect(lengthOf(trace)).toBeCloseTo(1200, -1)
  expect(trace.endedAt).toBe(at('11:00'))
  expect(() => traceSchema.parse(trace)).not.toThrow()
})

it('does not count the wandering of the GPS while somebody belays, but keeps how long they stayed', () => {
  const walkIn = Array.from({ length: 11 }, (_, i) => point(i * 50, i))
  const belaying = Array.from({ length: 120 }, (_, i) => point(500 + (i % 2 ? 9 : -9), 11 + i))
  const walkOut = Array.from({ length: 11 }, (_, i) => point(500 + i * 50, 131 + i))
  const trace = buildTrace([...walkIn, ...belaying, ...walkOut], at('10:00'), at('12:30'))!
  expect(lengthOf(trace)).toBeCloseTo(1000, -2)
  expect(distance(placeAt(trace, at('11:00')), point(500, 0))).toBeLessThan(40)
  expect(distance(placeAt(trace, at('12:00')), point(500, 0))).toBeLessThan(40)
})

it('ignores bad positions and makes no trace of a single place', () => {
  expect(buildTrace([], at('10:00'), at('11:00'))).toBeNull()
  expect(buildTrace([point(0, 0), point(3000, 1, 500)], at('10:00'), at('11:00'))).toBeNull()
})

it('fits a week of switchbacks into one record', () => {
  const zigzag = Array.from({ length: 6000 }, (_, i) => ({ ...point(i * 20, i), lng: crag.lng + (i % 2) / 1000 }))
  const trace = buildTrace(zigzag, at('10:00'), at('10:00'))!
  expect(() => traceSchema.parse(trace)).not.toThrow()
})

it('ends the line where the person was at that moment', () => {
  const trace: Trace = { startedAt: at('10:00'), endedAt: at('11:00'), points: [[46, 9, 0], [46, 10, 600], [47, 10, 1200]] }
  expect(pathUntil(trace, at('09:00'))).toEqual([{ lat: 46, lng: 9 }])
  expect(pathUntil(trace, at('10:05'))).toEqual([{ lat: 46, lng: 9 }, { lat: 46, lng: 9.5 }])
  expect(pathUntil(trace, at('12:00'))).toHaveLength(3)
})

it('places a climb where the trace was, but not when it was entered on the way home', () => {
  const trace = buildTrace([point(0, 0), point(300, 60), point(9000, 120)], at('10:00'), at('12:00'))!
  const view = buildView(
    [
      ...base,
      climb('own', 'w', { lat: 46.501, lng: 9.401 }),
      log('a', 'flash', '2026-08-01', { time: '11:00' }),
      log('b', 'flash', '2026-08-01', { time: '11:55' }),
      log('own', 'flash', '2026-08-01', { time: '11:00' }),
      log('a', 'todo', '2026-08-01'),
      log('a', 'redpoint', '2026-08-01', { by: 'marie' }),
      log('x', 'flash', '2026-08-02'),
    ],
    'me',
  )
  const moments = momentsOn(view, 'me', trace)
  expect(moments.map(({ climb }) => climb.id).sort()).toEqual(['a', 'b', 'own'])
  const place = (id: string) => placeOfMoment(moments.find(({ climb }) => climb.id === id)!, trace)
  expect(distance(place('a'), point(300, 0))).toBeLessThan(5)
  expect(place('b')).toEqual(crag)
  expect(place('own')).toEqual({ lat: 46.501, lng: 9.401 })
  expect(spotsOf(moments, null).map((spot) => spot.moments.length).sort()).toEqual([1, 2])
})

it('numbers the climbs on the map in the order of the day', () => {
  const view = buildView(
    [
      ...base,
      climb('c', 'w', { lat: 46.51, lng: 9.4 }),
      log('b', 'flash', '2026-08-01', { time: '12:00' }),
      log('a', 'flash', '2026-08-01', { time: '10:00' }),
      log('c', 'flash', '2026-08-01', { time: '11:00' }),
      log('a', 'redpoint', '2026-08-01', { time: '13:00' }),
    ],
    'me',
  )
  const moments = momentsOn(view, 'me', { startedAt: at('09:00'), endedAt: at('14:00') })
  expect(markersOf(moments, null).map(({ label }) => label)).toEqual(['1, 3, 4 W', '2 c'])
  expect(markersOf(moments.slice(2), null).map(({ label }) => label)).toEqual(['1–2 W'])
})

it('plays the year in order and ends with the numbers of the year in review', () => {
  const view = buildView(
    [
      ...base,
      log('x', 'flash', '2026-05-02'),
      log('b', 'redpoint', '2026-03-01', { time: '15:00' }),
      log('a', 'project', '2026-03-01', { time: '11:00' }),
      log('a', 'redpoint', '2026-05-02', { time: '08:00' }),
      log('a', 'redpoint', '2026-09-01'),
      log('b', 'flash', '2025-09-01'),
      entity('trace', 't', { startedAt: at('10:00'), endedAt: at('11:00'), points: [[46, 9, 0], [46, 10, 600]] }),
    ],
    'me',
  )
  const stops = stopsOf(view, 'me', '2026')
  expect(stops.map(({ date, area }) => `${date} ${area.id}`)).toEqual([
    '2026-03-01 wood',
    '2026-05-02 wood',
    '2026-05-02 ceuse',
    '2026-09-01 wood',
  ])
  expect(stops[0]!.moments.map(({ climb }) => climb.id)).toEqual(['a', 'b'])
  expect(stops.every(({ trace }) => !trace)).toBe(true)

  const scenes = scenesOf(stops)
  // The second day in the same area needs no way there.
  expect(scenes.map(({ kind }) => kind)).toEqual(['travel', 'stay', 'stay', 'travel', 'stay', 'travel', 'stay', 'end'])
  expect(frameAt(scenes, stops, 0)).toMatchObject({ stop: 0, kind: 'travel', shown: 0 })
  const end = frameAt(scenes, stops, Infinity)
  expect(end).toMatchObject({ stop: 3, kind: 'end', shown: 1, part: 1 })
  const { days, climbs, areas } = yearOf(view, 'me', '2026')
  expect(totalsAt(stops, end.stop, end.shown)).toEqual({ days, climbs, areas })
})

it('keeps the film of a very full year short', () => {
  const days = Array.from({ length: 200 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10))
  const view = buildView([...base, ...days.map((day, i) => log(i % 2 ? 'a' : 'x', 'redpoint', day))], 'me')
  const last = scenesOf(stopsOf(view, 'me', '2026')).at(-1)!
  expect(last.from + last.length).toBeLessThanOrEqual(90_001)
})
