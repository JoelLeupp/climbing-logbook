import { afterEach, expect, it, vi } from 'vitest'
import { suggestPlaces } from '../src/lib/places.ts'

afterEach(() => vi.unstubAllGlobals())

function answer(features: unknown[]) {
  const fetch = vi.fn(async (_url: string) => Response.json({ features }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
const signal = new AbortController().signal

it('names a suggestion with its surroundings and turns its extent into bounds', async () => {
  const fetch = answer([
    {
      geometry: { coordinates: [13.39, 52.52] },
      properties: { name: 'Berlin', state: 'Berlin', country: 'Germany', extent: [13.1, 52.7, 13.8, 52.3] },
    },
    {
      geometry: { coordinates: [9.4, 46.5] },
      properties: { street: 'Dorfstrasse', housenumber: '3', city: 'Andeer', country: 'Schweiz' },
    },
  ])
  expect(await suggestPlaces('ber', 'de', { lat: 46, lng: 9 }, signal)).toEqual([
    {
      name: 'Berlin, Germany',
      lat: 52.52,
      lng: 13.39,
      bounds: [
        [52.3, 13.1],
        [52.7, 13.8],
      ],
    },
    { name: 'Dorfstrasse 3, Andeer, Schweiz', lat: 46.5, lng: 9.4, bounds: undefined },
  ])
  expect(Object.fromEntries(new URL(fetch.mock.calls[0]![0]).searchParams)).toEqual({
    q: 'ber',
    limit: '5',
    lang: 'de',
    lat: '46',
    lon: '9',
  })
})
