import { fit, moveBetween, project, tilesIn, worldSize, type View } from './camera.ts'
import { MONO, SANS, colour, drawCover, drawGrade, loadFonts, write } from './canvas.ts'
import {
  CAMERA,
  frameAt,
  hopsOf,
  placesIn,
  reachedAt,
  scenesOf,
  totalsAt,
  travellerAt,
  visitsOf,
  type Frame,
  type Stop,
} from './journey.ts'
import { LAYERS, loadTile, type MapLayer } from './tiles.ts'
import type { Place } from './view.ts'

/** 9:16, the whole screen of a phone. */
const WIDTH = 1080
const HEIGHT = 1920
const MAP = { width: WIDTH, height: 1180 }
const MARGIN = 64
const FRAME_RATE = 30
const BITRATE = 4_000_000
/** Longer videos are not watched to the end, and chats make them ugly. */
const MAX_LENGTH = 50_000
/** The last picture stays for a while, to read it. */
const HOLD = 2500
/** Closer would hide the way from one area to the next. */
const AREA_ZOOM = 12
const ROWS = 4

/** What is written in the video, already translated. */
export interface VideoTexts {
  title: string
  name: string
  labels: { days: string; climbs: string; areas: string }
  day: (date: string) => string
  best: { grade: string | null; name: string; label: string }[]
}

/**
 * How this device can make videos, or null. H.264 plays everywhere, VP9 is for browsers without it.
 * Needs https, localhost or the Android app.
 */
export async function videoFormat() {
  if (!('VideoEncoder' in window)) return null
  const { getFirstEncodableVideoCodec } = await import('mediabunny')
  for (const width of [WIDTH, 720]) {
    const size = { width, height: (width / 9) * 16 }
    const codec = await getFirstEncodableVideoCodec(['avc', 'vp9'], size)
    if (codec) return { ...size, codec }
  }
  return null
}

/** Draws the animated year frame by frame. As fast as the device can, not in real time. */
export async function filmYear(
  stops: Stop[],
  texts: VideoTexts,
  layerId: MapLayer['id'],
  photoOf: (stop: Stop) => Promise<Blob | null>,
  onprogress: (progress: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const format = await videoFormat()
  if (!format) throw new Error('No video encoder')
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality } = await import('mediabunny')
  await loadFonts()

  const canvas = document.createElement('canvas')
  canvas.width = format.width
  canvas.height = format.height
  const c = canvas.getContext('2d', { alpha: false })!
  c.scale(format.width / WIDTH, format.width / WIDTH)

  const film = createFilm(c, stops, texts, layerFor(stops, layerId), photoOf)
  const target = new BufferTarget()
  const output = new Output({ target, format: new Mp4OutputFormat({ fastStart: 'in-memory' }) })
  const source = new CanvasSource(canvas, { codec: format.codec, quality: new Quality({ bitrate: BITRATE }) })
  output.addVideoTrack(source, { frameRate: FRAME_RATE })
  try {
    await output.start()
    const frames = Math.ceil(((film.length + HOLD) / 1000) * FRAME_RATE)
    for (let index = 0; index < frames; index++) {
      signal.throwIfAborted()
      await film.draw((index / FRAME_RATE) * 1000)
      await source.add(index / FRAME_RATE, 1 / FRAME_RATE)
      if (index % 5) continue
      onprogress(index / frames)
      // Lets the page show the progress and react to a tap.
      await new Promise((resolve) => setTimeout(resolve))
    }
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  } finally {
    film.close()
  }
  return new Blob([target.buffer!], { type: 'video/mp4' })
}

/** The map the person looks at, or the one of the whole world when an area is outside of it. */
function layerFor(stops: Stop[], id: MapLayer['id']): MapLayer {
  const chosen = LAYERS.find((layer) => layer.id === id) ?? LAYERS[0]!
  const [[south, west], [north, east]] = (chosen.bounds ?? [[-90, -180], [90, 180]]) as [[number, number], [number, number]]
  const inside = ({ lat, lng }: Place) => lat >= south && lat <= north && lng >= west && lng <= east
  return stops.every(({ area }) => inside(area)) ? chosen : LAYERS[0]!
}

function createFilm(
  c: CanvasRenderingContext2D,
  allStops: Stop[],
  texts: VideoTexts,
  layer: MapLayer,
  photoOf: (stop: Stop) => Promise<Blob | null>,
) {
  // Never draw a trace here. It is private and may start at somebody's front door.
  const stops = allStops.map(({ trace: _, ...stop }): Stop => stop)
  const scenes = scenesOf(stops, MAX_LENGTH)
  const length = scenes.at(-1)!.from + scenes.at(-1)!.length
  const views = new Map<string, View>()
  const viewIn = (frame: Pick<Frame, 'stop' | 'kind'>) => {
    // A stay shows what the way there showed. Without a way, the person was there already.
    const way = scenes.findLast((candidate) => candidate.kind === 'travel' && candidate.stop <= frame.stop)!
    const key = frame.kind === 'end' ? 'end' : String(way.stop)
    const view = views.get(key) ?? fit(placesIn(stops, way.stop, frame.kind), MAP, 190, AREA_ZOOM)
    views.set(key, view)
    return view
  }
  const attribution = layer.attribution.replace(/<[^>]*>/g, '')
  const ink = colour('--ink')
  const soft = colour('--ink-soft')

  let scene = -1
  let from: View = viewIn({ stop: 0, kind: 'travel' })
  let to = from
  let tiles = new Map<string, { image: ImageBitmap; x: number; y: number; z: number }>()
  let photo: ImageBitmap | null = null

  // Two pixels of the video for one of the map, otherwise its names are too small to read.
  const tileZoom = (view: View) => Math.min(layer.maxNativeZoom, Math.max(0, Math.round(view.zoom - 1)))

  /** Only the tiles of the places where the map stops, to be fair to the free map servers. */
  async function loadTiles() {
    const wanted = [from, to].flatMap((view) => tilesIn(view, MAP, tileZoom(view)))
    const next: typeof tiles = new Map()
    await Promise.all(
      wanted.map(async (tile) => {
        const key = `${tile.z}/${tile.x}/${tile.y}`
        if (next.has(key)) return
        const known = tiles.get(key)
        if (known) return void next.set(key, known)
        const url = layer.url.replace('{z}', String(tile.z)).replace('{x}', String(tile.x)).replace('{y}', String(tile.y))
        // Without signal the place stays empty. The year still plays.
        const image = await loadTile(url).then(createImageBitmap).catch(() => null)
        if (image && next.has(key)) image.close()
        else if (image) next.set(key, { image, ...tile })
      }),
    )
    for (const [key, { image }] of tiles) if (!next.has(key)) image.close()
    tiles = next
  }

  async function enter(index: number) {
    if (index === scene) return
    const { stop, kind } = scenes[index]!
    from = to
    to = viewIn({ stop, kind })
    if (scene < 0 || from !== to) await loadTiles()
    scene = index
    photo?.close()
    photo = null
    if (kind === 'stay') {
      const blob = await photoOf(stops[stop]!)
      photo = blob && (await createImageBitmap(blob).catch(() => null))
    }
  }

  function drawMap(frame: Frame) {
    const moved = frame.kind === 'stay' ? 1 : Math.min(1, frame.part / CAMERA)
    const view = moveBetween(from, to, moved)
    const size = worldSize(view.zoom)
    const at = (place: Place) => {
      const point = project(place)
      return { x: (point.x - view.x) * size + MAP.width / 2, y: (point.y - view.y) * size + MAP.height / 2 }
    }
    c.fillStyle = colour('--panel')
    c.fillRect(0, 0, MAP.width, MAP.height)
    c.save()
    c.beginPath()
    c.rect(0, 0, MAP.width, MAP.height)
    c.clip()
    // The new tiles fade in over the old ones, which stay below to fill gaps.
    const zoom = tileZoom(to)
    for (const { image, x, y, z } of [...tiles.values()].sort((a, b) => Number(a.z === zoom) - Number(b.z === zoom))) {
      const edge = size / 2 ** z
      const left = (x / 2 ** z - view.x) * size + MAP.width / 2
      const top = (y / 2 ** z - view.y) * size + MAP.height / 2
      if (left > MAP.width || top > MAP.height || left + edge < 0 || top + edge < 0) continue
      c.globalAlpha = z === zoom && tileZoom(from) !== zoom ? moved : 1
      // Half a pixel more hides the seams.
      c.drawImage(image, left, top, edge + 0.5, edge + 0.5)
    }
    c.globalAlpha = 1

    const reached = reachedAt(stops, frame)
    const traveller = frame.kind === 'travel' && frame.stop > 0 ? travellerAt(stops, frame) : null
    const line = [...hopsOf(reached), ...(traveller ? [traveller] : [])].map(at)
    for (const [stroke, width] of [['rgb(255 255 255 / 0.85)', 16], [ink, 8]] as const) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.setLineDash(width === 8 ? [3, 20] : [])
      c.beginPath()
      line.forEach(({ x, y }) => c.lineTo(x, y))
      c.stroke()
    }
    c.setLineDash([])
    for (const { area, days } of visitsOf(reached)) drawArea(at(area), area.name, days)
    if (traveller) dot(at(traveller), 20, colour('--clay'))
    c.restore()
  }

  function dot({ x, y }: { x: number; y: number }, radius: number, fill: string) {
    c.beginPath()
    c.arc(x, y, radius, 0, 2 * Math.PI)
    c.fillStyle = fill
    c.fill()
    c.lineWidth = 6
    c.strokeStyle = '#fff'
    c.stroke()
  }

  function drawArea(point: { x: number; y: number }, name: string, days: number) {
    dot(point, 36, colour('--moss'))
    c.textAlign = 'center'
    write(c, String(days), point.x, point.y + 12, `650 34px ${MONO}`, '#fff', 60)
    c.font = `600 32px ${SANS}`
    const width = Math.min(420, c.measureText(name).width) + 36
    c.fillStyle = 'rgb(255 255 255 / 0.94)'
    c.beginPath()
    c.roundRect(point.x - width / 2, point.y + 46, width, 54, 12)
    c.fill()
    write(c, name, point.x, point.y + 84, `600 32px ${SANS}`, ink, 420)
    c.textAlign = 'left'
  }

  function drawFrameOfMap() {
    const shade = c.createLinearGradient(0, 0, 0, 230)
    shade.addColorStop(0, 'rgb(28 27 25 / 0.75)')
    shade.addColorStop(1, 'rgb(28 27 25 / 0)')
    c.fillStyle = shade
    c.fillRect(0, 0, WIDTH, 230)
    write(c, [texts.title, texts.name].filter(Boolean).join(' · '), MARGIN, 104, `650 52px ${SANS}`, '#fff', WIDTH - 2 * MARGIN)

    c.font = `450 24px ${SANS}`
    const width = c.measureText(attribution).width + 24
    c.fillStyle = 'rgb(255 255 255 / 0.85)'
    c.fillRect(WIDTH - width, MAP.height - 38, width, 38)
    write(c, attribution, WIDTH - width + 12, MAP.height - 11, `450 24px ${SANS}`, ink, width)

    if (!photo) return
    c.fillStyle = '#fff'
    c.beginPath()
    c.roundRect(WIDTH - 436, MAP.height - 446, 380, 380, 24)
    c.fill()
    c.save()
    c.beginPath()
    c.roundRect(WIDTH - 426, MAP.height - 436, 360, 360, 16)
    c.clip()
    drawCover(c, photo, WIDTH - 426, MAP.height - 436, 360, 360)
    c.restore()
  }

  function drawPanel(frame: Frame) {
    const inner = WIDTH - 2 * MARGIN
    c.fillStyle = colour('--bg')
    c.fillRect(0, MAP.height, WIDTH, HEIGHT - MAP.height)

    const totals = totalsAt(stops, frame.stop, frame.shown)
    ;(['days', 'climbs', 'areas'] as const).forEach((key, index) => {
      const x = MARGIN + (index * inner) / 3
      write(c, String(totals[key]), x, MAP.height + 98, `650 72px ${MONO}`, ink, inner / 3)
      write(c, texts.labels[key], x, MAP.height + 138, `450 28px ${SANS}`, soft, inner / 3 - 12)
    })
    c.fillStyle = colour('--hairline')
    c.fillRect(MARGIN, MAP.height + 168, inner, 2)

    const { area, date, moments } = stops[frame.stop]!
    const ended = frame.kind === 'end'
    write(c, ended ? texts.title : area.name, MARGIN, MAP.height + 236, `650 52px ${SANS}`, ink, ended ? inner : inner - 300)
    if (!ended) {
      c.textAlign = 'right'
      write(c, texts.day(date), WIDTH - MARGIN, MAP.height + 234, `450 32px ${MONO}`, soft, 290)
      c.textAlign = 'left'
    }

    const rows = ended
      ? texts.best
      : moments
          .slice(0, frame.shown)
          .reverse()
          .slice(0, ROWS)
          .map(({ climb }) => ({ grade: climb.grade, name: climb.name, label: '' }))
    rows.forEach(({ grade, name, label }, index) => {
      const y = MAP.height + 272 + index * 100
      drawGrade(c, grade, MARGIN, y)
      const left = MARGIN + 164
      if (label) write(c, label, left, y + 26, `450 28px ${SANS}`, soft, inner - 164)
      write(c, name, left, label ? y + 72 : y + 57, `600 42px ${SANS}`, ink, inner - 164)
    })
    c.textAlign = 'right'
    write(c, 'Climbing Logbook', WIDTH - MARGIN, HEIGHT - 26, `550 26px ${SANS}`, soft, inner)
    c.textAlign = 'left'
  }

  return {
    length,
    async draw(time: number) {
      await enter(Math.max(0, scenes.findLastIndex((candidate) => candidate.from <= time)))
      const frame = frameAt(scenes, stops, time)
      drawMap(frame)
      drawFrameOfMap()
      drawPanel(frame)
    },
    close() {
      for (const { image } of tiles.values()) image.close()
      photo?.close()
    },
  }
}
