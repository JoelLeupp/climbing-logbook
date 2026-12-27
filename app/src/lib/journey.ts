import { isSend, type Trace } from '@logbook/shared'
import { localDay, timeOf } from './day.ts'
import { outingsOf, photosOf } from './feed.ts'
import { placeAt } from './trace.ts'
import {
  distance,
  placeOf,
  type AreaItem,
  type ClimbItem,
  type LogItem,
  type PhotoItem,
  type Place,
  type TraceItem,
  type View,
} from './view.ts'

/** What was climbed, and when if that is known. */
export interface Moment {
  climb: ClimbItem
  log: LogItem
  time: number | null
}

/** One area on one day. */
export interface Stop {
  date: string
  area: AreaItem
  moments: Moment[]
  photo?: PhotoItem
  trace?: TraceItem
}

/** In the order of time. Those without a time come last, as entered. */
const byTime = (a: Moment, b: Moment) =>
  (a.time ?? Infinity) - (b.time ?? Infinity) || a.log.createdAt - b.log.createdAt || 0
const toMoment = ({ climb, log }: { climb: ClimbItem; log: LogItem }): Moment => ({ climb, log, time: timeOf(log) })

/** Everything a person did in a year, in the order it happened. */
export function stopsOf(view: View, userId: string, year: string): Stop[] {
  const stops = outingsOf(view)
    .filter((outing) => outing.userId === userId && outing.date.startsWith(`${year}-`))
    .map((outing): Stop => {
      const moments = outing.entries.map(toMoment).sort(byTime)
      const photo = moments.flatMap((moment) => photosOf(view, moment)).find(({ mime }) => mime.startsWith('image/'))
      return { date: outing.date, area: outing.area, moments, photo }
    })
    .sort((a, b) => a.date.localeCompare(b.date) || byTime(a.moments[0]!, b.moments[0]!))
  for (const trace of view.traces) {
    const stop = stops.find((candidate) => !candidate.trace && isOn(trace, candidate.date))
    if (stop) stop.trace = trace
  }
  return stops
}

export const isOn = (trace: { startedAt: number; endedAt: number }, day: string) =>
  localDay(trace.startedAt) <= day && day <= localDay(trace.endedAt)

const TRAVEL = 1800
const OVERVIEW = 1200
const MAX_LENGTH = 90_000
/** The part of a way in which the map moves to show both ends, before the line starts. */
export const CAMERA = 0.4

export interface Scene {
  stop: number
  from: number
  length: number
  /** On the way to the stop, there, or looking back at the whole year. */
  kind: 'travel' | 'stay' | 'end'
}

/** The film of the year in milliseconds. A full year plays faster than one with a few days out. */
export function scenesOf(stops: Stop[], maxLength = MAX_LENGTH): Scene[] {
  const scenes: Scene[] = []
  let from = 0
  const add = (stop: number, kind: Scene['kind'], length: number) => {
    scenes.push({ stop, from, length, kind })
    from += length
  }
  stops.forEach(({ area, moments, photo, trace }, index) => {
    if (index === 0 || stops[index - 1]!.area !== area) add(index, 'travel', TRAVEL)
    add(index, 'stay', 900 + 350 * Math.min(moments.length, 10) + (photo ? 900 : 0) + (trace ? 3000 : 0))
  })
  if (stops.length) add(stops.length - 1, 'end', OVERVIEW)
  const speed = Math.max(1, from / maxLength)
  return scenes.map((scene) => ({ ...scene, from: scene.from / speed, length: scene.length / speed }))
}

export interface Frame {
  stop: number
  kind: Scene['kind']
  /** How much of the scene is over, from 0 to 1. */
  part: number
  /** How many of the climbs of this stop are shown. */
  shown: number
}

export function frameAt(scenes: Scene[], stops: Stop[], time: number): Frame {
  const scene = scenes.findLast((candidate) => candidate.from <= time) ?? scenes[0]!
  const part = Math.min(1, Math.max(0, (time - scene.from) / scene.length))
  const count = stops[scene.stop]!.moments.length
  // All are there a moment before it goes on.
  const shown = { travel: 0, stay: Math.min(count, Math.ceil((part / 0.75) * count)), end: count }[scene.kind]
  return { stop: scene.stop, kind: scene.kind, part, shown }
}

/** The stops that were reached, without the one the person is still on the way to. */
export const reachedAt = (stops: Stop[], { stop, kind }: Pick<Frame, 'stop' | 'kind'>) =>
  stops.slice(0, kind === 'travel' ? stop : stop + 1)

/** Each area once, with the days spent there. */
export function visitsOf(reached: Stop[]): { area: AreaItem; days: number }[] {
  const visits = new Map<AreaItem, number>()
  for (const { area } of reached) visits.set(area, (visits.get(area) ?? 0) + 1)
  return [...visits].map(([area, days]) => ({ area, days }))
}

/** The line from area to area. */
export const hopsOf = (reached: Stop[]): Place[] =>
  reached.flatMap(({ area }, index) => (reached[index - 1]?.area === area ? [] : [area]))

/** Where the person is on the way to a stop. */
export function travellerAt(stops: Stop[], { stop, part }: Frame): Place {
  const to = stops[stop]!.area
  const from = stops[stop - 1]?.area ?? to
  const travelled = Math.max(0, (part - CAMERA) / (1 - CAMERA))
  return { lat: from.lat + (to.lat - from.lat) * travelled, lng: from.lng + (to.lng - from.lng) * travelled }
}

/** What the map shows in a scene: both ends of a way, or the whole year at the start and at the end. */
export const placesIn = (stops: Stop[], stop: number, kind: Scene['kind']): Place[] =>
  kind === 'end' || stop === 0 ? stops.map(({ area }) => area) : [stops[stop - 1]!.area, stops[stop]!.area]

/** The numbers until a point in the film. At its end they are the ones of the year in review. */
export function totalsAt(stops: Stop[], stop: number, shown: number) {
  const past = [...stops.slice(0, stop), ...(shown ? [{ ...stops[stop]!, moments: stops[stop]!.moments.slice(0, shown) }] : [])]
  const sent = past.flatMap(({ moments }) => moments).filter(({ log }) => isSend(log.status))
  return {
    days: new Set(past.map(({ date }) => date)).size,
    climbs: new Set(sent.map(({ climb }) => climb)).size,
    areas: new Set(past.map(({ area }) => area)).size,
  }
}

/** What was climbed on the days of a trace. */
export function momentsOn(view: View, userId: string, trace: { startedAt: number; endedAt: number }): Moment[] {
  return view.climbs
    .flatMap((climb) => climb.logs.map((log) => ({ climb, log })))
    .filter(({ log }) => log.createdBy === userId && log.status !== 'todo' && isOn(trace, log.date))
    .map(toMoment)
    .sort(byTime)
}

/** Metres from the climb. Further away, the entry was made later, such as on the way home. */
const AT_THE_CLIMB = 1000

/** Where it happened: the position of the climb if it has its own, otherwise where the trace was then. */
export function placeOfMoment({ climb, time }: Moment, trace: Trace | null): Place {
  const known = placeOf(climb)
  if (climb.lat !== null || !trace || time === null || time < trace.startedAt || time > trace.endedAt) return known
  const traced = placeAt(trace, time)
  return distance(traced, known) <= AT_THE_CLIMB ? traced : known
}

const SAME_SPOT = 40

/** Climbs next to each other share a marker, otherwise nobody could read the labels. */
export function spotsOf(moments: Moment[], trace: Trace | null): { place: Place; moments: Moment[] }[] {
  const spots: { place: Place; moments: Moment[] }[] = []
  for (const moment of moments) {
    const place = placeOfMoment(moment, trace)
    const spot = spots.find((candidate) => distance(candidate.place, place) <= SAME_SPOT)
    if (spot) spot.moments.push(moment)
    else spots.push({ place, moments: [moment] })
  }
  return spots
}
