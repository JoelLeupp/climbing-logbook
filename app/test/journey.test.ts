import type { DataByType, Entity, EntityType, LogStatus } from '@logbook/shared'
import { expect, it } from 'vitest'
import { localTime, timeOf } from '../src/lib/day.ts'
import { frameAt, scenesOf, stopsOf, totalsAt } from '../src/lib/journey.ts'
import { buildView } from '../src/lib/view.ts'
import { webOf } from '../src/lib/web.ts'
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

it('takes the moment of the tap as the time, unless it was corrected or entered on another day', () => {
  const entry = { date: '2026-08-01', createdAt: at('14:32') }
  expect(localTime(timeOf(entry)!)).toBe('14:32')
  expect(localTime(timeOf({ ...entry, time: '09:05' })!)).toBe('09:05')
  expect(timeOf({ ...entry, time: null })).toBeNull()
  expect(timeOf({ ...entry, date: '2026-07-31' })).toBeNull()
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

it('connects areas in the order they were climbed in, thicker for a way taken twice', () => {
  const view = buildView(
    [
      ...base,
      log('x', 'flash', '2026-05-02'),
      log('b', 'redpoint', '2026-03-01'),
      log('a', 'project', '2026-03-01'),
      log('a', 'redpoint', '2026-09-01'),
      log('x', 'todo', '2026-10-01'),
      log('x', 'flash', '2026-10-01', { by: 'marie' }),
    ],
    'me',
  )
  const { knots, strands } = webOf(view.climbs, 'me', 'area')
  expect(knots.map(({ place, moments }) => [(place as { id?: string }).id, moments.length])).toEqual([['wood', 3], ['ceuse', 1]])
  expect(strands).toMatchObject([{ from: crag, to: { lat: 44.5 }, times: 2 }])
})

it('connects climbs inside an area, and those next to each other share a place', () => {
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
  const { knots, strands } = webOf(view.area.get('wood')!.climbs, 'me', 'spot')
  expect(knots.map(({ moments }) => moments.map(({ climb }) => climb.id))).toEqual([['a', 'b', 'a'], ['c']])
  expect(strands.map(({ times }) => times)).toEqual([2])
})
