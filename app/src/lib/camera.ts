import type { Place } from './view.ts'

/** A point on the web map, from 0 to 1 in both directions. */
export interface Point {
  x: number
  y: number
}
/** The middle of what is shown. At zoom z the whole world is 256 * 2^z pixels wide. */
export interface View extends Point {
  zoom: number
}
export interface Box {
  width: number
  height: number
}

export function project({ lat, lng }: Place): Point {
  const sin = Math.sin((lat * Math.PI) / 180)
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) }
}

export const worldSize = (zoom: number) => 256 * 2 ** zoom

/** The closest view that shows all places inside the margin. */
export function fit(places: Place[], box: Box, margin: number, maxZoom: number): View {
  const points = places.map(project)
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const zoom = Math.min(
    maxZoom,
    Math.log2((box.width - 2 * margin) / (256 * (right - left))),
    Math.log2((box.height - 2 * margin) / (256 * (bottom - top))),
  )
  return { x: (left + right) / 2, y: (top + bottom) / 2, zoom }
}

/** A calm move that starts and ends slowly. The middle moves in step with the scale, so nothing swings out. */
export function moveBetween(from: View, to: View, part: number): View {
  const eased = part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2
  const zoom = from.zoom + (to.zoom - from.zoom) * eased
  const change = 2 ** -to.zoom - 2 ** -from.zoom
  const share = Math.abs(to.zoom - from.zoom) < 0.01 ? eased : (2 ** -zoom - 2 ** -from.zoom) / change
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, zoom }
}

/** The map tiles that cover a view. */
export function tilesIn(view: View, box: Box, z: number): { x: number; y: number; z: number }[] {
  const size = worldSize(view.zoom)
  const count = 2 ** z
  const range = (middle: number, length: number) => {
    const first = Math.floor((middle - length / 2 / size) * count)
    const last = Math.floor((middle + length / 2 / size) * count)
    return Array.from({ length: last - first + 1 }, (_, i) => first + i)
  }
  return range(view.y, box.height)
    .filter((y) => y >= 0 && y < count)
    .flatMap((y) => range(view.x, box.width).map((x) => ({ x: ((x % count) + count) % count, y, z })))
}
