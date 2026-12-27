<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import Route from '@lucide/svelte/icons/route'
  import Square from '@lucide/svelte/icons/square'
  import MapView from '../components/MapView.svelte'
  import MomentList from '../components/MomentList.svelte'
  import { localDay, localTime } from '../lib/day.ts'
  import { formatDay, formatDistance, formatDuration, t } from '../lib/i18n.svelte.ts'
  import { momentsOn, spotsOf } from '../lib/journey.ts'
  import { isNative } from '../lib/platform.ts'
  import { now, recorder, startTrace } from '../lib/recorder.svelte.ts'
  import { go } from '../lib/router.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { markersOf } from '../lib/spots.ts'
  import { store } from '../lib/store.svelte.ts'
  import { buildTrace, lengthOf } from '../lib/trace.ts'
  import { toasts } from '../lib/ui.svelte.ts'
  import type { Place, TraceItem } from '../lib/view.ts'

  let stopping = $state(false)

  const since = $derived(recorder.since)
  const here = $derived(recorder.points.at(-1) ?? null)
  const running = $derived(since ? buildTrace(recorder.points, since, now.time) : null)
  const path = $derived(running?.points.map(([lat, lng]) => ({ lat, lng })) ?? [])
  const moments = $derived(
    since
      ? momentsOn(store.view, session.userId, { startedAt: since, endedAt: now.time }).filter(
          ({ time }) => time !== null && time >= since,
        )
      : [],
  )
  /** Goes to the first position. After that the map stays where the person moves it. */
  let focus = $state.raw<{ place: Place } | null>(null)
  $effect(() => {
    if (!here) focus = null
    else focus ??= { place: here }
  })

  const areasOf = (trace: TraceItem) =>
    [...new Set(momentsOn(store.view, session.userId, trace).map(({ climb }) => climb.area.name))].join(', ')

  async function stop() {
    stopping = true
    try {
      const id = await recorder.finish()
      if (id) go(`/trace/${id}`)
      else toasts.show({ text: t('traceNothing') })
    } catch (error) {
      console.error(error)
      toasts.show({ text: t('saveFailed'), error: true })
    } finally {
      stopping = false
    }
  }
</script>

<div class="page stack">
  <a class="soft small back" href="#/logbook"><ChevronLeft size={18} />{t('logbook')}</a>
  <h1>{t('traces')}</h1>
  {#if since}
    <section class="card stack" aria-label={t('traceRunning')}>
      <div class="row spread wrap">
        <h2>{t('traceRunning')}</h2>
        <p class="mono small">
          {formatDuration(Math.max(0, now.time - since))}{running ? `, ${formatDistance(lengthOf(running))}` : ''}
        </p>
      </div>
      <div class="map">
        <MapView
          markers={markersOf(spotsOf(moments, running))}
          lines={[{ kind: 'trace', points: path }]}
          head={here}
          {focus}
        />
      </div>
      {#if !here}<p class="small">{t('waitingForGps')}</p>{/if}
      <button type="button" class="button primary" disabled={stopping} onclick={stop}>
        <Square size={16} fill="currentColor" />{t('stopTrace')}
      </button>
      <p class="soft small">{isNative ? t('traceHintApp') : t('traceHintBrowser')}</p>
      {#if moments.length}<MomentList {moments} />{/if}
    </section>
  {:else}
    <section class="card stack">
      <p>{t('traceText')}</p>
      <div><button type="button" class="button primary" onclick={startTrace}><Route size={18} />{t('startTrace')}</button></div>
      <p class="soft small">{isNative ? t('traceHintApp') : t('traceHintBrowser')}</p>
    </section>
  {/if}
  {#if store.view.traces.length}
    <ul>
      {#each store.view.traces as trace (trace.id)}
        <li>
          <a href="#/trace/{trace.id}">
            <span class="name">{areasOf(trace) || t('trace')}</span>
            <span class="soft small">
              {formatDay(localDay(trace.startedAt))}, {localTime(trace.startedAt)}–{localTime(trace.endedAt)}, {formatDistance(
                lengthOf(trace),
              )}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .page {
    width: 100%;
    max-width: 720px;
    padding-top: 12px;
  }
  .back {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 44px;
    margin: 0 0 -12px -5px;
    text-decoration: none;
  }
  .map {
    height: 320px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  li + li {
    border-top: 1px solid var(--hairline);
  }
  li a {
    display: grid;
    align-content: center;
    min-height: 60px;
    padding: 8px 6px;
    border-radius: var(--radius-s);
    text-decoration: none;
  }
  li a:hover {
    background: var(--panel);
  }
  .name {
    font-weight: 600;
  }
</style>
