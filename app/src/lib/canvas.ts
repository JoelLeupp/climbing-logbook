import { gradeTier } from '@logbook/shared'

/** What the picture and the video of the year are drawn with. */
export const SANS = '"Spline Sans Variable", sans-serif'
export const MONO = '"Spline Sans Mono Variable", monospace'

export const loadFonts = () =>
  Promise.all([document.fonts.load(`650 40px ${SANS}`), document.fonts.load(`650 40px ${MONO}`)])

export const colour = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** One line of text. What does not fit into the width ends in dots. */
export function write(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  fill: string,
  width: number,
) {
  c.font = font
  c.fillStyle = fill
  let line = text
  while (line.length > 1 && c.measureText(line).width > width) line = `${line.replace(/…$/, '').slice(0, -1).trimEnd()}…`
  c.fillText(line, x, y)
}

/** The badge of a grade, 136 x 84. */
export function drawGrade(c: CanvasRenderingContext2D, grade: string | null, x: number, y: number) {
  const tier = gradeTier(grade)
  c.fillStyle = colour(`--tier-${tier}`)
  c.beginPath()
  c.roundRect(x, y, 136, 84, 14)
  c.fill()
  c.textAlign = 'center'
  const text = tier === 1 || tier === 3 ? colour('--tier-7') : colour('--bg')
  write(c, grade ?? '?', x + 68, y + 56, `650 42px ${MONO}`, text, 130)
  c.textAlign = 'left'
}

/** Fills the box with the middle of the picture. */
export function drawCover(c: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.width, h / image.height)
  const sw = w / scale
  const sh = h / scale
  c.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h)
}
