<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus'
  import Route from '@lucide/svelte/icons/route'
  import { onMount } from 'svelte'
  import AreaForm from '../components/AreaForm.svelte'
  import ClimbList from '../components/ClimbList.svelte'
  import MapView from '../components/MapView.svelte'
  import SearchBox from '../components/SearchBox.svelte'
  import Segmented from '../components/Segmented.svelte'
  import SyncBadge from '../components/SyncBadge.svelte'
  import { countClimbs, formatDistance, formatDuration, t, tn } from '../lib/i18n.svelte.ts'
  import { knownPosition } from '../lib/platform.ts'
  import { now, recorder, startTrace } from '../lib/recorder.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { remembered, viewport } from '../lib/ui.svelte.ts'
  import { distance, search, type AreaItem, type ClimbItem, type Place, type SectorItem } from '../lib/view.ts'

  const NEAR_METRES = 2000

  const mode = remembered<'map' | 'list'>('home-view', 'map')
  let query = $state('')
  let picked = $state.raw<Place | null>(null)
  let creating = $state(false)
  let here = $state.raw<Place | null>(null)

  const view = $derived(store.view)
  const results = $derived(search(view, query))
  const climbs = $derived(results.filter((item): item is ClimbItem => 'sector' in item))
  const sectors = $derived(results.filter((item): item is SectorItem => 'area' in item && !('sector' in item)))
  const areas = $derived(results.filter((item): item is AreaItem => 'sectors' in item))
  const hits = $derived(new Set(results.map((item) => ('area' in item ? item.area.id : item.id))))
  const near = $derived(
    here &&
      view.areas
        .map((area) => ({ area, metres: distance(here!, area) }))
        .filter(({ metres }) => metres <= NEAR_METRES)
        .sort((a, b) => a.metres - b.metres)[0],
  )
  const markers = $derived(
    view.areas.map((area) => ({
      id: area.id,
      lat: area.lat,
      lng: area.lng,
      label: area.name,
      count: area.climbs.length,
      href: `/area/${area.id}`,
      dim: query.trim() !== '' && !hits.has(area.id),
    })),
  )

  onMount(async () => {
    here = await knownPosition()
  })
</script>

{#snippet list()}
  {#if query.trim()}
    {#if areas.length || sectors.length}
      <ul class="areas">
        {#each areas as area (area.id)}{@render areaRow(area)}{/each}
        {#each sectors as sector (sector.id)}
          <li>
            <a href="#/sector/{sector.id}">
              <span class="name">{sector.name}</span>
              <span class="soft small">{sector.area.name}, {countClimbs(sector.climbs)}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
    <ClimbList {climbs} context="full" />
    {#if !results.length}<p class="soft">{t('nothingFound', { query })}</p>{/if}
  {:else if view.areas.length}
    <ul class="areas">
      {#each view.areas as area (area.id)}{@render areaRow(area)}{/each}
    </ul>
  {:else}
    <div class="empty stack">
      <h2>{t('firstArea')}</h2>
      <p class="soft">{t('firstAreaText')}</p>
    </div>
  {/if}
{/snippet}

{#snippet areaRow(area: AreaItem)}
  <li>
    <a href="#/area/{area.id}">
      <span class="name">{area.name}</span>
      <span class="soft small">{tn('sectors', area.sectors.length)}, {countClimbs(area.climbs)}</span>
    </a>
  </li>
{/snippet}

{#snippet nearby()}
  {#if recorder.since}
    <a class="note near running" href="#/trace">
      <span>{t('traceRunning')}</span>
      <span class="mono small">{formatDuration(now.time - recorder.since)}</span>
    </a>
  {/if}
  {#if near}
    <a class="note near" href="#/area/{near.area.id}">
      <span>{t('nearArea', { name: near.area.name })}</span>
      <span class="mono small">{formatDistance(near.metres)}</span>
    </a>
  {/if}
{/snippet}

{#snippet map()}
  <MapView {markers} memory="home" pin={picked} onpick={(place) => (picked = place)} onlocate={(place) => (here = place)} />
  {#if picked}
    <div class="picked">
      <button type="button" class="button primary" onclick={() => (creating = true)}>
        <Plus size={18} />{t('createHere')}
      </button>
      <button type="button" class="button" onclick={() => (picked = null)}>{t('cancel')}</button>
    </div>
  {:else if !viewport.wide && !recorder.since}
    <div class="picked">
      <button type="button" class="button" onclick={startTrace}><Route size={18} />{t('startTrace')}</button>
    </div>
  {/if}
{/snippet}

{#snippet addButton()}
  <button type="button" class="button primary" onclick={() => (creating = true)}>
    <Plus size={18} />{t('newArea')}
  </button>
{/snippet}

{#if viewport.wide}
  <div class="split">
    <section class="side stack">
      <div class="row spread">
        <h1>{t('areas')}</h1>
        {@render addButton()}
      </div>
      <SearchBox bind:value={query} />
      {@render nearby()}
      {@render list()}
    </section>
    <section class="map">{@render map()}</section>
  </div>
{:else}
  <div class="phone">
    <div class="top stack">
      <div class="row spread">
        <Segmented
          label={t('view')}
          options={[
            { id: 'map', label: t('map') },
            { id: 'list', label: t('list') },
          ]}
          bind:value={mode.value}
        />
        <SyncBadge />
      </div>
      <SearchBox bind:value={query} />
      {@render nearby()}
    </div>
    {#if mode.value === 'map'}
      <div class="map">
        {@render map()}
        {#if query.trim()}<div class="overlay">{@render list()}</div>{/if}
      </div>
    {:else}
      <div class="scroll stack">
        {@render list()}
        {@render addButton()}
      </div>
    {/if}
  </div>
{/if}

{#if creating}
  <AreaForm
    place={picked}
    onclose={() => {
      creating = false
      picked = null
    }}
  />
{/if}

<style>
  .split {
    display: grid;
    grid-template-columns: 400px 1fr;
    height: calc(100dvh - 60px - var(--safe-top) - var(--safe-bottom));
  }
  .side {
    padding: 20px;
    overflow-y: auto;
    border-right: 1px solid var(--line);
  }
  .map {
    position: relative;
    min-width: 0;
  }
  .phone {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .phone .map {
    flex: 1;
    min-height: 320px;
  }
  .phone .map > :global(.map) {
    position: absolute;
    inset: 0;
  }
  .top {
    gap: 10px;
    padding: 12px var(--gutter);
  }
  .scroll {
    padding: 4px var(--gutter) 24px;
  }
  .overlay {
    position: absolute;
    z-index: 1100;
    inset: 0 0 auto;
    max-height: 60%;
    padding: 8px var(--gutter) 12px;
    background: var(--bg);
    border-bottom: 1px solid var(--line);
    overflow-y: auto;
  }
  .areas li + li {
    border-top: 1px solid var(--hairline);
  }
  .areas a {
    display: grid;
    min-height: 60px;
    align-content: center;
    padding: 8px 6px;
    border-radius: var(--radius-s);
    text-decoration: none;
  }
  .areas a:hover {
    background: var(--panel);
  }
  .name {
    font-weight: 600;
  }
  .near {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    font-weight: 550;
    color: var(--moss-dark);
    text-decoration: none;
  }
  .running {
    background: var(--clay-tint);
    color: var(--clay);
  }
  .empty {
    gap: 8px;
    padding: 12px 0;
  }
  .picked {
    position: absolute;
    z-index: 1000;
    left: 16px;
    bottom: 28px;
    display: flex;
    gap: 8px;
  }
</style>
