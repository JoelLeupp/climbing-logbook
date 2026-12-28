<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import MapIcon from '@lucide/svelte/icons/map'
  import Plus from '@lucide/svelte/icons/plus'
  import AreaForm from '../components/AreaForm.svelte'
  import ClimbForm from '../components/ClimbForm.svelte'
  import ClimbList from '../components/ClimbList.svelte'
  import Gallery from '../components/Gallery.svelte'
  import MapView, { type Marker } from '../components/MapView.svelte'
  import PageMenu from '../components/PageMenu.svelte'
  import Rating from '../components/Rating.svelte'
  import SectorForm from '../components/SectorForm.svelte'
  import Segmented from '../components/Segmented.svelte'
  import { countClimbs, t, tn } from '../lib/i18n.svelte.ts'
  import { session } from '../lib/session.svelte.ts'
  import { store } from '../lib/store.svelte.ts'
  import { Trace } from '../lib/trace.svelte.ts'
  import { remembered, viewport } from '../lib/ui.svelte.ts'
  import { byHardest, placeOf, type AreaItem, type ClimbItem, type SectorItem } from '../lib/view.ts'

  /** An area, or one sector of it. Both show the same thing at a different level. */
  let { area, sector }: { area: AreaItem; sector?: SectorItem } = $props()

  const item = $derived(sector ?? area)
  const grouping = remembered<'sector' | 'flat'>('area-grouping', 'sector')
  const order = remembered<'hardest' | 'easiest' | 'name'>('climb-order', 'hardest')
  const mapOpen = remembered<'open' | 'closed'>('area-map', 'open')
  let phoneMap = $state(false)
  let editing = $state(false)
  let addingSector = $state(false)
  let addingClimbTo = $state<string | null>(null)
  const target = $derived(area.sectors.find((candidate) => candidate.id === addingClimbTo))

  const sorted = (climbs: ClimbItem[]) =>
    ({
      hardest: () => climbs.toSorted(byHardest),
      easiest: () => climbs.toSorted((a, b) => (a.grade && b.grade ? -byHardest(a, b) : byHardest(a, b))),
      name: () => climbs.toSorted((a, b) => a.name.localeCompare(b.name)),
    })[order.value]()

  const markers = $derived.by((): Marker[] => {
    const own = (candidate: { lat: number | null }) => candidate.lat !== null
    const climbs = item.climbs
      .filter(own)
      .map((climb) => ({ ...placeOf(climb), id: climb.id, label: climb.name, href: `/climb/${climb.id}`, small: true }))
    if (sector) {
      return [{ ...placeOf(sector), id: sector.id, label: sector.name, count: sector.climbs.length }, ...climbs]
    }
    const sectors = area.sectors
      .filter(own)
      .map((s) => ({ ...placeOf(s), id: s.id, label: s.name, count: s.climbs.length, href: `/sector/${s.id}` }))
    return [{ ...placeOf(area), id: area.id, label: area.name, dim: sectors.length > 0 }, ...sectors, ...climbs]
  })
  const trace = new Trace(() => item.climbs, 'spot', () => markers)
  const editor = $derived(session.nameOf(item.updatedBy))
</script>

{#snippet details()}
  <div class="stack">
    <div class="row spread crumbs">
      <a class="soft small back" href={sector ? `#/area/${area.id}` : '#/'}>
        <ChevronLeft size={18} />{sector ? area.name : t('areas')}
      </a>
      <PageMenu {item} parent={sector ? `/area/${area.id}` : '/'} onedit={() => (editing = true)} />
    </div>
    <div>
      <h1>{item.name}</h1>
      <div class="row wrap soft small">
        <span>{sector ? '' : `${tn('sectors', area.sectors.length)}, `}{countClimbs(item.climbs)}</span>
        <Rating value={item.rating} />
      </div>
    </div>
    {#if item.description}<p class="prose">{item.description}</p>{/if}
    {#if !sector && area.approach}
      <div><h3>{t('approach')}</h3><p class="prose">{area.approach}</p></div>
    {/if}
    {#if item.notes}<div><h3>{t('notes')}</h3><p class="prose">{item.notes}</p></div>{/if}
    {#if !viewport.wide}
      <button type="button" class="button map-button" onclick={() => (phoneMap = !phoneMap)}>
        <MapIcon size={18} />{phoneMap ? t('hideMap') : t('showMap')}
      </button>
      {#if phoneMap}<div class="map phone"><MapView markers={trace.markers} lines={trace.lines} bind:trace={trace.shown} /></div>{/if}
    {/if}
    <Gallery parentType={sector ? 'sector' : 'area'} parentId={item.id} photos={store.view.photos.get(item.id) ?? []} />

    {#if item.climbs.length > 1}
      <div class="row wrap">
        {#if !sector && area.sectors.length > 1}
          <Segmented
            label={t('grouping')}
            options={[
              { id: 'sector', label: t('bySector') },
              { id: 'flat', label: t('all') },
            ]}
            bind:value={grouping.value}
          />
        {/if}
        <select class="input order" aria-label={t('order')} bind:value={order.value}>
          <option value="hardest">{t('hardestFirst')}</option>
          <option value="easiest">{t('easiestFirst')}</option>
          <option value="name">{t('byName')}</option>
        </select>
      </div>
    {/if}

    {#if sector}
      {#if sector.climbs.length}
        <ClimbList climbs={sorted(sector.climbs)} />
      {:else}
        <p class="soft">{t('noClimbs')}</p>
      {/if}
      <button type="button" class="button primary" onclick={() => (addingClimbTo = sector.id)}>
        <Plus size={18} />{t('newClimb')}
      </button>
    {:else}
      {#if grouping.value === 'flat' && area.climbs.length}
        <ClimbList climbs={sorted(area.climbs)} context="sector" />
      {:else}
        {#each area.sectors as group (group.id)}
          <section>
            <div class="row spread sector">
              <a href="#/sector/{group.id}"><h2>{group.name}</h2></a>
              <button
                type="button"
                class="button quiet icon"
                aria-label={t('newClimbIn', { name: group.name })}
                title={t('newClimb')}
                onclick={() => (addingClimbTo = group.id)}><Plus /></button
              >
            </div>
            {#if group.climbs.length}
              <ClimbList climbs={sorted(group.climbs)} />
            {:else}
              <p class="soft small">{t('noClimbs')}</p>
            {/if}
          </section>
        {/each}
      {/if}
      {#if !area.sectors.length}<p class="soft">{t('noSectors')}</p>{/if}
      <button type="button" class={['button', { primary: !area.sectors.length }]} onclick={() => (addingSector = true)}>
        <Plus size={18} />{t('newSector')}
      </button>
    {/if}
    {#if editor}<p class="soft small">{t('lastEditedBy', { name: editor })}</p>{/if}
  </div>
{/snippet}

{#if viewport.wide}
  <div class={['split', { closed: mapOpen.value === 'closed' }]}>
    <div class="side"><div class="inner">{@render details()}</div></div>
    {#if mapOpen.value === 'open'}
      <div class="map"><MapView markers={trace.markers} lines={trace.lines} bind:trace={trace.shown} /></div>
    {/if}
    <button
      type="button"
      class="button toggle"
      onclick={() => (mapOpen.value = mapOpen.value === 'open' ? 'closed' : 'open')}
    >
      <MapIcon size={18} />{mapOpen.value === 'open' ? t('hideMap') : t('showMap')}
    </button>
  </div>
{:else}
  <div class="page">
    {@render details()}
  </div>
{/if}

{#if editing && sector}<SectorForm {area} {sector} onclose={() => (editing = false)} />
{:else if editing}<AreaForm {area} onclose={() => (editing = false)} />{/if}
{#if addingSector}<SectorForm {area} onclose={() => (addingSector = false)} />{/if}
{#if target}<ClimbForm sector={target} onclose={() => (addingClimbTo = null)} />{/if}

<style>
  .split {
    position: relative;
    display: grid;
    grid-template-columns: 460px 1fr;
    height: calc(100dvh - 60px - var(--safe-top) - var(--safe-bottom));
  }
  .split.closed {
    grid-template-columns: 1fr;
  }
  .side {
    min-width: 0;
    padding: 16px 20px 32px;
    overflow-y: auto;
    border-right: 1px solid var(--line);
  }
  .closed .inner {
    max-width: 760px;
    margin: 0 auto;
  }
  .toggle {
    position: absolute;
    z-index: 50;
    left: 476px;
    top: 12px;
  }
  .closed .toggle {
    left: auto;
    right: 20px;
  }
  .page {
    padding-top: 12px;
    width: 100%;
  }
  .map-button {
    justify-self: start;
  }
  .map.phone {
    height: 300px;
    border: 1px solid var(--line);
    border-radius: var(--radius-l);
    overflow: hidden;
  }
  .back {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-left: -5px;
    text-decoration: none;
  }
  .crumbs {
    margin-bottom: -8px;
  }
  .order {
    width: auto;
    min-height: 44px;
    font-size: 0.9375rem;
  }
  .sector {
    border-bottom: 1.5px solid var(--line);
  }
  .sector a {
    text-decoration: none;
  }
  .sector a:hover {
    text-decoration: underline;
  }
</style>
