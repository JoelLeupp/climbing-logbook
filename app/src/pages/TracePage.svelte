<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import Film from '../components/Film.svelte'
  import MapView from '../components/MapView.svelte'
  import MomentList from '../components/MomentList.svelte'
  import Player from '../components/Player.svelte'
  import { localDay, localTime } from '../lib/day.ts'
  import { formatDay, formatDistance, formatDuration, t } from '../lib/i18n.svelte.ts'
  import { momentsOn, spotsOf } from '../lib/journey.ts'
  import { markersOf } from '../lib/spots.ts'
  import { go } from '../lib/router.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { remove, save, store } from '../lib/store.svelte.ts'
  import { lengthOf, pathUntil } from '../lib/trace.ts'
  import { toasts } from '../lib/ui.svelte.ts'
  import type { TraceItem } from '../lib/view.ts'

  let { trace }: { trace: TraceItem } = $props()

  const DURATION = 25_000

  // Shows the whole day first. Play starts it from the morning.
  let time = $state(DURATION)
  const clock = $derived(trace.startedAt + (trace.endedAt - trace.startedAt) * (time / DURATION))
  const path = $derived(pathUntil(trace, clock))

  const moments = $derived(momentsOn(store.view, session.userId, trace))
  const ended = $derived(time >= DURATION)
  const count = $derived(ended ? moments.length : moments.filter((moment) => moment.time !== null && moment.time <= clock).length)
  const markers = $derived(markersOf(spotsOf(moments.slice(0, count), trace)))
  const focus = $derived.by(() => {
    const lats = trace.points.map(([lat]) => lat)
    const lngs = trace.points.map(([, lng]) => lng)
    const bounds: [[number, number], [number, number]] = [
      [Math.min(...lats), Math.min(...lngs)],
      [Math.max(...lats), Math.max(...lngs)],
    ]
    return { place: path[0]!, bounds }
  })

  async function destroy() {
    const { id, startedAt, endedAt, points } = $state.snapshot(trace) as TraceItem
    go('/trace', { replace: true })
    // The positions go at once, not only from the screen.
    await save('trace', { startedAt, endedAt, points: [] }, id)
    await remove(id)
    toasts.show({
      text: t('traceDeleted'),
      actions: [{ label: t('undo'), run: () => void save('trace', { startedAt, endedAt, points }, id) }],
    })
  }
</script>

<Film>
  {#snippet map()}
    <MapView {markers} lines={[{ kind: 'trace', points: path }]} head={path.at(-1)} {focus} />
  {/snippet}
  <div class="row spread">
    <a class="soft small back" href="#/trace"><ChevronLeft size={18} />{t('traces')}</a>
    <button type="button" class="button icon" aria-label={t('delete')} title={t('delete')} onclick={destroy}>
      <Trash2 size={18} />
    </button>
  </div>
  <div class="row spread wrap">
    <h1>{formatDay(localDay(trace.startedAt))}</h1>
    <p class="small soft">{formatDistance(lengthOf(trace))}, {formatDuration(trace.endedAt - trace.startedAt)}</p>
  </div>
  <div>
    <Player bind:time duration={DURATION} label={localTime(clock)} />
    <p class="mono clock" aria-hidden="true">{localTime(clock)}</p>
  </div>
  <div class="moments">
    {#if moments.length}<MomentList {moments} />{:else}<p class="soft">{t('climbedNothing')}</p>{/if}
  </div>
</Film>

<style>
  .back {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-left: -5px;
    text-decoration: none;
  }
  h1 {
    font-size: 1.35rem;
  }
  .clock {
    text-align: center;
    font-weight: 600;
  }
  @media (max-width: 859px) {
    .moments {
      max-height: 180px;
      overflow-y: auto;
      scrollbar-width: thin;
    }
  }
</style>
