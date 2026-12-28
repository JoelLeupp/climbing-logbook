<script lang="ts" module>
  import type { Place } from '../lib/view.ts'

  export interface Marker extends Place {
    id: string
    label: string
    /** A second, quieter line below the label. */
    note?: string
    count?: number
    href?: string
    dim?: boolean
    small?: boolean
  }
  export interface Line {
    points: Place[]
    /** Thicker for a way that was taken more often. */
    times?: number
  }
  /** Survives leaving the page, so coming back shows the same part of the map. */
  const lastViews = new Map<string, { center: [number, number]; zoom: number }>()
</script>

<script lang="ts">
  import Layers from '@lucide/svelte/icons/layers'
  import LocateFixed from '@lucide/svelte/icons/locate-fixed'
  import L from 'leaflet'
  import Route from '@lucide/svelte/icons/route'
  import { onMount, untrack } from 'svelte'
  import { i18n, t } from '../lib/i18n.svelte.ts'
  import { currentPosition } from '../lib/platform.ts'
  import { go } from '../lib/router.svelte.ts'
  import { LAYERS, OfflineTileLayer, type MapLayer } from '../lib/tiles.ts'
  import { remembered, toasts } from '../lib/ui.svelte.ts'

  let {
    markers = [],
    memory,
    pin = null,
    onpick,
    onlocate,
    focus = null,
    lines = [],
    head = null,
    replay = false,
    trace = $bindable(),
  }: {
    markers?: Marker[]
    /** Name under which the map position is remembered. Leave out to always fit the markers. */
    memory?: string
    /** The position being chosen. */
    pin?: Place | null
    onpick?: (place: Place) => void
    onlocate?: (place: Place) => void
    /** Moves the map whenever it changes. */
    focus?: { place: Place; bounds?: L.LatLngBoundsLiteral; maxZoom?: number } | null
    lines?: Line[]
    /** Where the person is, at the end of a line. */
    head?: Place | null
    /** The map moves on its own: it flies, and only loads the tiles of the places where it stops. */
    replay?: boolean
    /** Whether the web of the person's climbs is shown. Leave out where there is none to show. */
    trace?: boolean
  } = $props()

  let element: HTMLDivElement
  let map: L.Map | undefined = $state.raw()
  let choosing = $state(false)
  let locating = $state(false)
  const layer = remembered<MapLayer['id']>('map-layer', 'topo')

  const group = L.layerGroup()
  const drawn: L.Polyline[] = []
  let walker: L.Marker | undefined
  let position: L.CircleMarker | undefined
  let fitted = false

  onMount(() => {
    const instance = L.map(element, { zoomControl: false, attributionControl: true })
    instance.attributionControl.setPrefix(false)
    L.control.zoom({ position: 'bottomright', zoomInTitle: t('zoomIn'), zoomOutTitle: t('zoomOut') }).addTo(instance)
    const last = memory ? lastViews.get(memory) : undefined
    if (last) {
      instance.setView(last.center, last.zoom)
      fitted = true
    } else {
      // The Alps, until there is something better to show.
      instance.setView([46.4, 8.6], 7)
    }
    group.addTo(instance)
    instance.on('click', (event) => onpick?.({ lat: event.latlng.lat, lng: event.latlng.wrap().lng }))
    instance.on('moveend', () => {
      const { lat, lng } = instance.getCenter()
      if (memory && fitted) lastViews.set(memory, { center: [lat, lng], zoom: instance.getZoom() })
    })
    const resize = new ResizeObserver(() => instance.invalidateSize())
    resize.observe(element)
    map = instance
    return () => {
      resize.disconnect()
      instance.remove()
    }
  })

  $effect(() => {
    if (!map) return
    const chosen = LAYERS.find((candidate) => candidate.id === layer.value) ?? LAYERS[0]!
    const tiles = new OfflineTileLayer(chosen.url, {
      attribution: chosen.attribution,
      maxNativeZoom: chosen.maxNativeZoom,
      maxZoom: 20,
      updateWhenZooming: !replay,
      ...(chosen.bounds && { bounds: chosen.bounds }),
    }).addTo(map)
    return () => void tiles.remove()
  })

  /** Built from nodes, not from HTML text, because names come from other people. */
  function icon(marker: Marker): L.DivIcon {
    const root = document.createElement('div')
    root.className = `marker${marker.dim ? ' dim' : ''}${marker.small ? ' small' : ''}`
    const label = document.createElement('span')
    label.className = 'marker-label'
    label.textContent = marker.label
    if (marker.note) {
      const note = document.createElement('small')
      note.textContent = marker.note
      label.append(note)
    }
    const dot = document.createElement('span')
    dot.className = 'marker-dot'
    if (marker.count) dot.textContent = String(marker.count)
    root.append(dot, label)
    return L.divIcon({ html: root, className: '', iconSize: [0, 0] })
  }

  $effect(() => {
    if (!map) return
    group.clearLayers()
    for (const marker of markers) {
      L.marker([marker.lat, marker.lng], { icon: icon(marker), title: marker.label, alt: marker.label })
        .on('click', () => marker.href && go(marker.href))
        .addTo(group)
    }
    if (pin) {
      const icon = L.divIcon({ html: '<div class="pin"></div>', className: '', iconSize: [0, 0] })
      L.marker([pin.lat, pin.lng], { icon, draggable: !!onpick, zIndexOffset: 1000, title: t('position') })
        .on('dragend', (event) => {
          const { lat, lng } = (event.target as L.Marker).getLatLng().wrap()
          onpick?.({ lat, lng })
        })
        .addTo(group)
    }
    if (!fitted && (markers.length || pin)) {
      fitted = true
      const points = [...markers, ...(pin ? [pin] : [])]
      map.fitBounds(L.latLngBounds(points.map((point) => [point.lat, point.lng])).pad(0.25), { maxZoom: 15 })
    }
  })

  $effect(() => {
    const target = focus
    if (!map || !target) return
    untrack(() => {
      fitted = true
      const options: L.FitBoundsOptions = {
        maxZoom: target.maxZoom ?? 16,
        // Room for the labels below markers, and for the buttons on the right.
        paddingTopLeft: [40, 30],
        paddingBottomRight: [70, 50],
      }
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      if (target.bounds && replay && !still) map!.flyToBounds(target.bounds, { ...options, duration: 0.9 })
      else if (target.bounds) map!.fitBounds(target.bounds, { ...options, animate: !still })
      else map!.setView([target.place.lat, target.place.lng], Math.max(map!.getZoom(), 14))
    })
  })

  // Runs for every frame of a film, so it moves what is there instead of drawing it again.
  $effect(() => {
    if (!map) return
    lines.forEach(({ points, times = 1 }, index) => {
      const path = points.map(({ lat, lng }): [number, number] => [lat, lng])
      drawn[index] ??= L.polyline([], { interactive: false }).addTo(map!)
      drawn[index].setLatLngs(path)
      const shape = drawn[index].getElement() as SVGElement | undefined
      shape?.setAttribute('class', 'line')
      if (shape) shape.style.strokeWidth = String(3 + Math.min(times - 1, 4))
    })
    for (const line of drawn.splice(lines.length)) line.remove()
    if (!head) {
      walker?.remove()
      walker = undefined
    } else if (walker) {
      walker.setLatLng(head)
    } else {
      const icon = L.divIcon({ html: '<div class="walker"></div>', className: '', iconSize: [0, 0] })
      walker = L.marker(head, { icon, interactive: false, keyboard: false, zIndexOffset: 2000 }).addTo(map)
    }
  })

  async function locate() {
    locating = true
    try {
      const place = await currentPosition()
      if (!map) return
      position?.remove()
      position = L.circleMarker([place.lat, place.lng], {
        radius: 8,
        color: '#fff',
        weight: 3,
        fillColor: '#3d6b8a',
        fillOpacity: 1,
      }).addTo(map)
      fitted = true
      map.setView([place.lat, place.lng], Math.max(map.getZoom(), 14))
      onlocate?.(place)
    } catch {
      toasts.show({ text: t('noPosition'), error: true })
    } finally {
      locating = false
    }
  }

  const layerNames = $derived<Record<MapLayer['id'], string>>({
    topo: t('layerTopo'),
    swisstopo: 'swisstopo',
    aerial: t('layerAerial'),
    osm: 'OpenStreetMap',
  })
</script>

<div class="map">
  <div class="canvas" bind:this={element} role="application" aria-label={t('map')} lang={i18n.language}></div>
  <div class="tools">
    {#if !replay}
      <button type="button" class="tool" aria-label={t('myPosition')} disabled={locating} onclick={locate}>
        <LocateFixed size={20} />
      </button>
    {/if}
    <button
      type="button"
      class="tool"
      aria-label={t('mapStyle')}
      aria-expanded={choosing}
      onclick={() => (choosing = !choosing)}><Layers size={20} /></button
    >
    {#if choosing}
      <div class="layers">
        {#each LAYERS as option (option.id)}
          <button
            type="button"
            aria-pressed={layer.value === option.id}
            onclick={() => {
              layer.value = option.id
              choosing = false
            }}>{layerNames[option.id]}</button
          >
        {/each}
      </div>
    {/if}
  </div>
  {#if trace !== undefined}
    <button type="button" class="button trace" aria-pressed={trace} onclick={() => (trace = !trace)}>
      <Route size={18} />{t('showTrace')}
    </button>
  {/if}
</div>

<style>
  .map {
    position: relative;
    isolation: isolate;
    height: 100%;
    min-height: 0;
  }
  .canvas {
    height: 100%;
  }
  .tools {
    position: absolute;
    z-index: 1000;
    top: 12px;
    right: 12px;
    display: grid;
    gap: 8px;
    justify-items: end;
  }
  .tool {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
  }
  .trace {
    position: absolute;
    z-index: 1000;
    left: 16px;
    bottom: 28px;
  }
  .trace[aria-pressed='true'] {
    border-color: var(--moss);
    background: var(--moss);
    color: #fff;
  }
  .tool:disabled {
    opacity: 0.6;
  }
  .layers {
    display: grid;
    padding: 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--card);
  }
  .layers button {
    min-height: 44px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--radius-s);
    background: none;
    text-align: left;
  }
  .layers button[aria-pressed='true'] {
    background: var(--moss-tint);
    font-weight: 600;
  }
  .map :global(.marker) {
    position: absolute;
    transform: translate(-50%, -50%);
    display: grid;
    justify-items: center;
    padding: 8px;
  }
  .map :global(.marker-dot) {
    display: grid;
    place-items: center;
    min-width: 30px;
    height: 30px;
    padding: 0 6px;
    border: 2.5px solid #fff;
    border-radius: 99px;
    background: var(--moss);
    color: #fff;
    font: 650 0.8125rem/1 var(--mono);
    box-shadow: 0 2px 6px rgb(28 27 25 / 0.45);
  }
  .map :global(.small .marker-dot) {
    min-width: 18px;
    height: 18px;
    padding: 0;
    background: var(--clay);
  }
  .map :global(.marker-label) {
    position: absolute;
    top: calc(100% - 6px);
    max-width: 180px;
    padding: 2px 8px;
    border-radius: var(--radius-s);
    background: rgb(255 255 255 / 0.94);
    color: var(--ink);
    font: 600 0.8125rem/1.35 var(--sans);
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    box-shadow: 0 1px 3px rgb(28 27 25 / 0.3);
  }
  .map :global(.marker-label small) {
    display: block;
    color: var(--ink-soft);
    font: 450 0.75rem/1.3 var(--sans);
  }
  .map :global(.dim) {
    opacity: 0.3;
  }
  .map :global(.line) {
    fill: none;
    stroke: var(--ink);
    stroke-dasharray: 2 8;
    stroke-linecap: round;
    stroke-linejoin: round;
    /* The same width while the map flies. */
    vector-effect: non-scaling-stroke;
    /* Keeps it apart from the red and brown lines of the maps. */
    filter: drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1.5px #fff);
  }
  .map :global(.walker) {
    position: absolute;
    width: 20px;
    height: 20px;
    transform: translate(-50%, -50%);
    border: 3.5px solid #fff;
    border-radius: 50%;
    background: var(--clay);
    box-shadow: 0 1px 5px rgb(28 27 25 / 0.6);
  }
  .map :global(.pin) {
    position: absolute;
    width: 30px;
    height: 30px;
    transform: translate(-50%, -122%) rotate(45deg);
    border: 3px solid #fff;
    border-radius: 50% 50% 0 50%;
    background: var(--clay);
    box-shadow: 2px 2px 6px rgb(28 27 25 / 0.45);
  }
</style>
