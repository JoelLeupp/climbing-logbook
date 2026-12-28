import type { Entity, EntityType, RejectReason, Session } from '@logbook/shared'
import Dexie, { type Table } from 'dexie'

export interface LocalEntity<T extends EntityType = EntityType> extends Entity<T> {
  /** 1 while the server has not confirmed this version. */
  dirty: 0 | 1
  /** The server refused it. Kept on the device, not sent again until edited. */
  error?: RejectReason
}

export interface LocalFile {
  /** The id of the photo record, or `posterId` of it. The same as its path on the server. */
  id: string
  blob: Blob
  uploaded: 0 | 1
}

/** One position of the trace that is being recorded. */
export interface RecordedPoint {
  /** Milliseconds since 1970. As the key, it drops positions that arrive twice. */
  time: number
  lat: number
  lng: number
  accuracy: number
}

interface Meta {
  localUserId: string
  /** Chosen "only on this device" on the welcome screen. */
  localOnly: boolean
  session: Session & { server: string; expired?: boolean }
  cursor: number
  /** When the running trace was started. */
  tracingSince: number | null
}

class LogbookDb extends Dexie {
  entities!: Table<LocalEntity, string>
  files!: Table<LocalFile, string>
  /** Only of the running trace. Finishing it turns them into one record. */
  points!: Table<RecordedPoint, number>
  meta!: Table<{ key: string; value: unknown }, string>

  constructor() {
    super('climbing-logbook')
    this.version(1).stores({ entities: 'id, dirty', files: 'id, uploaded', meta: 'key' })
    this.version(2).stores({ points: 'time' })
  }

  async getMeta<K extends keyof Meta>(key: K): Promise<Meta[K] | undefined> {
    return (await this.meta.get(key))?.value as Meta[K] | undefined
  }
  async setMeta<K extends keyof Meta>(key: K, value: Meta[K]) {
    await this.meta.put({ key, value })
  }
}

export const db = new LogbookDb()

/** The small picture that stands for a video until somebody opens it. */
export const posterId = (id: string) => `${id}/poster`

/** The photo record a file belongs to. */
export const recordOf = (fileId: string) => fileId.split('/')[0]!

export const deleteFiles = (id: string) => db.files.bulkDelete([id, posterId(id)])
