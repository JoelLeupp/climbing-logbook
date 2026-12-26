/** The local day of a point in time as YYYY-MM-DD. */
export function localDay(time: number): string {
  const offset = new Date(time).getTimezoneOffset() * 60_000
  return new Date(time - offset).toISOString().slice(0, 10)
}
