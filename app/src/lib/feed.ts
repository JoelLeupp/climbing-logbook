import { localDay } from './day.ts'
import type { AreaItem, ClimbItem, LogItem, PhotoItem, View } from './view.ts'

export interface Outing {
  id: string
  userId: string
  date: string
  area: AreaItem
  entries: { climb: ClimbItem; log: LogItem }[]
}

/** What each person did in one area on one day, newest first. Todos are plans, not news. */
export function outingsOf(view: View): Outing[] {
  const outings = new Map<string, Outing>()
  for (const climb of view.climbs) {
    for (const log of climb.logs) {
      if (log.status === 'todo') continue
      const id = `${log.date} ${log.createdBy} ${climb.area.id}`
      const outing = outings.get(id) ?? { id, userId: log.createdBy, date: log.date, area: climb.area, entries: [] }
      outing.entries.push({ climb, log })
      outings.set(id, outing)
    }
  }
  const latest = (outing: Outing) => Math.max(...outing.entries.map(({ log }) => log.createdAt))
  return [...outings.values()].sort((a, b) => b.date.localeCompare(a.date) || latest(b) - latest(a))
}

/**
 * Photos of the entry itself, and those the person added to the climb on that day, because after a
 * one-tap flash that is where they go.
 */
export function photosOf(view: View, { climb, log }: { climb: ClimbItem; log: LogItem }): PhotoItem[] {
  return [
    ...(view.photos.get(log.id) ?? []),
    ...(view.photos.get(climb.id) ?? []).filter(
      (photo) => photo.createdBy === log.createdBy && localDay(photo.createdAt) === log.date,
    ),
  ]
}
