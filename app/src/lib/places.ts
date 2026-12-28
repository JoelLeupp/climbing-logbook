export interface FoundPlace {
  name: string
  /** South-west and north-east corner. A small place may have none. */
  bounds?: [[number, number], [number, number]]
  lat: number
  lng: number
}

/** The thorough place search. Call on submit only: Nominatim does not allow search while typing. */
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

interface PhotonFeature {
  geometry: { coordinates: [lng: number, lat: number] }
  properties: {
    name?: string
    street?: string
    housenumber?: string
    city?: string
    state?: string
    country?: string
    /** West, north, east, south. */
    extent?: [number, number, number, number]
  }
}

/**
 * Suggestions while typing. Photon is made for that and also searches OpenStreetMap, but its free
 * server asks for few requests: wait for a pause in the typing before calling this.
 */
export async function suggestPlaces(
  query: string,
  language: string,
  near: { lat: number; lng: number } | null,
  signal: AbortSignal,
): Promise<FoundPlace[]> {
  const params = new URLSearchParams({ q: query, limit: '5', lang: language })
  if (near) {
    params.set('lat', String(near.lat))
    params.set('lon', String(near.lng))
  }
  const response = await fetch(`https://photon.komoot.io/api/?${params}`, { signal })
  if (!response.ok) throw new Error(`Place suggestions ${response.status}`)
  const { features } = (await response.json()) as { features: PhotonFeature[] }
  return features.map(({ geometry, properties }) => {
    const { name, street, housenumber, city, state, country, extent } = properties
    const address = [street, housenumber].filter(Boolean).join(' ')
    const parts = [name || address, city, state, country].filter(Boolean)
    const [lng, lat] = geometry.coordinates
    return {
      name: [...new Set(parts)].join(', '),
      lat,
      lng,
      bounds: extent && [
        [extent[3], extent[0]],
        [extent[1], extent[2]],
      ],
    }
  })
}
