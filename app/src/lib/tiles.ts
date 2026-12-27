import L from 'leaflet'
import { isNative } from './platform.ts'

export interface MapLayer {
  id: 'topo' | 'swisstopo' | 'aerial' | 'osm'
  url: string
  attribution: string
  maxNativeZoom: number
  bounds?: L.LatLngBoundsLiteral
}

const switzerland: L.LatLngBoundsLiteral = [
  [45.4, 5.14],
  [48.23, 11.48],
]
const osm = '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
const swisstopo = '© <a href="https://www.swisstopo.admin.ch" target="_blank">swisstopo</a>'

/** All free and without an API key. */
export const LAYERS: MapLayer[] = [
  {
    id: 'topo',
    url: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: `${osm}, © <a href="https://opentopomap.org" target="_blank">OpenTopoMap</a> (CC-BY-SA)`,
    maxNativeZoom: 17,
  },
  {
    id: 'swisstopo',
    url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
    attribution: swisstopo,
    maxNativeZoom: 18,
    bounds: switzerland,
  },
  {
    id: 'aerial',
    url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
    attribution: swisstopo,
    maxNativeZoom: 19,
    bounds: switzerland,
  },
  { id: 'osm', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: osm, maxNativeZoom: 19 },
]

const CACHE = 'map-tiles'
const MAX_TILES = 4000
const FRESH_MS = 30 * 24 * 60 * 60 * 1000
const STORED_AT = 'x-stored-at'

/** Drops the oldest tiles. Runs once per start. */
export async function trimTiles() {
  if (!('caches' in window)) return
  const cache = await caches.open(CACHE)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_TILES)).map((key) => cache.delete(key)))
}

/** A picture of the map, kept for later. */
export async function loadTile(url: string): Promise<Blob> {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(url)
  if (hit && Date.now() - Number(hit.headers.get(STORED_AT)) < FRESH_MS) return hit.blob()
  try {
    const response = await fetch(url, { referrerPolicy: isNative ? 'no-referrer' : 'strict-origin-when-cross-origin' })
    if (!response.ok) throw new Error(`Tile ${response.status}`)
    const blob = await response.blob()
    const headers = { 'Content-Type': blob.type, [STORED_AT]: String(Date.now()) }
    void cache.put(url, new Response(blob, { headers })).catch(() => {})
    return blob
  } catch (error) {
    // An old tile is better than a grey square.
    if (hit) return hit.blob()
    throw error
  }
}

/**
 * A tile layer that keeps every tile the person has looked at, so the map of a crag still
 * works there without signal. It never downloads tiles nobody asked to see: the free tile
 * servers forbid that.
 */
export class OfflineTileLayer extends L.TileLayer {
  protected override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const image = document.createElement('img')
    image.alt = ''
    const url = this.getTileUrl(coords)
    const finish = (error?: Error) => {
      if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src)
      done(error, image)
    }
    image.onload = () => finish()
    image.onerror = () => finish(new Error('Tile failed'))
    if ('caches' in window) {
      loadTile(url).then(
        (blob) => (image.src = URL.createObjectURL(blob)),
        // Also covers a server that does not allow fetch from other sites.
        () => (image.src = url),
      )
    } else {
      image.src = url
    }
    return image
  }
}

export interface FoundPlace {
  name: string
  bounds: L.LatLngBoundsLiteral
  lat: number
  lng: number
}

/** Real-world place search. Call on submit only: Nominatim does not allow search while typing. */
export async function findPlaces(query: string, language: string): Promise<FoundPlace[]> {
  const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '5', 'accept-language': language })
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`)
  if (!response.ok) throw new Error(`Place search ${response.status}`)
  const results = (await response.json()) as {
    display_name: string
    lat: string
    lon: string
    boundingbox: [string, string, string, string]
  }[]
  return results.map((result) => {
    const [south, north, west, east] = result.boundingbox.map(Number) as [number, number, number, number]
    return {
      name: result.display_name,
      lat: Number(result.lat),
      lng: Number(result.lon),
      bounds: [
        [south, west],
        [north, east],
      ],
    }
  })
}
