import type { DataByType, Entity, EntityType, LogStatus } from '@logbook/shared'
import { expect, it } from 'vitest'
import { achievementsOf, highlights, nextGoals } from '../src/lib/achievements.ts'
import { outingsOf } from '../src/lib/feed.ts'
import { buildView } from '../src/lib/view.ts'
import { yearOf, yearsOf } from '../src/lib/year.ts'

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
const crag = (id: string) => [
  entity('area', id, { name: id, lat: 1, lng: 1 }),
  entity('sector', `${id}-s`, { areaId: id, name: `${id}-s`, lat: null, lng: null }),
]
const climb = (id: string, grade: string | null, area = 'a', kind: 'route' | 'boulder' = 'route') =>
  entity('climb', id, { sectorId: `${area}-s`, name: id, grade, kind, tags: [], lat: null, lng: null })
const log = (climbId: string, status: LogStatus, date: string, attempts: number | null = 1, by = 'me') =>
  entity('log', `${climbId}-${status}-${date}-${by}`, { climbId, status, date, attempts, notes: '' }, by)

const reach = (entities: Entity[], members = ['me']) => {
  const all = achievementsOf(buildView(entities, 'me'), 'me', members)
  return { all, get: (id: string) => all.find((item) => item.id === id) }
}

it('reaches every grade below, but only the hardest is news', () => {
  const { all, get } = reach([
    ...crag('a'),
    climb('x', '7a+'),
    log('x', 'redpoint', '2026-05-01', 2),
    climb('open', '8a'),
    log('open', 'project', '2026-05-01'),
  ])
  expect(get('route-sent-6c')?.earned).toBe('2026-05-01')
  expect(get('route-sent-7a')?.climb?.id).toBe('x')
  expect(get('route-sent-7b')?.earned).toBeNull()
  expect(get('route-flash-4a')?.earned).toBeNull()
  expect(get('boulder-sent-4a')?.earned).toBeNull()
  expect(highlights(all).map((item) => item.id)).toEqual(['route-sent-7a'])
})

it('counts different climbs for solid, on the day of the fifth', () => {
  const days = ['01', '02', '03', '04', '05', '06']
  const entities = [
    ...crag('a'),
    ...days.flatMap((day) => [climb(`c${day}`, '6c'), log(`c${day}`, 'redpoint', `2026-05-${day}`)]),
  ]
  expect(reach(entities).get('route-solid-6c')).toMatchObject({ earned: '2026-05-05', have: 5 })
  const repeated = [...crag('a'), climb('c', '6c'), ...days.map((day) => log('c', 'redpoint', `2026-05-${day}`))]
  const few = reach(repeated)
  expect(few.get('route-solid-6c')).toMatchObject({ earned: null, have: 1, need: 5 })
  expect(nextGoals(few.all, 9).filter((item) => item.id.startsWith('route-solid'))).toHaveLength(1)
})

it('rewards stubbornness and coming back', () => {
  const { get } = reach([
    ...crag('a'),
    climb('x', '7a'),
    log('x', 'project', '2025-04-01', 6),
    log('x', 'redpoint', '2026-04-02', 4),
  ])
  expect(get('stubborn')?.earned).toBe('2026-04-02')
  expect(get('comeback')?.earned).toBe('2026-04-02')
  const quick = reach([
    ...crag('a'),
    climb('x', '7a'),
    log('x', 'redpoint', '2026-04-02', 9),
    // A repeat does not make the first send hard won.
    log('x', 'redpoint', '2027-05-02', 5),
  ])
  expect(quick.get('stubborn')?.earned).toBeNull()
  expect(quick.get('comeback')?.earned).toBeNull()
})

it('knows areas, sectors, New Year and flash days', () => {
  const areas = ['a', 'b', 'c', 'd', 'e']
  const far = areas.flatMap((id, index) => [
    ...crag(id),
    climb(`x${id}`, null, id),
    log(`x${id}`, 'project', `2026-0${index + 1}-02`),
  ])
  expect(reach(far).get('areas5')?.earned).toBe('2026-05-02')

  const names = ['1', '2', '3', '4', '5']
  const swept = [
    ...crag('a'),
    ...names.flatMap((id) => [climb(id, '5a', 'a', 'boulder'), log(id, 'flash', '2026-01-01')]),
  ]
  const full = reach(swept)
  expect(full.get('sector')?.earned).toBe('2026-01-01')
  expect(full.get('flashDay')?.earned).toBe('2026-01-01')
  expect(full.get('newYear')?.earned).toBe('2026-01-01')
  expect(reach([...swept, climb('6', '9a')]).get('sector')).toMatchObject({ earned: null, have: 5, need: 6 })
})

it('has group achievements only in a group', () => {
  const entities = [
    ...crag('a'),
    climb('x', '6a'),
    log('x', 'flash', '2026-03-01'),
    log('x', 'redpoint', '2026-03-05', 2, 'marie'),
  ]
  expect(reach(entities).get('pioneer')).toBeUndefined()
  const pair = reach(entities, ['me', 'marie'])
  expect(pair.get('pioneer')?.earned).toBe('2026-03-05')
  expect(pair.get('everyone')?.earned).toBe('2026-03-05')
  const three = reach(entities, ['me', 'marie', 'tom'])
  expect(three.get('everyone')).toMatchObject({ earned: null, have: 2, need: 3 })
  // Whoever followed did not lead.
  const view = buildView(entities, 'marie')
  const hers = achievementsOf(view, 'marie', ['me', 'marie'])
  expect(hers.find((item) => item.id === 'pioneer')?.earned).toBeNull()
})

it('puts a day of one person in one area together, with fist bumps and without todos', () => {
  const view = buildView(
    [
      ...crag('a'),
      climb('x', '6a'),
      climb('y', '6b'),
      log('x', 'flash', '2026-03-01'),
      log('y', 'project', '2026-03-01'),
      log('y', 'todo', '2026-04-01'),
      log('x', 'redpoint', '2026-03-02', 2, 'marie'),
      entity('cheer', 'c', { logId: 'x-flash-2026-03-01-me' }, 'marie'),
    ],
    'me',
  )
  const outings = outingsOf(view)
  expect(outings.map(({ userId, date }) => [userId, date])).toEqual([
    ['marie', '2026-03-02'],
    ['me', '2026-03-01'],
  ])
  expect(outings[1]!.entries.map(({ climb }) => climb.id)).toEqual(['y', 'x'])
  expect(outings[1]!.entries[1]!.log.cheers.map((cheer) => cheer.createdBy)).toEqual(['marie'])
})

it('sums up a year', () => {
  const photo = (id: string, parentId: string, mime = 'image/jpeg') =>
    entity('photo', id, { parentType: 'log', parentId, mime: mime as 'image/jpeg', caption: '' })
  const view = buildView(
    [
      ...crag('a'),
      ...crag('b'),
      climb('x', '6a'),
      climb('y', '7a', 'b'),
      climb('z', '6b', 'b', 'boulder'),
      climb('old', '8a'),
      log('old', 'redpoint', '2025-12-31'),
      log('x', 'flash', '2026-01-01'),
      log('x', 'redpoint', '2026-02-01'),
      log('y', 'redpoint', '2026-02-02', 3),
      log('z', 'project', '2026-02-03', 3),
      log('z', 'redpoint', '2026-02-04', 3, 'marie'),
      photo('easy', 'x-flash-2026-01-01-me'),
      photo('hard', 'y-redpoint-2026-02-02-me'),
      photo('film', 'y-redpoint-2026-02-02-me', 'video/mp4'),
      photo('hers', 'z-redpoint-2026-02-04-marie'),
      entity('cheer', 'c', { logId: 'x-flash-2026-01-01-me' }, 'marie'),
    ],
    'me',
  )
  expect(yearsOf(view, 'me')).toEqual(['2026', '2025'])
  const year = yearOf(view, 'me', '2026')
  expect(year).toMatchObject({ days: 4, climbs: 2, flashes: 1, areas: 2 })
  expect(year.hardestRoute?.climb.id).toBe('y')
  expect(year.hardestBoulder).toBeUndefined()
  expect(year.favourite?.days).toBe(2)
  expect(year.tiers).toEqual([0, 0, 1, 0, 1, 0, 0])
  expect(year.photos.map(({ id }) => id)).toEqual(['easy', 'hard'])
})
