import type { Trace } from '@logbook/shared'
import type { Marker } from '../components/MapView.svelte'
import { spotsOf, type Moment } from './journey.ts'

/** "2 Moosdach" for the second climb of the day, "2–4" and the sector for several in one place. */
export function markersOf(moments: Moment[], trace: Trace | null): Marker[] {
  return spotsOf(moments, trace).map(({ place, moments: here }) => {
    const { climb, log } = here[0]!
    const order = here.map((moment) => moments.indexOf(moment) + 1)
    const inARow = order.length > 1 && order.at(-1)! - order[0]! === order.length - 1
    const alone = here.length === 1
    return {
      ...place,
      id: log.id,
      label: `${inARow ? `${order[0]}–${order.at(-1)}` : order.join(', ')} ${alone ? climb.name : climb.sector.name}`,
      small: true,
      href: alone ? `/climb/${climb.id}` : `/sector/${climb.sector.id}`,
    }
  })
}
