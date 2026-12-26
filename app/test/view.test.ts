import type { DataByType, Entity, EntityType, LogStatus } from '@logbook/shared'
import { expect, it } from 'vitest'
import { buildView, distance, placeOf, search, statsOf } from '../src/lib/view.ts'

let clock = 0
const entity = <T extends EntityType>(type: T, id: string, data: Partial<DataByType[T]>, createdBy = 'me'): Entity => ({
  id,
  type,
  data: data as DataByType[T],
  createdBy,
  updatedBy: createdBy,
  createdAt: ++clock,
  updatedAt: clock,
  deleted: false,
})
const climb = (id: string, grade: string, extra = {}) =>
  entity('climb', id, { sectorId: 's', name: id, grade, kind: 'route', tags: [], lat: null, lng: null, ...extra })
const log = (climbId: string, status: LogStatus, date: string, attempts: number | null = 1, by = 'me') =>
  entity('log', `${climbId}-${status}-${date}-${by}`, { climbId, status, date, attempts, notes: '' }, by)

const base = [
  entity('area', 'a', { name: 'Céüse', lat: 44.5, lng: 5.9 }),
  entity('sector', 's', { areaId: 'a', name: 'Berger', lat: null, lng: null }),
]

it('hides everything below a deleted area and brings it back', () => {
  const all = [...base, climb('x', '6a'), log('x', 'flash', '2026-01-01')]
  expect(buildView(all, 'me').climbs).toHaveLength(1)
  const deleted = all.map((item) => (item.id === 'a' ? { ...item, deleted: true } : item))
  expect(buildView(deleted, 'me').climbs).toHaveLength(0)
})

it('shows a climb at its sector or area when it has no position', () => {
  const view = buildView([...base, climb('x', '6a'), climb('y', '6a', { lat: 1, lng: 2 })], 'me')
  expect(placeOf(view.climb.get('x')!)).toEqual({ lat: 44.5, lng: 5.9 })
  expect(placeOf(view.climb.get('y')!)).toEqual({ lat: 1, lng: 2 })
})

it('finds names without accents, and exact grades', () => {
  const view = buildView([...base, climb('Moulin', '7a'), climb('Other', '7a+')], 'me')
  expect(search(view, 'ceuse').map((item) => item.name)).toEqual(['Céüse'])
  expect(search(view, '7A').map((item) => item.name)).toEqual(['Moulin'])
  expect(search(view, '  ')).toEqual([])
})

it('counts each climb once and only for the person asked', () => {
  const view = buildView(
    [
      ...base,
      climb('repeated', '7a'),
      log('repeated', 'project', '2026-01-01', 4),
      log('repeated', 'redpoint', '2026-01-02', 2),
      log('repeated', 'redpoint', '2026-03-01', 1),
      climb('flashed', '6c'),
      log('flashed', 'flash', '2026-01-02'),
      climb('open', '8a'),
      log('open', 'project', '2026-01-02', 3),
      log('open', 'project', '2026-02-01', 5),
      climb('wish', '9a'),
      log('wish', 'todo', '2026-01-02', null),
      log('wish', 'redpoint', '2026-01-02', 9, 'somebody'),
    ],
    'me',
  )
  const stats = statsOf(view.climbs, 'me')
  expect(stats.sent.map(({ climb }) => climb.id).sort()).toEqual(['flashed', 'repeated'])
  // The first redpoint is the send, later ones are repeats.
  expect(stats.hardestRedpoint?.log.date).toBe('2026-01-02')
  expect(stats.hardestFlash?.climb.id).toBe('flashed')
  expect(stats.projects.map(({ climb, attempts }) => [climb.id, attempts])).toEqual([['open', 8]])
  expect(stats.todos.map((climb) => climb.id)).toEqual(['wish'])
  expect(stats.days).toBe(4)
  expect(view.climb.get('repeated')?.mine).toBe('redpoint')
})

it('measures distance', () => {
  expect(distance({ lat: 46, lng: 8 }, { lat: 46.01, lng: 8 })).toBeCloseTo(1112, 0)
})
