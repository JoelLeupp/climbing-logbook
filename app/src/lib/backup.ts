import { ENTITY_TYPES, PERSONAL_TYPES, schemas, type Entity } from '@logbook/shared'
import { strFromU8, strToU8, unzip, zip, type AsyncZippable } from 'fflate'
import { db, type LocalEntity } from './db.ts'
import { session } from './session.svelte.ts'
import { toUuid } from './uuid.ts'
import { scheduleSync } from './sync.svelte.ts'

interface Manifest {
  app: 'climbing-logbook'
  version: 1
  userId: string
  entities: Entity[]
}

/** A zip with logbook.json and every photo that is on this device. */
export async function exportBackup(): Promise<Blob> {
  const entities = await db.entities.filter((entity) => !entity.deleted).toArray()
  const manifest: Manifest = {
    app: 'climbing-logbook',
    version: 1,
    userId: session.userId,
    entities: entities.map(({ dirty: _, error: __, ...entity }) => entity),
  }
  const files: AsyncZippable = { 'logbook.json': strToU8(JSON.stringify(manifest, null, 2)) }
  for (const { id, blob } of await db.files.toArray()) {
    files[`media/${id}`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }]
  }
  const data = await new Promise<Uint8Array>((resolve, reject) =>
    zip(files, (error, result) => (error ? reject(error) : resolve(result))),
  )
  return new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}

/**
 * Adds a backup to this logbook and returns how many records were new or newer.
 * A backup from another account gets new ids, because the server may already know the old ones
 * in another group. They are derived, so importing the same file twice adds nothing.
 */
export async function importBackup(file: Blob): Promise<number> {
  const files = await new Promise<Record<string, Uint8Array>>((resolve, reject) =>
    file.arrayBuffer().then((buffer) =>
      unzip(new Uint8Array(buffer), (error, result) => (error ? reject(error) : resolve(result))),
    reject),
  )
  const manifest = JSON.parse(strFromU8(files['logbook.json'] ?? new Uint8Array())) as Manifest
  if (manifest.app !== 'climbing-logbook' || manifest.version !== 1) throw new Error('Not a logbook backup')

  const me = session.userId
  const members = new Set(session.group?.members.map((member) => member.id))
  const sameOwner = manifest.userId === me
  const newId = (id: string) => (sameOwner ? id : deriveId(`${me}:${id}`))

  const imported: LocalEntity[] = []
  const blobs = new Map<string, Blob>()
  for (const entity of manifest.entities) {
    if (!ENTITY_TYPES.includes(entity.type)) continue
    const own = entity.createdBy === manifest.userId
    // Logs, comments and the like of people who are not in this group would have no owner here.
    if (PERSONAL_TYPES.includes(entity.type) && !own) {
      if (!sameOwner || !members.has(entity.createdBy)) continue
    }
    const data: Record<string, unknown> = { ...entity.data }
    for (const key of ['areaId', 'sectorId', 'climbId', 'logId', 'parentId']) {
      if (typeof data[key] === 'string') data[key] = newId(data[key])
    }
    const parsed = schemas[entity.type].safeParse(data)
    if (!parsed.success) continue
    const id = newId(entity.id)
    imported.push({
      id,
      type: entity.type,
      data: parsed.data,
      createdBy: own || !sameOwner ? me : entity.createdBy,
      updatedBy: me,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      deleted: false,
      dirty: 1,
    })
    const media = files[`media/${entity.id}`]
    if (parsed.data && 'mime' in parsed.data && media) {
      blobs.set(id, new Blob([media as Uint8Array<ArrayBuffer>], { type: parsed.data.mime }))
    }
  }

  let changed = 0
  await db.transaction('rw', db.entities, db.files, async () => {
    for (const entity of imported) {
      const existing = await db.entities.get(entity.id)
      // Restoring something that was deleted counts as an edit made now.
      if (existing?.deleted) entity.updatedAt = Math.max(Date.now(), existing.updatedAt + 1)
      if (!existing || existing.updatedAt < entity.updatedAt) {
        await db.entities.put(entity)
        changed++
      }
      const blob = blobs.get(entity.id)
      if (blob && !(await db.files.get(entity.id))) await db.files.put({ id: entity.id, blob, uploaded: 0 })
    }
  })
  scheduleSync()
  return changed
}

/** The same input always gives the same UUID. Not for security, only to recognise a repeated import. */
function deriveId(input: string): string {
  const lanes = [0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f]
  for (let i = 0; i < input.length; i++) {
    for (let lane = 0; lane < 4; lane++) {
      const mixed = Math.imul(lanes[lane]! ^ input.charCodeAt(i) ^ lanes[(lane + 1) % 4]!, 0x5bd1e995 + lane * 2)
      lanes[lane] = mixed ^ (mixed >>> 15)
    }
  }
  return toUuid(new Uint8Array(Uint32Array.from(lanes).buffer), 8)
}
