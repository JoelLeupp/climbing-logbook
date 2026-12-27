import type { Marker } from '../components/MapView.svelte'
import { localTime } from './day.ts'
import type { spotsOf } from './journey.ts'

/** "14:32 Moosdach" for one climb, "14:32–16:10" and their number for several in one place. */
export function markersOf(spots: ReturnType<typeof spotsOf>): Marker[] {
  return spots.map(({ place, moments }) => {
    const { climb } = moments[0]!
    const times = [...new Set(moments.flatMap(({ time }) => (time === null ? [] : [localTime(time)])))]
    const span = times.length > 1 ? `${times[0]}–${times.at(-1)}` : (times[0] ?? '')
    const alone = moments.length === 1
    return {
      ...place,
      id: moments[0]!.log.id,
      label: alone ? `${span} ${climb.name}`.trim() : span || climb.sector.name,
      count: alone ? undefined : moments.length,
      small: alone,
      href: alone ? `/climb/${climb.id}` : `/sector/${climb.sector.id}`,
    }
  })
}
