import { gradeTier } from '@logbook/shared'

/** Everything on the picture, already translated. */
export interface YearPicture {
  year: string
  title: string
  name: string
  numbers: { value: number; label: string }[]
  highlights: { label: string; grade?: string; name: string }[]
  tiers: number[]
  photos: Blob[]
}

/** 4:5, the tallest format chats and photo feeds show without cropping. */
export const PICTURE = { width: 1080, height: 1350 }
const PHOTO_HEIGHT = 620
const MARGIN = 64
const GAP = 8

const colour = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** The picture as a JPEG. */
export async function drawYear(picture: YearPicture): Promise<Blob> {
  const sans = '"Spline Sans Variable", sans-serif'
  const mono = '"Spline Sans Mono Variable", monospace'
  const [images] = await Promise.all([
    Promise.all(picture.photos.map((blob) => createImageBitmap(blob))),
    document.fonts.load(`650 40px ${sans}`),
    document.fonts.load(`650 40px ${mono}`),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = PICTURE.width
  canvas.height = PICTURE.height
  const c = canvas.getContext('2d')!
  const inner = PICTURE.width - 2 * MARGIN

  const write = (text: string, x: number, y: number, font: string, fill: string, width = inner) => {
    c.font = font
    c.fillStyle = fill
    let line = text
    while (line.length > 1 && c.measureText(line).width > width) line = `${line.replace(/…$/, '').slice(0, -1).trimEnd()}…`
    c.fillText(line, x, y)
  }

  c.fillStyle = colour('--bg')
  c.fillRect(0, 0, PICTURE.width, PICTURE.height)

  if (images.length) drawPhotos(c, images)
  else drawRidges(c)
  images.forEach((image) => image.close())

  const shade = c.createLinearGradient(0, PHOTO_HEIGHT - 330, 0, PHOTO_HEIGHT)
  shade.addColorStop(0, 'rgb(28 27 25 / 0)')
  shade.addColorStop(1, 'rgb(28 27 25 / 0.82)')
  c.fillStyle = shade
  c.fillRect(0, PHOTO_HEIGHT - 330, PICTURE.width, 330)
  write(picture.year, MARGIN - 6, PHOTO_HEIGHT - 92, `700 168px ${sans}`, '#fff')
  write([picture.title, picture.name].filter(Boolean).join(' · '), MARGIN, PHOTO_HEIGHT - 36, `550 38px ${sans}`, '#fff')

  const column = inner / picture.numbers.length
  picture.numbers.forEach(({ value, label }, index) => {
    const x = MARGIN + index * column
    write(String(value), x, PHOTO_HEIGHT + 122, `650 84px ${mono}`, colour('--ink'), column - 12)
    write(label, x, PHOTO_HEIGHT + 164, `450 29px ${sans}`, colour('--ink-soft'), column - 12)
  })

  const total = picture.tiers.reduce((sum, count) => sum + count, 0)
  let x = MARGIN
  c.save()
  c.beginPath()
  c.roundRect(MARGIN, PHOTO_HEIGHT + 204, inner, 28, 14)
  c.clip()
  c.fillStyle = colour('--hairline')
  c.fillRect(MARGIN, PHOTO_HEIGHT + 204, inner, 28)
  picture.tiers.forEach((count, index) => {
    if (!count) return
    const width = (count / total) * inner
    c.fillStyle = colour(`--tier-${index + 1}`)
    c.fillRect(x, PHOTO_HEIGHT + 204, width, 28)
    x += width
  })
  c.restore()

  picture.highlights.forEach(({ label, grade, name }, index) => {
    const y = PHOTO_HEIGHT + 272 + index * 116
    let left = MARGIN
    if (grade) {
      const tier = gradeTier(grade)
      c.fillStyle = colour(`--tier-${tier}`)
      c.beginPath()
      c.roundRect(MARGIN, y, 136, 84, 14)
      c.fill()
      c.textAlign = 'center'
      const text = tier === 1 || tier === 3 ? colour('--tier-7') : colour('--bg')
      write(grade, MARGIN + 68, y + 56, `650 42px ${mono}`, text)
      c.textAlign = 'left'
      left += 164
    }
    write(label, left, y + 28, `450 28px ${sans}`, colour('--ink-soft'), PICTURE.width - MARGIN - left)
    write(name, left, y + 74, `600 42px ${sans}`, colour('--ink'), PICTURE.width - MARGIN - left)
  })

  c.textAlign = 'right'
  write('Climbing Logbook', PICTURE.width - MARGIN, PICTURE.height - 44, `550 26px ${sans}`, colour('--ink-soft'))

  // Not toBlob: Chromium only runs it when the page is idle, which can take several seconds.
  const [, base64 = ''] = canvas.toDataURL('image/jpeg', 0.92).split(',')
  return new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: 'image/jpeg' })
}

function drawPhotos(c: CanvasRenderingContext2D, images: ImageBitmap[]) {
  const { width } = PICTURE
  const height = PHOTO_HEIGHT
  const half = (width - GAP) / 2
  const low = (height - GAP) / 2
  const large = Math.round(width * 0.64)
  const boxes = {
    1: [[0, 0, width, height]],
    2: [
      [0, 0, half, height],
      [half + GAP, 0, half, height],
    ],
    3: [
      [0, 0, large, height],
      [large + GAP, 0, width - large - GAP, low],
      [large + GAP, low + GAP, width - large - GAP, low],
    ],
  }[Math.min(images.length, 3) as 1 | 2 | 3] as [number, number, number, number][]
  boxes.forEach(([x, y, w, h], index) => {
    const image = images[index]!
    const scale = Math.max(w / image.width, h / image.height)
    const sw = w / scale
    const sh = h / scale
    c.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h)
  })
}

/** Mountains in the colours of the app, for a year without photos. */
function drawRidges(c: CanvasRenderingContext2D) {
  c.fillStyle = colour('--moss-tint')
  c.fillRect(0, 0, PICTURE.width, PHOTO_HEIGHT)
  const ridges: [string, number[]][] = [
    ['--tier-1', [330, 210, 300, 120, 250, 170, 340, 260]],
    ['--tier-3', [420, 380, 250, 360, 300, 400, 230, 330]],
    ['--moss', [470, 520, 430, 480, 380, 460, 420, 500]],
  ]
  for (const [name, heights] of ridges) {
    c.fillStyle = colour(name)
    c.beginPath()
    c.moveTo(0, PHOTO_HEIGHT)
    heights.forEach((y, index) => c.lineTo((index / (heights.length - 1)) * PICTURE.width, y))
    c.lineTo(PICTURE.width, PHOTO_HEIGHT)
    c.fill()
  }
}
