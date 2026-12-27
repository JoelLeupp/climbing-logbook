import {
  PERSONAL_TYPES,
  PULL_LIMIT,
  schemas,
  type Entity,
  type Photo,
  type RejectReason,
  type SyncRequest,
  type SyncResponse,
  type Trace,
} from '@logbook/shared'
import type { User } from './accounts.ts'
import { transaction, type Db } from './db.ts'

interface Row {
  id: string
  group_id: string
  type: Entity['type']
  data: string
  created_by: string
  updated_by: string
  created_at: number
  updated_at: number
  deleted: number
  seq: number
}

const toEntity = (row: Row): Entity => ({
  id: row.id,
  type: row.type,
  data: JSON.parse(row.data),
  createdBy: row.created_by,
  updatedBy: row.updated_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  deleted: row.deleted === 1,
})

/**
 * Sync in one round trip: store what the device changed, return what it has not seen.
 * Whole records, last edit wins. The losing version stays in the history table.
 */
export function createSync(db: Db, onPhotoDeleted: (id: string) => void) {
  const findById = db.prepare('SELECT * FROM entities WHERE id = ?')
  const upsert = db.prepare(`
    INSERT INTO entities VALUES (
      :id, :group_id, :type, :data, :created_by, :updated_by, :created_at, :updated_at, :deleted,
      (SELECT coalesce(max(seq), 0) + 1 FROM entities)
    )
    ON CONFLICT (id) DO UPDATE SET
      data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at,
      deleted = excluded.deleted, seq = excluded.seq`)
  const remember = db.prepare(`
    INSERT INTO history (entity_id, group_id, type, data, deleted, user_id, edited_at, received_at, applied)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  const changedSince = db.prepare(`
    SELECT * FROM entities
    WHERE group_id = ? AND seq > ? AND (type <> 'trace' OR created_by = ?)
    ORDER BY seq LIMIT ?`)

  const find = (id: string) => findById.get(id) as unknown as Row | undefined

  /**
   * Areas, sectors and climbs belong to the whole group. Logs, comments, cheers and traces belong
   * to their author. A photo follows whatever it is attached to.
   */
  function mayWrite(user: User, type: Entity['type'], data: Entity['data'], existing: Row | undefined): boolean {
    if (existing && existing.group_id !== user.groupId) return false
    if (PERSONAL_TYPES.includes(type)) return !existing || existing.created_by === user.id
    if (type === 'photo') {
      const parents = [data as Photo, ...(existing ? [JSON.parse(existing.data) as Photo] : [])]
      return parents.every(({ parentType, parentId }) => {
        if (parentType !== 'log') return true
        const log = find(parentId)
        return !log || (log.group_id === user.groupId && log.created_by === user.id)
      })
    }
    return true
  }

  function applyChange(user: User, change: SyncRequest['changes'][number]): 'ok' | 'outdated' | RejectReason {
    const parsed = schemas[change.type].safeParse(change.data)
    if (!parsed.success) return 'invalid'
    const existing = find(change.id)
    if (existing && existing.group_id === user.groupId && existing.type !== change.type) return 'invalid'
    if (!mayWrite(user, change.type, parsed.data, existing)) return 'forbidden'

    const now = Date.now()
    // A device with a clock in the future must not win every later conflict.
    const updatedAt = Math.min(change.updatedAt, now)
    const isTrace = change.type === 'trace'
    // Where somebody was is really gone once they delete it, here and in the history below.
    const data = JSON.stringify(isTrace && change.deleted ? { ...(parsed.data as Trace), points: [] } : parsed.data)
    const deleted = change.deleted ? 1 : 0
    // The device resends a change when it never saw the answer.
    if (existing && existing.updated_at === updatedAt && existing.data === data && existing.deleted === deleted) {
      return 'ok'
    }
    const wins = !existing || updatedAt >= existing.updated_at
    if (!isTrace) remember.run(change.id, user.groupId, change.type, data, deleted, user.id, updatedAt, now, wins ? 1 : 0)
    if (!wins) return 'outdated'

    upsert.run({
      id: change.id,
      group_id: user.groupId,
      type: change.type,
      data,
      created_by: user.id,
      updated_by: user.id,
      created_at: Math.min(change.createdAt, now),
      updated_at: updatedAt,
      deleted,
    })
    return 'ok'
  }

  return {
    sync(user: User, request: SyncRequest): Omit<SyncResponse, 'group'> {
      const rejected: SyncResponse['rejected'] = []
      const corrections: Entity[] = []
      const deletedPhotos: string[] = []

      const rows = transaction(db, () => {
        for (const change of request.changes) {
          const result = applyChange(user, change)
          if (result === 'ok') {
            if (change.type === 'photo' && change.deleted) deletedPhotos.push(change.id)
            continue
          }
          if (result !== 'outdated') rejected.push({ id: change.id, reason: result })
          // The device may already be past this record's seq, so send the valid version again.
          const current = find(change.id)
          if (!current || current.group_id !== user.groupId) continue
          if (current.type === 'trace' && current.created_by !== user.id) continue
          corrections.push(toEntity(current))
        }
        return changedSince.all(user.groupId, request.cursor, user.id, PULL_LIMIT) as unknown as Row[]
      })
      deletedPhotos.forEach(onPhotoDeleted)

      return {
        cursor: rows.at(-1)?.seq ?? request.cursor,
        more: rows.length === PULL_LIMIT,
        entities: [...corrections, ...rows.map(toEntity)],
        rejected,
      }
    },

    findPhoto(user: User, id: string): Entity<'photo'> | undefined {
      const row = find(id)
      if (!row || row.group_id !== user.groupId || row.type !== 'photo' || row.deleted) return undefined
      return toEntity(row) as Entity<'photo'>
    },
  }
}
