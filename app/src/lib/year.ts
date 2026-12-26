import { GRADE_TIERS, gradeRank, gradeTier, isSend } from '@logbook/shared'
import { localDay } from './day.ts'
import type { AreaItem, ClimbItem, LogItem, PhotoItem, View } from './view.ts'

interface Entry {
  climb: ClimbItem
  log: LogItem
}
export interface Year {
  days: number
  climbs: number
  flashes: number
  areas: number
  hardestRoute?: Entry
  hardestBoulder?: Entry
  favourite?: { area: AreaItem; days: number }
  /** Climbs per colour band, easiest first. */
  tiers: number[]
  /** Pictures without videos, the ones worth showing first. */
  photos: PhotoItem[]
}

const entriesOf = (view: View, userId: string): Entry[] =>
  view.climbs.flatMap((climb) =>
    climb.logs
      .filter((log) => log.createdBy === userId && log.status !== 'todo')
      .map((log) => ({ climb, log })),
  )

/** The years with entries, newest first. */
export const yearsOf = (view: View, userId: string): string[] =>
  [...new Set(entriesOf(view, userId).map(({ log }) => log.date.slice(0, 4)))].sort().reverse()

export function yearOf(view: View, userId: string, year: string): Year {
  const inYear = (day: string) => day.startsWith(`${year}-`)
  const entries = entriesOf(view, userId).filter(({ log }) => inYear(log.date))
  const sends = entries.filter(({ log }) => isSend(log.status))
  // view.climbs is sorted by grade, so the first one is the hardest.
  const hardest = (kind: 'route' | 'boulder') =>
    sends.find(({ climb }) => climb.kind === kind && climb.grade !== null)

  const areas = new Map<AreaItem, Set<string>>()
  for (const { climb, log } of entries) {
    areas.set(climb.area, (areas.get(climb.area) ?? new Set()).add(log.date))
  }
  const [favourite] = [...areas].sort((a, b) => b[1].size - a[1].size || a[0].name.localeCompare(b[0].name))
  const climbs = [...new Set(sends.map(({ climb }) => climb))]

  const cheered = new Map(entries.map(({ log }) => [log.id, log.cheers.length]))
  const photos = [...new Set(entries.map(({ climb }) => climb))].flatMap((climb) => [
    ...climb.logs
      .filter((log) => cheered.has(log.id))
      .flatMap((log) => view.photos.get(log.id) ?? [])
      .map((photo) => ({ photo, climb })),
    ...(view.photos.get(climb.id) ?? [])
      .filter((photo) => photo.createdBy === userId && inYear(localDay(photo.createdAt)))
      .map((photo) => ({ photo, climb })),
  ])
  const cheers = (photo: PhotoItem) => cheered.get(photo.parentId) ?? 0

  return {
    days: new Set(entries.map(({ log }) => log.date)).size,
    climbs: climbs.length,
    flashes: sends.filter(({ log }) => log.status === 'flash').length,
    areas: areas.size,
    hardestRoute: hardest('route'),
    hardestBoulder: hardest('boulder'),
    favourite: favourite && { area: favourite[0], days: favourite[1].size },
    tiers: GRADE_TIERS.map(({ tier }) => climbs.filter((climb) => gradeTier(climb.grade) === tier).length),
    photos: photos
      .filter(({ photo }) => photo.mime.startsWith('image/'))
      .sort((a, b) => cheers(b.photo) - cheers(a.photo) || gradeRank(b.climb.grade) - gradeRank(a.climb.grade))
      .map(({ photo }) => photo),
  }
}
