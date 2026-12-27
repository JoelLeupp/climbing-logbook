import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Session, SyncResponse } from '@logbook/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import { openDb, type Db } from '../src/db.ts'

let app: ReturnType<typeof createApp>
let db: Db
let dataDir: string

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'logbook-'))
  db = openDb(dataDir)
  app = createApp({ db, dataDir })
})

const call = (method: string, path: string, body?: unknown, token = '') =>
  app.request(`/api${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

async function register(name: string, inviteCode?: string): Promise<Session> {
  const response = await call('POST', '/register', {
    name,
    email: `${name}@example.com`,
    password: 'long enough',
    inviteCode,
  })
  expect(response.status).toBe(201)
  return (await response.json()) as Session
}

async function sync(session: Session, changes: unknown[] = [], cursor = 0): Promise<SyncResponse> {
  const response = await call('POST', '/sync', { cursor, changes }, session.token)
  expect(response.status).toBe(200)
  return (await response.json()) as SyncResponse
}

const area = (name = 'Magic Wood') => ({
  name,
  description: '',
  approach: '',
  notes: '',
  rating: null,
  lat: 46.5,
  lng: 9.4,
})
const change = (type: string, data: unknown, extra: object = {}) => ({
  id: randomUUID(),
  type,
  data,
  createdAt: 1000,
  updatedAt: 1000,
  deleted: false,
  ...extra,
})
const trace = (points = [[46.5, 9.4, 0], [46.51, 9.41, 600]]) => ({ startedAt: 1000, endedAt: 900_000, points })
const flash = (climbId = randomUUID()) => ({ climbId, status: 'flash', attempts: 1, date: '2026-08-01', notes: '' })

describe('accounts', () => {
  it('creates a group, and lets a friend join with its code', async () => {
    const joel = await register('joel')
    const marie = await register('marie', joel.group.inviteCode.toLowerCase())
    expect(marie.group.id).toBe(joel.group.id)
    expect(marie.group.members.map((member) => member.name)).toEqual(['joel', 'marie'])
  })

  it('never falls back to a new group when the invite code is wrong', async () => {
    const response = await call('POST', '/register', {
      name: 'x',
      email: 'x@example.com',
      password: 'long enough',
      inviteCode: 'NOPE',
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid_invite' })
  })

  it('stops accepting an invite code once it is renewed', async () => {
    const joel = await register('joel')
    const renewed = await (await call('POST', '/invite-code', {}, joel.token)).json()
    expect(renewed).not.toMatchObject({ inviteCode: joel.group.inviteCode })
    const response = await call('POST', '/register', {
      name: 'x',
      email: 'x@example.com',
      password: 'long enough',
      inviteCode: joel.group.inviteCode,
    })
    expect(response.status).toBe(400)
  })

  it('can require an invite after the first account', async () => {
    app = createApp({ db, dataDir, inviteOnly: true })
    const joel = await register('joel')
    const stranger = { name: 'x', email: 'x@example.com', password: 'long enough' }
    expect((await call('POST', '/register', stranger)).status).toBe(403)
    await register('marie', joel.group.inviteCode)
  })

  it('logs in, logs out, and slows down password guessing', async () => {
    await register('joel')
    const good = { email: 'JOEL@example.com', password: 'long enough' }
    const session = (await (await call('POST', '/login', good)).json()) as Session
    await sync(session)
    await call('POST', '/logout', undefined, session.token)
    expect((await call('POST', '/sync', { cursor: 0, changes: [] }, session.token)).status).toBe(401)

    const bad = { ...good, password: 'wrong' }
    for (let i = 0; i < 10; i++) expect((await call('POST', '/login', bad)).status).toBe(401)
    expect((await call('POST', '/login', good)).status).toBe(429)
  })

  it('answers malformed bodies with 400', async () => {
    for (const body of [null, [], 'x', {}]) expect((await call('POST', '/login', body)).status).toBe(400)
  })
})

describe('sync', () => {
  it('shares records inside a group and hides them from others', async () => {
    const joel = await register('joel')
    const marie = await register('marie', joel.group.inviteCode)
    const stranger = await register('stranger')
    const created = change('area', area())
    await sync(joel, [created])

    expect((await sync(marie)).entities).toMatchObject([{ id: created.id, createdBy: joel.user.id }])
    expect((await sync(stranger)).entities).toEqual([])

    const stolen = await sync(stranger, [{ ...created, data: area('Mine now'), updatedAt: 9000 }])
    expect(stolen.rejected).toEqual([{ id: created.id, reason: 'forbidden' }])
    expect(stolen.entities).toEqual([])
    expect((await sync(marie)).entities).toMatchObject([{ data: { name: 'Magic Wood' } }])
  })

  it('lets only the giver take back a fist bump', async () => {
    const joel = await register('joel')
    const marie = await register('marie', joel.group.inviteCode)
    const log = change('log', flash())
    await sync(joel, [log])
    const cheer = change('cheer', { logId: log.id })
    expect((await sync(marie, [cheer])).rejected).toEqual([])
    const taken = { ...cheer, deleted: true, updatedAt: 2000 }
    expect((await sync(joel, [taken])).rejected).toEqual([{ id: cheer.id, reason: 'forbidden' }])
    expect((await sync(marie, [taken])).rejected).toEqual([])
  })

  it('only returns what is new since the cursor', async () => {
    const joel = await register('joel')
    const first = await sync(joel, [change('area', area('One'))])
    const second = await sync(joel, [change('area', area('Two'))], first.cursor)
    expect(second.entities).toMatchObject([{ data: { name: 'Two' } }])
    expect((await sync(joel, [], second.cursor)).entities).toEqual([])
  })

  it('keeps the newest edit and sends it back to the device that lost', async () => {
    const joel = await register('joel')
    const marie = await register('marie', joel.group.inviteCode)
    const created = change('area', area())
    await sync(joel, [created])
    const { cursor } = await sync(marie, [{ ...created, data: area('Newer'), updatedAt: 3000 }])

    const late = await sync(joel, [{ ...created, data: area('Older'), updatedAt: 2000 }], cursor)
    expect(late.rejected).toEqual([])
    expect(late.entities).toMatchObject([{ data: { name: 'Newer' }, updatedBy: marie.user.id }])

    const history = db.prepare('SELECT data, applied FROM history ORDER BY id').all() as { data: string; applied: number }[]
    expect(history.map((row) => [JSON.parse(row.data).name, row.applied])).toEqual([
      ['Magic Wood', 1],
      ['Newer', 1],
      ['Older', 0],
    ])
  })

  it('does not let a clock in the future win forever', async () => {
    const joel = await register('joel')
    const created = change('area', area(), { updatedAt: Date.now() + 1e10 })
    await sync(joel, [created])
    await new Promise((resolve) => setTimeout(resolve, 2))
    const next = await sync(joel, [{ ...created, data: area('Fixed'), updatedAt: Date.now() }])
    expect(next.entities.at(-1)).toMatchObject({ data: { name: 'Fixed' } })
  })

  it('accepts a resent change without writing it twice', async () => {
    const joel = await register('joel')
    const created = change('area', area())
    const { cursor } = await sync(joel, [created])
    expect((await sync(joel, [created])).cursor).toBe(cursor)
  })

  it('protects logs, comments and log photos of other people', async () => {
    const joel = await register('joel')
    const marie = await register('marie', joel.group.inviteCode)
    const log = change('log', flash())
    await sync(joel, [log])
    const photo = change('photo', { parentType: 'log', parentId: log.id, mime: 'image/jpeg', caption: '' })
    const result = await sync(marie, [{ ...log, deleted: true, updatedAt: 5000 }, photo])
    expect(result.rejected.map((entry) => entry.reason)).toEqual(['forbidden', 'forbidden'])
    expect(result.entities[0]).toMatchObject({ id: log.id, deleted: false })
  })

  it('rejects one bad record without blocking the others', async () => {
    const joel = await register('joel')
    const bad = change('area', { ...area(), lat: 200 })
    const boulderWithLength = change('climb', {
      sectorId: randomUUID(),
      kind: 'boulder',
      name: 'x',
      grade: '7a',
      rating: null,
      description: '',
      tags: [],
      length: 4,
      lat: null,
      lng: null,
    })
    const good = change('area', area())
    const result = await sync(joel, [bad, boulderWithLength, good])
    expect(result.rejected.map((entry) => entry.id)).toEqual([bad.id, boulderWithLength.id])
    expect(result.entities.map((entity) => entity.id)).toEqual([good.id])
  })

  it('accepts climbs from early versions and drops their number of bolts', async () => {
    const joel = await register('joel')
    const climb = {
      sectorId: randomUUID(),
      kind: 'route',
      name: 'x',
      grade: '7a',
      rating: null,
      description: '',
      tags: [],
      length: 20,
      lat: null,
      lng: null,
    }
    const result = await sync(joel, [change('climb', { ...climb, bolts: 9 })])
    expect(result.rejected).toEqual([])
    expect(result.entities[0]?.data).toEqual(climb)
  })

  it('shows a trace to nobody but its owner, not even in answer to a refused change', async () => {
    const joel = await register('joel')
    const marie = await register('marie', joel.group.inviteCode)
    const walk = change('trace', trace())
    await sync(joel, [walk])
    expect((await sync(joel)).entities).toMatchObject([{ id: walk.id, data: trace() }])
    expect((await sync(marie)).entities).toEqual([])
    const answer = await sync(marie, [{ ...walk, updatedAt: 2000 }])
    expect(answer).toMatchObject({ rejected: [{ id: walk.id, reason: 'forbidden' }], entities: [] })
  })

  it('forgets the positions of a deleted trace, and takes them back after an undo', async () => {
    const joel = await register('joel')
    const walk = change('trace', trace())
    await sync(joel, [walk])
    const deleted = await sync(joel, [{ ...walk, deleted: true, updatedAt: 2000 }])
    expect(deleted.entities).toMatchObject([{ deleted: true, data: { points: [] } }])
    expect(db.prepare("SELECT data FROM history WHERE type = 'trace'").all()).toEqual([])
    const undone = await sync(joel, [{ ...walk, updatedAt: 3000 }], deleted.cursor)
    expect(undone.entities).toMatchObject([{ deleted: false, data: trace() }])
  })

  it('pages through large logbooks', async () => {
    const joel = await register('joel')
    for (let i = 0; i < 3; i++) await sync(joel, Array.from({ length: 200 }, () => change('log', flash())))
    const first = await sync(joel)
    const second = await sync(joel, [], first.cursor)
    expect([first.entities.length, first.more, second.entities.length, second.more]).toEqual([500, true, 100, false])
  })
})

describe('media', () => {
  it('keeps the poster of a video beside it', async () => {
    const joel = await register('joel')
    const video = change('photo', { parentType: 'area', parentId: randomUUID(), mime: 'video/mp4', caption: '' })
    await sync(joel, [video])
    const upload = (path: string, body: string) =>
      app.request(`/api/media/${path}`, { method: 'PUT', headers: { Authorization: `Bearer ${joel.token}` }, body })
    expect((await upload(`${video.id}/poster`, 'picture')).status).toBe(204)
    expect((await call('GET', `/media/${video.id}`, undefined, joel.token)).status).toBe(404)
    expect((await upload(video.id, 'film')).status).toBe(204)

    const poster = await call('GET', `/media/${video.id}/poster`, undefined, joel.token)
    expect([poster.headers.get('Content-Type'), await poster.text()]).toEqual(['image/jpeg', 'picture'])
    const film = await call('GET', `/media/${video.id}`, undefined, joel.token)
    expect([film.headers.get('Content-Type'), await film.text()]).toEqual(['video/mp4', 'film'])

    await sync(joel, [{ ...video, deleted: true, updatedAt: 2000 }])
    await expect.poll(() => readdirSync(join(dataDir, 'media'))).toEqual([])
  })

  it('stores, serves and deletes a photo, for the group only', async () => {
    const joel = await register('joel')
    const marie = await register('marie', joel.group.inviteCode)
    const stranger = await register('stranger')
    const photo = change('photo', { parentType: 'climb', parentId: randomUUID(), mime: 'image/jpeg', caption: '' })
    const upload = (session: Session, content: string) =>
      app.request(`/api/media/${photo.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.token}` },
        body: content,
      })

    expect((await upload(joel, 'early')).status).toBe(404)
    await sync(joel, [photo])
    expect((await upload(joel, 'pixels')).status).toBe(204)
    expect((await upload(marie, 'other')).status).toBe(404)

    const seen = await call('GET', `/media/${photo.id}`, undefined, marie.token)
    expect(await seen.text()).toBe('pixels')
    expect(seen.headers.get('Content-Type')).toBe('image/jpeg')
    expect((await call('GET', `/media/${photo.id}`, undefined, stranger.token)).status).toBe(404)
    expect((await call('GET', `/media/${photo.id}`)).status).toBe(401)

    await sync(joel, [{ ...photo, deleted: true, updatedAt: 2000 }])
    expect((await call('GET', `/media/${photo.id}`, undefined, marie.token)).status).toBe(404)
    await expect.poll(() => existsSync(join(dataDir, 'media', photo.id))).toBe(false)
  })
})
