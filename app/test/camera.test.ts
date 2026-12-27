import { expect, it } from 'vitest'
import { fit, moveBetween, project, tilesIn, worldSize } from '../src/lib/camera.ts'

const box = { width: 1000, height: 1000 }
const wood = { lat: 46.5, lng: 9.4 }
const ceuse = { lat: 44.5, lng: 5.9 }

it('shows all places inside the margin', () => {
  const view = fit([wood, ceuse], box, 100, 12)
  const pixels = [wood, ceuse].map(project).flatMap(({ x, y }) => [x - view.x, y - view.y].map((part) => part * worldSize(view.zoom)))
  expect(Math.max(...pixels.map(Math.abs))).toBeCloseTo(400)
})

it('does not go closer than allowed for a single place', () => {
  expect(fit([wood], box, 100, 12)).toEqual({ ...project(wood), zoom: 12 })
})

it('moves from one view to the other', () => {
  const near = fit([wood], box, 100, 12)
  const far = fit([wood, ceuse], box, 100, 12)
  for (const [part, view] of [[0, near], [1, far]] as const) {
    const moved = moveBetween(near, far, part)
    expect(moved.x).toBeCloseTo(view.x, 9)
    expect(moved.y).toBeCloseTo(view.y, 9)
    expect(moved.zoom).toBeCloseTo(view.zoom, 9)
  }
  const half = moveBetween(near, far, 0.5)
  // The place stays in sight all the way.
  expect(Math.abs(project(wood).x - half.x) * worldSize(half.zoom)).toBeLessThan(500)
})

it('knows the tiles of a view', () => {
  expect(tilesIn({ x: 0.5, y: 0.5, zoom: 1 }, { width: 200, height: 200 }, 1)).toHaveLength(4)
  // Around the date line the other side of the world comes next, above the pole nothing.
  expect(tilesIn({ x: 0, y: 0, zoom: 1 }, { width: 200, height: 200 }, 1)).toEqual([
    { x: 1, y: 0, z: 1 },
    { x: 0, y: 0, z: 1 },
  ])
})
