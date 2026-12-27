import type { Log } from '@logbook/shared'

/** The local day of a point in time as YYYY-MM-DD. */
export function localDay(time: number): string {
  const offset = new Date(time).getTimezoneOffset() * 60_000
  return new Date(time - offset).toISOString().slice(0, 10)
}

/** Local time as HH:MM. */
export function localTime(time: number): string {
  const date = new Date(time)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/**
 * When a climb was logged on that day. People tap Flash at the foot of the climb, so the moment of the
 * tap counts until they correct it. An entry added on a later day has no time.
 */
export function timeOf(log: Pick<Log, 'date' | 'time'> & { createdAt: number }): number | null {
  if (log.time === null) return null
  if (log.time) return new Date(`${log.date}T${log.time}`).getTime()
  return localDay(log.createdAt) === log.date ? log.createdAt : null
}
