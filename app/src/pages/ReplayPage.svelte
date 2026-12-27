<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import Clapperboard from '@lucide/svelte/icons/clapperboard'
  import Images from '@lucide/svelte/icons/images'
  import { untrack } from 'svelte'
  import Film from '../components/Film.svelte'
  import MapView, { type Line } from '../components/MapView.svelte'
  import MediaFile from '../components/MediaFile.svelte'
  import MomentList from '../components/MomentList.svelte'
  import Player from '../components/Player.svelte'
  import VideoDialog from '../components/VideoDialog.svelte'
  import { formatDay, t } from '../lib/i18n.svelte.ts'
  import {
    frameAt,
    hopsOf,
    placesIn,
    reachedAt,
    scenesOf,
    stopsOf,
    totalsAt,
    travellerAt,
    visitsOf,
  } from '../lib/journey.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { pathUntil } from '../lib/trace.ts'
  import type { Place } from '../lib/view.ts'
  import { videoFormat } from '../lib/yearVideo.ts'

  let { year }: { year: string } = $props()

  /** Closer would hide the way from one area to the next. */
  const AREA_ZOOM = 11

  const stops = $derived(stopsOf(store.view, session.userId, year))
  const scenes = $derived(scenesOf(stops))
  const duration = $derived(scenes.length ? scenes.at(-1)!.from + scenes.at(-1)!.length : 0)
  let time = $state(0)
  let playing = $state(!matchMedia('(prefers-reduced-motion: reduce)').matches)

  /** Whether this device can make videos. */
  let filming = $state(false)
  let sharing = $state(false)
  void videoFormat().then((format) => (filming = format !== null))
  function share() {
    playing = false
    sharing = true
  }

  const frame = $derived(scenes.length ? frameAt(scenes, stops, time) : null)
  // These change rarely. The map and the list only follow them, not every frame.
  const index = $derived(frame?.stop ?? 0)
  const kind = $derived(frame?.kind ?? 'end')
  const shown = $derived(frame?.shown ?? 0)
  const stop = $derived(stops[index])
  const totals = $derived(stop ? totalsAt(stops, index, shown) : { days: 0, climbs: 0, areas: 0 })
  const moments = $derived(stop?.moments.slice(0, shown).reverse() ?? [])

  const reached = $derived(stops.length ? reachedAt(stops, { stop: index, kind }) : [])
  const markers = $derived(
    visitsOf(reached).map(({ area, days }) => ({
      id: area.id,
      lat: area.lat,
      lng: area.lng,
      label: area.name,
      count: days,
      href: `/area/${area.id}`,
    })),
  )
  const hops = $derived(hopsOf(reached))
  const head = $derived.by((): Place | null => {
    if (frame?.kind === 'travel') return travellerAt(stops, frame)
    return path.at(-1) ?? null
  })
  const path = $derived.by((): Place[] => {
    if (!stop?.trace || !frame || frame.kind !== 'stay') return []
    const { startedAt, points } = stop.trace
    return pathUntil(stop.trace, startedAt + points.at(-1)![2] * 1000 * Math.min(1, frame.part / 0.9))
  })
  const lines = $derived<Line[]>([
    { kind: 'hop', points: kind === 'travel' && head ? [...hops, head] : hops },
    { kind: 'trace', points: path },
  ])

  function around(places: Place[]): [[number, number], [number, number]] {
    const lats = places.map(({ lat }) => lat)
    const lngs = places.map(({ lng }) => lng)
    return [
      [Math.min(...lats), Math.min(...lngs)],
      [Math.max(...lats), Math.max(...lngs)],
    ]
  }
  /** One move of the map for each way, each trace and the end. */
  const scene = $derived(`${kind === 'stay' && !stop?.trace ? 'travel' : kind} ${index}`)
  const focus = $derived.by(() => {
    void scene
    return untrack(() => {
      if (!stop) return null
      const places =
        kind === 'stay' && stop.trace
          ? stop.trace.points.map(([lat, lng]) => ({ lat, lng }))
          : placesIn(stops, index, kind)
      const traced = kind === 'stay' && !!stop.trace
      return { place: stop.area, bounds: around(places), maxZoom: traced ? 16 : AREA_ZOOM }
    })
  })
</script>

{#if !stop}
  <div class="page stack">
    <a class="soft small back" href="#/logbook"><ChevronLeft size={18} />{t('logbook')}</a>
    <h1>{t('yearInReview', { year })}</h1>
    <p class="soft">{t('yearEmpty')}</p>
  </div>
{:else}
  <Film>
    {#snippet map()}<MapView replay {markers} {lines} {head} {focus} />{/snippet}
    <div class="row spread wrap top">
      <a class="soft small back" href="#/year/{year}"><ChevronLeft size={18} />{t('yearInReview', { year })}</a>
      {#if filming}
        <button type="button" class="button quiet icon film" aria-label={t('makeVideo')} title={t('makeVideo')} onclick={share}>
          <Clapperboard size={20} />
        </button>
      {/if}
      <p class="numbers small">
        <span><strong class="mono">{totals.days}</strong> {t('yearDays')}</span>
        <span><strong class="mono">{totals.climbs}</strong> {t('yearClimbs')}</span>
        <span><strong class="mono">{totals.areas}</strong> {t('yearAreas')}</span>
      </p>
    </div>
    <Player bind:time bind:playing {duration} label="{formatDay(stop.date)}, {stop.area.name}" />
    <div class="row head">
      <div class="grow">
        {#if kind === 'end'}
          <h1>{t('yearInReview', { year })}</h1>
        {:else}
          <h1>{stop.area.name}</h1>
          <p class="mono small soft">{formatDay(stop.date)}</p>
        {/if}
      </div>
      {#if stop.photo && kind === 'stay'}
        <div class="photo">{#key stop.photo.id}<MediaFile photo={stop.photo} />{/key}</div>
      {/if}
    </div>
    <div class="moments">
      {#if kind === 'end'}
        <div class="row wrap">
          {#if filming}
            <button type="button" class="button primary" onclick={share}><Clapperboard size={18} />{t('makeVideo')}</button>
          {/if}
          <a class="button" href="#/year/{year}"><Images size={18} />{t('yearText')}</a>
        </div>
      {:else}
        <MomentList {moments} />
      {/if}
    </div>
  </Film>
{/if}
{#if sharing}<VideoDialog {year} {stops} onclose={() => (sharing = false)} />{/if}

<style>
  .back {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-left: -5px;
    text-decoration: none;
  }
  .top {
    gap: 0 12px;
  }
  .numbers {
    order: 1;
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
  }
  .head {
    height: 72px;
  }
  .head h1 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 1.35rem;
  }
  .photo {
    position: relative;
    flex: none;
    width: 96px;
    height: 72px;
    border-radius: var(--radius);
    background: var(--panel);
    overflow: hidden;
  }
  /* Always the same height, so that the map above does not jump. */
  .moments {
    height: 134px;
    overflow-y: auto;
    scrollbar-width: thin;
  }
  @media (max-height: 560px) {
    .moments {
      height: 90px;
    }
  }
  @media (min-width: 860px) {
    .moments {
      height: auto;
      overflow: visible;
    }
    .photo {
      width: 128px;
    }
  }
</style>
