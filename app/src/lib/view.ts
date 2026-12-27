import {
  gradeRank,
  isSend,
  type Area,
  type Cheer,
  type Climb,
  type Comment,
  type DataByType,
  type Entity,
  type EntityType,
  type Log,
  type LogStatus,
  type Photo,
  type Sector,
  type Trace,
} from '@logbook/shared'

type Base = Pick<Entity, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
export type CheerItem = Cheer & Base
export type LogItem = Log & Base & { cheers: CheerItem[] }
export type CommentItem = Comment & Base
export type PhotoItem = Photo & Base
export type TraceItem = Trace & Base
export type AreaItem = Area & Base & { sectors: SectorItem[]; climbs: ClimbItem[] }
export type SectorItem = Sector & Base & { area: AreaItem; climbs: ClimbItem[] }
export type ClimbItem = Climb &
  Base & {
    area: AreaItem
    sector: SectorItem
    /** Newest first. */
    logs: LogItem[]
    comments: CommentItem[]
    /** What the current user has done with it, best result first: flash, redpoint, project, todo. */
    mine: LogStatus | null
  }

export interface View {
  areas: AreaItem[]
  area: Map<string, AreaItem>
  sector: Map<string, SectorItem>
  climb: Map<string, ClimbItem>
  climbs: ClimbItem[]
  photos: Map<string, PhotoItem[]>
  /** The person's own, newest first. */
  traces: TraceItem[]
  tags: string[]
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
export const byHardest = (a: ClimbItem, b: ClimbItem) => gradeRank(b.grade) - gradeRank(a.grade) || byName(a, b)
export const byNewest = (a: LogItem, b: LogItem) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt

/** Turns flat records into the tree the screens show. Children of deleted parents drop out. */
export function buildView(entities: Entity[], userId: string): View {
  const pick = <T extends EntityType>(type: T): (DataByType[T] & Base)[] =>
    entities
      .filter((entity) => entity.type === type && !entity.deleted)
      .map(({ id, createdBy, updatedBy, createdAt, updatedAt, data }) => ({
        ...(data as DataByType[T]),
        id,
        createdBy,
        updatedBy,
        createdAt,
        updatedAt,
      }))

  const area = new Map<string, AreaItem>()
  for (const item of pick('area')) area.set(item.id, { ...item, sectors: [], climbs: [] })

  const sector = new Map<string, SectorItem>()
  for (const item of pick('sector')) {
    const parent = area.get(item.areaId)
    if (!parent) continue
    const full: SectorItem = { ...item, area: parent, climbs: [] }
    sector.set(item.id, full)
    parent.sectors.push(full)
  }

  const climb = new Map<string, ClimbItem>()
  for (const item of pick('climb')) {
    const parent = sector.get(item.sectorId)
    if (!parent) continue
    const full: ClimbItem = { ...item, sector: parent, area: parent.area, logs: [], comments: [], mine: null }
    climb.set(item.id, full)
    parent.climbs.push(full)
    parent.area.climbs.push(full)
  }

  const log = new Map<string, LogItem>()
  for (const item of pick('log')) {
    const full: LogItem = { ...item, cheers: [] }
    log.set(item.id, full)
    climb.get(item.climbId)?.logs.push(full)
  }
  for (const cheer of pick('cheer')) log.get(cheer.logId)?.cheers.push(cheer)
  for (const comment of pick('comment')) climb.get(comment.climbId)?.comments.push(comment)

  const photos = new Map<string, PhotoItem[]>()
  for (const photo of pick('photo')) photos.set(photo.parentId, [...(photos.get(photo.parentId) ?? []), photo])
  for (const list of photos.values()) list.sort((a, b) => b.createdAt - a.createdAt)

  const climbs = [...climb.values()].sort(byHardest)
  for (const item of climbs) {
    item.logs.sort(byNewest)
    item.comments.sort((a, b) => a.createdAt - b.createdAt)
    const own = new Set(item.logs.filter((log) => log.createdBy === userId).map((log) => log.status))
    item.mine = (['flash', 'redpoint', 'project', 'todo'] as const).find((status) => own.has(status)) ?? null
  }
  for (const parent of [...area.values(), ...sector.values()]) parent.climbs.sort(byHardest)
  for (const parent of area.values()) parent.sectors.sort(byName)

  return {
    areas: [...area.values()].sort(byName),
    area,
    sector,
    climb,
    climbs,
    photos,
    traces: pick('trace')
      .filter((trace) => trace.createdBy === userId && trace.points.length > 1)
      .sort((a, b) => b.startedAt - a.startedAt),
    tags: [...new Set(climbs.flatMap((item) => item.tags))].sort(),
  }
}

export interface Place {
  lat: number
  lng: number
}

/** A climb without its own position is shown at its sector, a sector without one at its area. */
export function placeOf(item: ClimbItem | SectorItem | AreaItem): Place {
  if (item.lat !== null && item.lng !== null) return { lat: item.lat, lng: item.lng }
  return placeOf('sector' in item ? item.sector : (item as SectorItem).area)
}

/** Name of an area, sector or climb, or an exact grade. */
export function search(view: View, input: string): (AreaItem | SectorItem | ClimbItem)[] {
  const fold = (value: string) =>
    value
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
  const query = fold(input.trim())
  if (!query) return []
  const matches = (item: { name: string }) => fold(item.name).includes(query)
  return [
    ...view.areas.filter(matches),
    ...[...view.sector.values()].filter(matches).sort(byName),
    ...view.climbs.filter((climb) => matches(climb) || climb.grade === query),
  ]
}

export interface Stats {
  sent: { climb: ClimbItem; log: LogItem }[]
  hardestFlash?: { climb: ClimbItem; log: LogItem }
  hardestRedpoint?: { climb: ClimbItem; log: LogItem }
  projects: { climb: ClimbItem; attempts: number }[]
  todos: ClimbItem[]
  days: number
}

/** Each climb counts once as sent, however often it was repeated. */
export function statsOf(climbs: ClimbItem[], userId: string): Stats {
  const stats: Stats = { sent: [], projects: [], todos: [], days: 0 }
  const days = new Set<string>()
  for (const climb of climbs) {
    const logs = climb.logs.filter((log) => log.createdBy === userId)
    for (const log of logs) if (log.status !== 'todo') days.add(log.date)
    const sends = logs.filter((log) => isSend(log.status))
    const send = sends.find((log) => log.status === 'flash') ?? sends.at(-1)
    if (send) {
      stats.sent.push({ climb, log: send })
    } else if (logs.some((log) => log.status === 'project')) {
      stats.projects.push({ climb, attempts: totalAttempts(logs) })
    } else if (logs.length) {
      stats.todos.push(climb)
    }
  }
  const hardest = (status: LogStatus) =>
    stats.sent
      .filter(({ climb, log }) => log.status === status && climb.grade)
      .sort((a, b) => gradeRank(b.climb.grade) - gradeRank(a.climb.grade) || byNewest(a.log, b.log))[0]
  stats.hardestFlash = hardest('flash')
  stats.hardestRedpoint = hardest('redpoint')
  stats.days = days.size
  return stats
}

export const totalAttempts = (logs: LogItem[]) => logs.reduce((sum, log) => sum + (log.attempts ?? 0), 0)

/** Metres between two points. */
export function distance(a: Place, b: Place): number {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
}
