import type { Line, Marker } from '../components/MapView.svelte'
import { formatDay, t } from './i18n.svelte.ts'
import { session } from './session.svelte.ts'
import { remembered, toasts } from './ui.svelte.ts'
import { distance, type ClimbItem } from './view.ts'
import { SAME_SPOT, webOf } from './web.ts'

const shown = remembered<'on' | 'off'>('trace', 'off')

/**
 * What a map shows while "show trace" is on: how many ascents the person has at each place, when they
 * were last there, and lines in the order they climbed. `others` stay visible, but pale.
 */
export class Trace {
  constructor(
    private climbs: () => ClimbItem[],
    private by: 'area' | 'spot',
    private others: () => Marker[],
  ) {}

  private web = $derived.by(() => webOf(this.climbs(), session.userId, this.by))
  private on = $derived(shown.value === 'on' && this.web.knots.length > 0)

  /** Undefined hides the button, because there is nothing to connect yet. */
  get shown(): boolean | undefined {
    return this.web.knots.length ? this.on : undefined
  }
  set shown(value: boolean | undefined) {
    shown.value = value ? 'on' : 'off'
    if (value && !this.web.strands.length) toasts.show({ text: t('traceOnePlace') })
  }

  markers = $derived.by((): Marker[] => {
    if (!this.on) return this.others()
    const knots = this.web.knots.map(({ place, moments }): Marker => {
      const { climb, log } = moments.at(-1)!
      const only = moments.every((moment) => moment.climb === climb)
      const [label, href] =
        this.by === 'area'
          ? [climb.area.name, `/area/${climb.area.id}`]
          : only
            ? [climb.name, `/climb/${climb.id}`]
            : [climb.sector.name, `/sector/${climb.sector.id}`]
      return { id: log.id, lat: place.lat, lng: place.lng, label, href, count: moments.length, note: formatDay(log.date) }
    })
    // Inside an area, its own pale marker would only cover the web.
    const rest = this.others().filter(
      (other) => !(this.by === 'spot' && other.dim) && knots.every((knot) => distance(knot, other) > SAME_SPOT),
    )
    return [...rest.map((other) => ({ ...other, count: undefined, small: true, dim: true })), ...knots]
  })

  lines = $derived.by((): Line[] =>
    this.on ? this.web.strands.map(({ from, to, times }) => ({ points: [from, to], times })) : [],
  )
}
