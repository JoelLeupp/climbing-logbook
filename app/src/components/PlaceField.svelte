<script lang="ts">
  import { onDestroy } from 'svelte'
  import Search from '@lucide/svelte/icons/search'
  import { i18n, t } from '../lib/i18n.svelte.ts'
  import { findPlaces, suggestPlaces, type FoundPlace } from '../lib/places.ts'
  import type { Place } from '../lib/view.ts'
  import MapView, { type Marker } from './MapView.svelte'

  /** Choose a position: tap the map, use GPS, search a place or type coordinates. */
  let { value = $bindable(), context = [] }: { value: Place | null; context?: Marker[] } = $props()

  let query = $state('')
  let results = $state.raw<FoundPlace[] | null>(null)
  let searching = $state(false)
  let failed = $state(false)
  let focus = $state.raw<{ place: Place; bounds?: FoundPlace['bounds'] } | null>(null)

  const PAUSE_MS = 300
  const MIN_LETTERS = 3
  let list = $state<HTMLUListElement>()
  let input: HTMLInputElement
  let typing: AbortController | undefined
  onDestroy(() => typing?.abort())

  /** Suggests places after a short pause in the typing. */
  async function suggest() {
    typing?.abort()
    failed = false
    const text = query.trim()
    if (text.length < MIN_LETTERS) {
      results = null
      return
    }
    const { signal } = (typing = new AbortController())
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    if (signal.aborted) return
    let found: FoundPlace[] = []
    try {
      found = await suggestPlaces(text, i18n.language, value ?? context[0] ?? null, signal)
    } catch {
      // Suggestions are only a help. The search button still works and says when it does not.
    }
    if (!signal.aborted) results = found.length ? found : null
  }

  async function search() {
    typing?.abort()
    if (!query.trim()) return
    const { signal } = (typing = new AbortController())
    searching = true
    failed = false
    try {
      const found = await findPlaces(query, i18n.language)
      if (!signal.aborted) results = found
    } catch {
      if (signal.aborted) return
      results = null
      failed = true
    } finally {
      searching = false
    }
  }

  function choose(place: FoundPlace) {
    typing?.abort()
    query = place.name
    focus = { place, bounds: place.bounds }
    value = { lat: place.lat, lng: place.lng }
    results = null
  }

  /** Up and down go through the results. */
  function move(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    const buttons = [...(list?.querySelectorAll('button') ?? [])]
    if (!step || !buttons.length) return
    event.preventDefault()
    const next = buttons.indexOf(event.target as HTMLButtonElement) + step
    if (next < 0) input.focus()
    else buttons[next]?.focus()
  }

  const written = $derived(value ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : '')
  let invalid = $state(false)

  function type(input: string) {
    const match = /^\s*(-?\d+(?:\.\d+)?)[\s,;]+(-?\d+(?:\.\d+)?)\s*$/.exec(input)
    const lat = Number(match?.[1])
    const lng = Number(match?.[2])
    invalid = !match || Math.abs(lat) > 90 || Math.abs(lng) > 180
    if (invalid) return
    value = { lat, lng }
    focus = { place: value }
  }
</script>

<div class="stack">
  <div class="row">
    <input
      class="input"
      type="search"
      autocomplete="off"
      aria-label={t('findPlace')}
      placeholder={t('findPlace')}
      bind:this={input}
      bind:value={query}
      oninput={suggest}
      onkeydown={(event) => {
        move(event)
        if (event.key !== 'Enter') return
        event.preventDefault()
        void search()
      }}
    />
    <button type="button" class="button icon" aria-label={t('search')} disabled={searching} onclick={search}>
      <Search size={20} />
    </button>
  </div>
  {#if failed}<p class="note bad">{t('findPlaceFailed')}</p>{/if}
  {#if results}
    <ul class="results" bind:this={list}>
      {#each results as place}
        <li>
          <button type="button" onclick={() => choose(place)} onkeydown={move}>{place.name}</button>
        </li>
      {:else}
        <li class="soft small empty">{t('findPlaceNothing')}</li>
      {/each}
    </ul>
  {/if}
  <div class="frame">
    <MapView
      markers={context}
      pin={value}
      {focus}
      onpick={(place) => (value = place)}
      onlocate={(place) => (value = place)}
    />
  </div>
  <label class="field">
    <span>{t('coordinates')}</span>
    <input
      class="input mono"
      value={written}
      placeholder="46.51000, 9.45000"
      aria-invalid={invalid}
      onchange={(event) => type(event.currentTarget.value)}
    />
  </label>
  {#if invalid}<p class="note bad">{t('coordinatesInvalid')}</p>{/if}
</div>

<style>
  .stack {
    gap: 10px;
  }
  .frame {
    height: 260px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .results {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
    overflow: hidden;
  }
  .results button {
    width: 100%;
    min-height: 44px;
    padding: 8px 12px;
    border: 0;
    border-bottom: 1px solid var(--hairline);
    background: none;
    font-size: 0.9375rem;
    text-align: left;
  }
  .empty {
    padding: 12px;
  }
</style>
