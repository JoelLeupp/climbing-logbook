import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, expect, it, vi } from 'vitest'
import type { LocalEntity } from '../src/lib/db.ts'

vi.hoisted(() => vi.stubGlobal('$state', Object.assign((value: unknown) => value, { raw: (value: unknown) => value })))
const { db } = await import('../src/lib/db.ts')
const { applyResponse } = await import('../src/lib/sync.svelte.ts')

const entity = (id: string, updatedAt: number, dirty: 0 | 1, text = 'local'): LocalEntity => ({
  id,
  type: 'comment',
  data: { climbId: 'c', text },
  createdBy: 'me',
  updatedBy: 'me',
  createdAt: 1,
  updatedAt,
  deleted: false,
  dirty,
})
const text = async (id: string) => ((await db.entities.get(id))?.data as { text: string } | undefined)?.text

beforeEach(() => db.entities.clear())

it('marks what was sent as synced', async () => {
  const sent = entity('a', 10, 1)
  await db.entities.put(sent)
  await applyResponse([sent], { entities: [], rejected: [] })
  expect((await db.entities.get('a'))?.dirty).toBe(0)
})

it('keeps an edit made while the request was running', async () => {
  const sent = entity('a', 10, 1)
  await db.entities.put(entity('a', 20, 1, 'edited meanwhile'))
  await applyResponse([sent], { entities: [{ ...sent, updatedAt: 10 }], rejected: [] })
  expect(await text('a')).toBe('edited meanwhile')
  expect((await db.entities.get('a'))?.dirty).toBe(1)
})

it('takes over the newer version of somebody else', async () => {
  const sent = entity('a', 10, 1)
  await db.entities.put(sent)
  const { dirty: _, ...theirs } = entity('a', 30, 0, 'theirs')
  await applyResponse([sent], { entities: [theirs], rejected: [] })
  expect(await text('a')).toBe('theirs')
})

it('keeps a refused record but does not send it again', async () => {
  const sent = entity('a', 10, 1)
  await db.entities.put(sent)
  await applyResponse([sent], { entities: [], rejected: [{ id: 'a', reason: 'invalid' }] })
  expect(await db.entities.get('a')).toMatchObject({ dirty: 1, error: 'invalid' })
})

it('restores the original after a forbidden change', async () => {
  const sent = entity('a', 10, 1, 'not allowed')
  await db.entities.put(sent)
  const { dirty: _, ...original } = entity('a', 5, 0, 'original')
  await applyResponse([sent], { entities: [original], rejected: [{ id: 'a', reason: 'forbidden' }] })
  expect(await text('a')).toBe('original')
})

it('keeps the approach and notes of early versions in the description', async () => {
  const { dirty: _, ...record } = entity('a', 10, 0)
  const old = { name: 'Magic Wood', description: '', approach: 'Over the bridge', notes: 'Bring a brush' }
  const merged = { name: 'Magic Wood', description: 'Over the bridge\n\nBring a brush' }

  // From a server that was not updated yet.
  await applyResponse([], { entities: [{ ...record, type: 'area', data: old as never }], rejected: [] })
  expect((await db.entities.get('a'))?.data).toEqual(merged)

  // Already on the device when the app is updated.
  await db.delete()
  const early = new Dexie('climbing-logbook')
  early.version(3).stores({ entities: 'id, dirty', files: 'id, uploaded', meta: 'key' })
  const log = { climbId: 'c', notes: 'Windy' }
  await early.table('entities').bulkAdd([
    { ...record, type: 'sector', data: old, dirty: 1 },
    { ...record, id: 'b', type: 'log', data: log, dirty: 0 },
  ])
  early.close()
  await db.open()
  expect(await db.entities.get('a')).toMatchObject({ data: merged, dirty: 1 })
  expect((await db.entities.get('b'))?.data).toEqual(log)
})
