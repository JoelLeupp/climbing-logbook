import { gradeRank, isSend, type Climb } from '@logbook/shared'
import type { ClimbItem, LogItem, SectorItem, View } from './view.ts'

export const LADDER_GRADES = ['4a', '5a', '6a', '6b', '6c', '7a', '7b', '7c', '8a', '8b', '8c', '9a']
export const LADDER_STYLES = ['sent', 'flash', 'solid'] as const
/** "Solid" at a grade means this many different climbs of it or harder. */
export const SOLID = 5
/** Smaller sectors are too easy to complete. */
export const SECTOR_MIN = 5
const STUBBORN_ATTEMPTS = 10
const FLASHES_A_DAY = 5
const YEAR_MS = 365 * 86_400_000

export type BadgeId =
  | 'stubborn'
  | 'comeback'
  | 'areas5'
  | 'areas10'
  | 'areas25'
  | 'sector'
  | 'pioneer'
  | 'everyone'
  | 'newYear'
  | 'flashDay'

interface Progress {
  id: string
  have: number
  need: number
  /** The day it was reached, null while it is open. */
  earned: string | null
  /** The climb that did it. */
  climb?: ClimbItem
}
export interface Step extends Progress {
  type: 'step'
  kind: Climb['kind']
  style: (typeof LADDER_STYLES)[number]
  grade: string
}
export interface Badge extends Progress {
  type: 'badge'
  badge: BadgeId
  /** The sector closest to being complete. */
  sector?: SectorItem
}
export type Achievement = Step | Badge

interface Done {
  climb: ClimbItem
  log: LogItem
}
const oldest = (a: Done, b: Done) => a.log.date.localeCompare(b.log.date) || a.log.createdAt - b.log.createdAt
const firstOf = (climb: ClimbItem, userId: string, matches: (log: LogItem) => boolean): Done[] =>
  climb.logs
    .filter((log) => log.createdBy === userId && matches(log))
    .map((log) => ({ climb, log }))
    .sort(oldest)
    .slice(0, 1)
const isSent = (log: LogItem) => isSend(log.status)

/**
 * Everything a person has reached or can reach. Calculated from the log like all statistics, so old
 * entries count, and a corrected entry corrects the achievements too.
 */
export function achievementsOf(view: View, userId: string, memberIds: string[]): Achievement[] {
  const sends = view.climbs.flatMap((climb) => firstOf(climb, userId, isSent)).sort(oldest)
  const flashes = view.climbs
    .flatMap((climb) => firstOf(climb, userId, (log) => log.status === 'flash'))
    .sort(oldest)
  return [...steps(sends, flashes), ...badges(view, userId, memberIds, sends, flashes)]
}

/** Reached with the entry number `need` of a list in order of time. */
function counted(done: Done[], need: number) {
  const last = done[need - 1]
  return { have: Math.min(done.length, need), need, earned: last?.log.date ?? null, climb: last?.climb }
}
const once = (done: Done | undefined) => counted(done ? [done] : [], 1)

function steps(sends: Done[], flashes: Done[]): Step[] {
  return (['route', 'boulder'] as const).flatMap((kind) =>
    LADDER_STYLES.flatMap((style) =>
      LADDER_GRADES.map((grade): Step => {
        const done = (style === 'flash' ? flashes : sends).filter(
          ({ climb }) => climb.kind === kind && gradeRank(climb.grade) >= gradeRank(grade),
        )
        const id = `${kind}-${style}-${grade}`
        return { type: 'step', id, kind, style, grade, ...counted(done, style === 'solid' ? SOLID : 1) }
      }),
    ),
  )
}

function badges(view: View, userId: string, memberIds: string[], sends: Done[], flashes: Done[]): Badge[] {
  const badge = (id: BadgeId, progress: Omit<Badge, 'type' | 'id' | 'badge'>): Badge => ({
    type: 'badge',
    id,
    badge: id,
    ...progress,
  })
  /** What the person had logged on the climb until it went. */
  const before = ({ climb, log }: Done) =>
    climb.logs.filter((other) => other.createdBy === userId && other.status !== 'todo' && other.date <= log.date)

  const stubborn = sends.find(
    (send) => before(send).reduce((sum, log) => sum + (log.attempts ?? 0), 0) >= STUBBORN_ATTEMPTS,
  )
  const comeback = sends.find((send) =>
    before(send).some((log) => Date.parse(send.log.date) - Date.parse(log.date) >= YEAR_MS),
  )

  const areas = view.areas
    .flatMap((area) =>
      area.climbs
        .flatMap((climb) => firstOf(climb, userId, (log) => log.status !== 'todo'))
        .sort(oldest)
        .slice(0, 1),
    )
    .sort(oldest)

  const sectors = [...view.sector.values()]
    .filter((sector) => sector.climbs.length >= SECTOR_MIN)
    .map((sector) => {
      const done = sends.filter(({ climb }) => climb.sector === sector)
      return { sector, ...counted(done, sector.climbs.length) }
    })
    .sort(
      (a, b) =>
        (a.earned ?? '9').localeCompare(b.earned ?? '9') || b.have / b.need - a.have / a.need || a.need - b.need,
    )

  const byDay = new Map<string, Done[]>()
  for (const flash of flashes) byDay.set(flash.log.date, [...(byDay.get(flash.log.date) ?? []), flash])
  const flashDays = [...byDay.values()]
  const flashDay =
    flashDays.find((day) => day.length >= FLASHES_A_DAY) ?? flashDays.sort((a, b) => b.length - a.length)[0] ?? []

  const result = [
    badge('stubborn', once(stubborn)),
    badge('comeback', once(comeback)),
    badge('areas5', counted(areas, 5)),
    badge('areas10', counted(areas, 10)),
    badge('areas25', counted(areas, 25)),
    badge('sector', sectors[0] ?? { have: 0, need: SECTOR_MIN, earned: null }),
    badge('newYear', once(sends.find(({ log }) => log.date.endsWith('-01-01')))),
    badge('flashDay', counted(flashDay, FLASHES_A_DAY)),
  ]
  if (memberIds.length < 2) return result

  const friends = memberIds.filter((id) => id !== userId)
  const followed = sends
    .map((send) => ({
      send,
      others: friends.flatMap((friend) => firstOf(send.climb, friend, isSent)).sort(oldest),
    }))
    .filter(({ others }) => others.length)
  const pioneer = followed
    .filter(({ send, others }) => send.log.date < others[0]!.log.date)
    .map(({ others }) => others[0]!)
    .sort(oldest)[0]
  const everyone = followed
    .map(({ send, others }) => [send, ...others].sort(oldest))
    .sort((a, b) => b.length - a.length || oldest(a.at(-1)!, b.at(-1)!))[0]
  return [
    ...result,
    badge('pioneer', once(pioneer)),
    badge('everyone', counted(everyone ?? [], memberIds.length)),
  ]
}

/** A first 7a also reaches 6c and everything below. Only the hardest step of each ladder is news. */
export function highlights(achievements: Achievement[]): Achievement[] {
  const earned = achievements.filter((item) => item.earned)
  return earned.filter(
    (item) =>
      item.type === 'badge' ||
      !earned.some(
        (other) =>
          other.type === 'step' &&
          other.kind === item.kind &&
          other.style === item.style &&
          gradeRank(other.grade) > gradeRank(item.grade),
      ),
  )
}

/** The open goals that are closest, one per ladder. */
export function nextGoals(achievements: Achievement[], count: number): Achievement[] {
  const seen = new Set<string>()
  return achievements
    .filter((item) => {
      if (item.earned || !item.have) return false
      const row = item.type === 'step' ? `${item.kind}-${item.style}` : item.badge.replace(/\d+/, '')
      if (seen.has(row)) return false
      seen.add(row)
      return true
    })
    .sort((a, b) => b.have / b.need - a.have / a.need)
    .slice(0, count)
}
