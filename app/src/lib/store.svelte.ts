import { schemas, type DataByType, type EntityType } from '@logbook/shared'
import { liveQuery } from 'dexie'
import { db, deleteFiles, type LocalEntity } from './db.ts'
import { uuid } from './uuid.ts'
import { buildView } from './view.ts'
import { session } from './session.svelte.ts'
import { scheduleSync } from './sync.svelte.ts'

/**
 * The whole logbook in memory, refreshed whenever the local database changes (also from
 * another tab or a sync). A few thousand records at most, so there is nothing to page.
 */
class Store {
  private entities = $state.raw<LocalEntity[]>([])
  ready = $state(false)

  view = $derived(buildView(this.entities, session.userId))
  pending = $derived(this.entities.filter((entity) => entity.dirty && !entity.error).length)
  refused = $derived(this.entities.filter((entity) => entity.error).length)

  /** The logbook as it looks once this record is in it, without waiting for the refresh. */
  viewWith(entity: LocalEntity) {
    return buildView([...this.entities.filter(({ id }) => id !== entity.id), entity], session.userId)
  }

  start() {
    liveQuery(() => db.entities.toArray()).subscribe((entities) => {
      this.entities = entities
      this.ready = true
    })
  }
}

export const store = new Store()

/** Creates a record, or replaces the data of an existing one. Returns its id. */
export async function save<T extends EntityType>(type: T, data: DataByType[T], id?: string): Promise<string> {
  const clean = schemas[type].parse($state.snapshot(data)) as DataByType[T]
  const existing = id ? await db.entities.get(id) : undefined
  const now = Date.now()
  const entity: LocalEntity = {
    id: id ?? uuid(),
    type,
    data: clean,
    createdBy: existing?.createdBy ?? session.userId,
    updatedBy: session.userId,
    createdAt: existing?.createdAt ?? now,
    // Always newer than the version it replaces, whatever the clock says.
    updatedAt: Math.max(now, (existing?.updatedAt ?? 0) + 1),
    deleted: false,
    dirty: 1,
  }
  await db.entities.put(entity)
  scheduleSync()
  return entity.id
}

/**
 * Marks a record as deleted. What hangs below it is left alone and simply no longer shown,
 * which is why `undelete` brings everything back.
 */
export const remove = (id: string) => setDeleted(id, true)
export const undelete = (id: string) => setDeleted(id, false)

async function setDeleted(id: string, deleted: boolean) {
  const entity = await db.entities.get(id)
  if (!entity) return
  await db.entities.put({
    ...entity,
    deleted,
    updatedBy: session.userId,
    updatedAt: Math.max(Date.now(), entity.updatedAt + 1),
    dirty: 1,
    error: undefined,
  })
  if (deleted && entity.type === 'photo') await deleteFiles(id)
  scheduleSync()
}
