import {
  PUSH_LIMIT,
  oneDescription,
  type ErrorCode,
  type Group,
  type Session,
  type SyncRequest,
  type SyncResponse,
} from '@logbook/shared'
import { db, deleteFiles, recordOf, type LocalEntity } from './db.ts'

export type SyncState = 'idle' | 'syncing' | 'offline' | 'expired' | 'error'

class SyncStatus {
  state = $state<SyncState>('idle')
  lastSync = $state<number | null>(null)
}
export const syncStatus = new SyncStatus()

export class ServerError extends Error {
  readonly code: ErrorCode | 'offline'
  constructor(code: ErrorCode | 'offline') {
    super(code)
    this.code = code
  }
}

async function request(server: string, path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch(`${server}/api${path}`, { ...init, headers })
  } catch {
    throw new ServerError('offline')
  }
  if (response.ok) return response
  const code = await response.json().then(
    (body: { error?: ErrorCode }) => body.error,
    () => undefined,
  )
  // A proxy or a captive portal answered, not our server.
  if (!code) throw new ServerError('offline')
  throw new ServerError(code)
}

export async function authenticate(
  server: string,
  action: 'login' | 'register',
  input: object,
): Promise<Session> {
  const response = await request(server, `/${action}`, { method: 'POST', body: JSON.stringify(input) })
  return response.json()
}

/**
 * Connects this device to an account. Entries made before without one are handed over and
 * uploaded to the group with the next sync.
 */
export async function connect(server: string, session: Session) {
  const localUserId = await db.getMeta('localUserId')
  await db.transaction('rw', db.entities, db.meta, async () => {
    const previous = await db.getMeta('session')
    await db.setMeta('session', { ...session, server })
    if (previous?.user.id === session.user.id) return
    await db.setMeta('cursor', 0)
    await db.entities.toCollection().modify((entity) => {
      if (entity.createdBy === localUserId) entity.createdBy = session.user.id
      if (entity.updatedBy === localUserId) entity.updatedBy = session.user.id
      entity.dirty = 1
    })
  })
  scheduleSync(0)
}

/** Ends the session and clears the device. Check for unsent changes first. */
export async function disconnect() {
  const account = await db.getMeta('session')
  if (account) await request(account.server, '/logout', { method: 'POST' }, account.token).catch(() => {})
  await db.transaction('rw', db.entities, db.files, db.meta, () =>
    Promise.all([db.entities.clear(), db.files.clear(), db.meta.where('key').notEqual('localUserId').delete()]),
  )
  syncStatus.state = 'idle'
  syncStatus.lastSync = null
}

export async function renewInviteCode() {
  const account = await db.getMeta('session')
  if (!account) return
  const response = await request(account.server, '/invite-code', { method: 'POST' }, account.token)
  await updateGroup((await response.json()) as Group)
}

async function updateGroup(group: Group) {
  const account = await db.getMeta('session')
  if (account && JSON.stringify(account.group) !== JSON.stringify(group)) {
    await db.setMeta('session', { ...account, group })
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
export function scheduleSync(delay = 400) {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delay)
}

/** Browsers offer locks only on https and localhost. Elsewhere, one sync at a time per tab. */
const last = new Map<string, Promise<unknown>>()
function exclusive(name: string, work: () => Promise<void>): Promise<void> {
  if (navigator.locks) return navigator.locks.request(name, work)
  const next = Promise.resolve(last.get(name)).then(work)
  last.set(name, next.catch(() => {}))
  return next
}

/** One sync at a time, also across tabs. */
export async function syncNow() {
  const account = await db.getMeta('session')
  if (!account || account.expired) {
    syncStatus.state = account ? 'expired' : 'idle'
    return
  }
  try {
    await exclusive('logbook-sync', async () => {
      syncStatus.state = 'syncing'
      while (await exchange(account.server, account.token)) {
        /* until nothing is left on either side */
      }
    })
    // On its own, so a long video does not hold back the next ascent.
    await exclusive('logbook-upload', () => uploadFiles(account.server, account.token))
    syncStatus.state = 'idle'
    syncStatus.lastSync = Date.now()
  } catch (error) {
    if (error instanceof ServerError && error.code === 'offline') {
      syncStatus.state = 'offline'
    } else if (error instanceof ServerError && error.code === 'unauthorized') {
      const current = await db.getMeta('session')
      if (current?.token === account.token) await db.setMeta('session', { ...current, expired: true })
      syncStatus.state = current ? 'expired' : 'idle'
    } else {
      console.error(error)
      syncStatus.state = 'error'
    }
  }
}

/** Sends one batch and stores the answer. Returns whether there is more to do. */
async function exchange(server: string, token: string): Promise<boolean> {
  const dirty = await db.entities
    .where('dirty')
    .equals(1)
    .filter((entity) => !entity.error)
    .limit(PUSH_LIMIT)
    .toArray()
  const body: SyncRequest = {
    cursor: (await db.getMeta('cursor')) ?? 0,
    changes: dirty.map(({ id, type, data, createdAt, updatedAt, deleted }) => ({
      id,
      type,
      data,
      createdAt,
      updatedAt,
      deleted,
    })),
  }
  const response = await request(server, '/sync', { method: 'POST', body: JSON.stringify(body) }, token)
  const result = (await response.json()) as SyncResponse

  await db.transaction('rw', db.entities, db.files, db.meta, async () => {
    // Logged out while the request was running: do not write into the cleared database.
    if ((await db.getMeta('session'))?.token !== token) return
    await applyResponse(dirty, result)
    await db.setMeta('cursor', result.cursor)
    await updateGroup(result.group)
  })
  return result.more || dirty.length === PUSH_LIMIT
}

export async function applyResponse(sent: LocalEntity[], result: Pick<SyncResponse, 'entities' | 'rejected'>) {
  const rejected = new Map(result.rejected.map((entry) => [entry.id, entry.reason]))
  for (const { id, updatedAt } of sent) {
    const local = await db.entities.get(id)
    // Edited again while the request was running. That version goes out next time.
    if (!local || local.updatedAt !== updatedAt) continue
    const reason = rejected.get(id)
    if (reason === 'invalid') await db.entities.update(id, { error: reason })
    else if (reason === 'forbidden') await db.entities.delete(id)
    else await db.entities.update(id, { dirty: 0 })
  }
  for (const entity of result.entities) {
    const local = await db.entities.get(entity.id)
    if (local?.dirty) continue
    // A server that was not updated yet still sends the separate texts of early versions.
    const data = entity.type === 'area' || entity.type === 'sector' ? oneDescription(entity.data) : entity.data
    await db.entities.put({ ...entity, data, dirty: 0 })
    if (entity.type === 'photo' && entity.deleted) await deleteFiles(entity.id)
  }
}

async function uploadFiles(server: string, token: string) {
  const ids = await db.files.where('uploaded').equals(0).primaryKeys()
  // Posters first: friends should see that there is a video while it is still on its way.
  ids.sort((a, b) => Number(b !== recordOf(b)) - Number(a !== recordOf(a)))
  for (const id of ids) {
    const [file, photo] = await Promise.all([db.files.get(id), db.entities.get(recordOf(id))])
    // No record yet means it is just being added.
    if (!file || !photo || photo.dirty || photo.deleted) continue
    try {
      await request(server, `/media/${id}`, { method: 'PUT', body: file.blob }, token)
    } catch (error) {
      // One file the server refuses must not hold back the rest.
      if (error instanceof ServerError && (error.code === 'too_large' || error.code === 'not_found')) continue
      throw error
    }
    await db.files.update(id, { uploaded: 1 })
  }
}

/** The file if it is on this device. */
export const localFile = async (id: string) => (await db.files.get(id))?.blob

/** The file of a photo or video, from this device or else from the server. */
export async function loadFile(
  id: string,
  { signal, onprogress }: { signal?: AbortSignal; onprogress?: (progress: number) => void } = {},
): Promise<Blob> {
  const local = await localFile(id)
  if (local) return local
  const account = await db.getMeta('session')
  if (!account) throw new ServerError('not_found')
  const response = await request(account.server, `/media/${id}`, { signal }, account.token)
  const blob = await readBody(response, onprogress)
  // A full device can still show it once.
  await db.files.put({ id, blob, uploaded: 1 }).catch(console.warn)
  return blob
}

async function readBody(response: Response, onprogress?: (progress: number) => void): Promise<Blob> {
  const total = Number(response.headers.get('Content-Length'))
  if (!onprogress || !total || !response.body) return response.blob()
  let received = 0
  const counted = response.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, controller) {
        received += chunk.length
        onprogress(received / total)
        controller.enqueue(chunk)
      },
    }),
  )
  return new Response(counted, { headers: { 'Content-Type': response.headers.get('Content-Type') ?? '' } }).blob()
}

export function startSync() {
  scheduleSync(0)
  addEventListener('online', () => scheduleSync(0))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(0)
  })
  setInterval(() => {
    if (document.visibilityState === 'visible') scheduleSync(0)
  }, 60_000)
}
