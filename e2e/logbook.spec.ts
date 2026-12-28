import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'

const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
  'base64',
)

/** No test depends on other people's servers. */
async function mockMaps(context: BrowserContext) {
  await context.route(/opentopomap|openstreetmap\.org\/\d|geo\.admin/, (route) =>
    route.fulfill({ contentType: 'image/png', body: pixel, headers: { 'Access-Control-Allow-Origin': '*' } }),
  )
  await context.route(/nominatim/, (route) =>
    route.fulfill({
      json: [
        { display_name: 'Ausserferrera, Schweiz', lat: '46.55', lon: '9.43', boundingbox: ['46.5', '46.6', '9.4', '9.5'] },
      ],
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  )
  await context.route(/photon/, (route) =>
    route.fulfill({
      json: {
        features: [
          {
            geometry: { coordinates: [9.43, 46.55] },
            properties: { name: 'Ausserferrera', state: 'Graubünden', country: 'Schweiz', extent: [9.4, 46.6, 9.5, 46.5] },
          },
          { geometry: { coordinates: [9.44, 46.52] }, properties: { name: 'Ausserferrera Talstation', country: 'Schweiz' } },
        ],
      },
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  )
}

const test = base.extend<{ friend: Page }>({
  context: async ({ context }, use) => {
    await mockMaps(context)
    await use(context)
  },
  friend: async ({ browser, contextOptions }, use) => {
    const context = await browser.newContext(contextOptions)
    await mockMaps(context)
    await use(await context.newPage())
    await context.close()
  },
})

let accounts = 0
async function register(page: Page, name: string, link = '/#/register') {
  await page.goto(link)
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(`${name}-${Date.now()}-${accounts++}-${Math.random()}@example.com`.toLowerCase())
  await page.getByLabel(/Password/).fill('long enough')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Synced')).toBeVisible()
}

async function startAlone(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start without an account' }).click()
}

const showList = async (page: Page) => {
  const list = page.getByRole('button', { name: 'List', exact: true })
  await expect(page.getByLabel('Search a name or grade')).toBeVisible()
  if (await list.isVisible()) await list.click()
}

async function addArea(page: Page, name: string) {
  await page.goto('/#/')
  await showList(page)
  await page.getByRole('button', { name: 'New area' }).click()
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Find a place').fill('Ausserferrera')
  await page.getByRole('button', { name: 'Ausserferrera, Graubünden, Schweiz' }).click()
  await expect(page.getByLabel('Coordinates')).toHaveValue('46.55000, 9.43000')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

async function addClimb(page: Page, sector: string, name: string, grade: string) {
  await page.getByRole('button', { name: 'New sector' }).click()
  await page.getByLabel('Name', { exact: true }).fill(sector)
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'New climb' }).click()
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Grade').selectOption(grade)
  await page.getByRole('button', { name: 'crimpy' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

/** 8 seconds held upright, the way phones write them: full HD on its side with a note to turn it, and with sound. */
const film = fileURLToPath(new URL('files/phone.mp4', import.meta.url))

/** Waits until the server has every change and photo. "Synced" also shows in the moment before a sync starts. */
async function allSent(page: Page) {
  const waiting = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const open = indexedDB.open('climbing-logbook')
          open.onerror = () => reject(open.error)
          open.onsuccess = () => {
            const transaction = open.result.transaction(['entities', 'files'])
            const changes = transaction.objectStore('entities').index('dirty').count(1)
            const files = transaction.objectStore('files').index('uploaded').count(0)
            transaction.oncomplete = () => {
              open.result.close()
              resolve(changes.result + files.result)
            }
          }
        }),
    )
  await expect.poll(waiting).toBe(0)
}

async function inviteLink(page: Page): Promise<string> {
  await allSent(page)
  await page.goto('/#/settings')
  return `/#/join/${await page.locator('.code').innerText()}`
}

test('works without an account and survives a restart', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')

  await page.getByRole('button', { name: 'Todo' }).click()
  await expect(page.getByRole('button', { name: 'On your list' })).toBeVisible()
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Flash 7a ×1')
  await expect(page.getByRole('button', { name: 'Flash', exact: true })).toHaveCount(0)

  await page.reload()
  await page.goto('/#/logbook')
  await expect(page.getByText('Hardest sends')).toBeVisible()
  await expect(page.getByRole('listitem', { name: /7a–7b: 1 climbed, 1 flashed/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Todo list' })).toHaveCount(0)
})

test('undo takes back a flash and restores the todo', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  await page.getByRole('button', { name: 'Todo' }).click()
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'On your list' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Flash', exact: true })).toBeVisible()
})

test('creates an area by tapping the map', async ({ page }) => {
  await startAlone(page)
  await page.getByRole('application', { name: 'Map' }).click({ position: { x: 120, y: 200 } })
  await page.getByRole('button', { name: 'Create area here' }).click()
  await expect(page.getByLabel('Coordinates')).not.toHaveValue('')
  await page.getByLabel('Name', { exact: true }).fill('Tapped')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Tapped' })).toBeVisible()
})

test('suggests places while typing, and still searches when there are no suggestions', async ({ page, context }) => {
  const asked: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (/photon|nominatim/.test(url.host)) asked.push(`${url.host.split('.')[0]} ${url.searchParams.get('q')}`)
  })
  await startAlone(page)
  await page.goto('/#/')
  await showList(page)
  await page.getByRole('button', { name: 'New area' }).click()
  const field = page.getByLabel('Find a place')
  await field.pressSequentially('Ausserferr', { delay: 30 })
  await expect(page.getByRole('button', { name: /^Ausserferrera/ })).toHaveCount(2)
  // One request for the whole word, not one for each letter.
  expect(asked).toEqual(['photon Ausserferr'])

  await field.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Coordinates')).toHaveValue('46.52000, 9.44000')
  await expect(field).toHaveValue('Ausserferrera Talstation, Schweiz')
  await expect(page.getByRole('button', { name: /^Ausserferrera/ })).toHaveCount(0)

  await context.route(/photon/, (route) => route.abort())
  await field.fill('Ferrera')
  await field.press('Enter')
  await page.getByRole('button', { name: 'Ausserferrera, Schweiz' }).click()
  await expect(page.getByLabel('Coordinates')).toHaveValue('46.55000, 9.43000')
})

test('logs offline, then shares with a friend', async ({ page, friend, context }) => {
  await register(page, 'Joel')
  await addArea(page, 'Céüse')
  await addClimb(page, 'Berger', 'Fissure', '6a+')
  await register(friend, 'Marie', await inviteLink(page))
  await showList(friend)
  await expect(friend.getByRole('link', { name: /Céüse/ })).toBeVisible()

  // The whole app has to open at the crag, not only keep running.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.goto('/#/')
  await page.reload()
  await page.getByLabel('Search a name or grade').fill('fissure')
  await page.getByRole('link', { name: /Fissure/ }).click()
  await page.getByRole('button', { name: 'Redpoint' }).click()
  await page.getByLabel('Notes').fill('Without signal')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Without signal')).toBeVisible()
  await page.goto('/#/settings')
  await expect(page.getByText('1 change waiting').first()).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('Synced').first()).toBeVisible()

  await friend.getByRole('link', { name: 'Settings' }).click()
  await friend.getByRole('button', { name: 'Sync now' }).click()
  await friend.goto('/#/')
  await friend.getByLabel('Search a name or grade').fill('ceuse')
  await friend.getByRole('link', { name: /Céüse/ }).first().click()
  await friend.getByRole('link', { name: /Fissure/ }).click()
  await expect(friend.getByText('Without signal')).toBeVisible()
  // Somebody else's entry is not a button.
  await expect(friend.getByRole('button', { name: /Without signal/ })).toHaveCount(0)
})

test('friends see each other’s ascents in the feed and give fist bumps', async ({ page, friend }) => {
  await register(page, 'Joel')
  await page.getByRole('link', { name: 'Feed' }).click()
  await expect(page.getByText('You are the only one in the group')).toBeVisible()
  await addArea(page, 'Céüse')
  await addClimb(page, 'Berger', 'Fissure', '6a+')
  await page.getByRole('button', { name: 'Flash', exact: true }).click()

  await register(friend, 'Marie', await inviteLink(page))
  await friend.getByRole('link', { name: 'Feed' }).click()
  const outing = friend.getByRole('article', { name: /Joel, Céüse/ })
  await expect(outing).toContainText('Route 6a, Route 6a Flash')
  const bump = outing.getByRole('button', { name: 'Fist bump for Joel: Fissure' })
  await bump.click()
  await expect(bump).toHaveAttribute('aria-pressed', 'true')
  await allSent(friend)

  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Sync now' }).click()
  await page.getByRole('link', { name: 'Feed' }).click()
  await expect(page.getByText('Fist bump from Marie')).toBeVisible()
  await expect(page.getByRole('button', { name: /Fist bump for/ })).toHaveCount(0)

  await friend.goto('/#/feed')
  await bump.click()
  await expect(bump).toHaveAttribute('aria-pressed', 'false')
})

test('achievements appear with the ascent and go with it', async ({ page }) => {
  await startAlone(page)
  await expect(page.getByRole('link', { name: 'Feed' })).toHaveCount(0)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  const climb = page.url()
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Achievement: Route 7a +1')

  await page.goto('/#/achievements')
  await expect(page.getByRole('link', { name: /^Route 7a, Reached on .*, Moss Roof/ })).toBeVisible()
  await expect(page.getByText('Climb 7b or harder')).toBeVisible()

  await page.goto(climb)
  await page.getByRole('button', { name: /^Flash Flash/ }).click()
  await page.getByRole('button', { name: 'Delete entry' }).click()
  await page.getByRole('dialog', { name: 'Delete entry' }).getByRole('button', { name: 'Delete', exact: true }).click()
  await page.goto('/#/achievements')
  await expect(page.getByText('Your first achievement comes with your first send.')).toBeVisible()
})

test('the year becomes a picture with the chosen photos', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'crag.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.locator('.item img')).toBeVisible()

  await page.getByRole('link', { name: 'Logbook', exact: true }).click()
  await page.getByRole('link', { name: /Climbing year/ }).click()
  const picture = page.getByRole('img', { name: /Climbing year.*1 climbed.*Hardest route: Moss Roof 7a/ })
  await expect(picture).toBeVisible()
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1080, 1350])

  const before = await picture.getAttribute('src')
  const photo = page.getByRole('button', { name: 'Photo', pressed: true })
  await photo.click()
  await expect(photo).toHaveCount(0)
  await expect(picture).not.toHaveAttribute('src', before!)

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save picture' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^climbing-\d{4}\.jpg$/)
})

test('a trace shows where the person was and what they climbed, in order', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  const walkTo = (step: number) =>
    context.setGeolocation({ latitude: 46.55 + step * 0.0005, longitude: 9.43, accuracy: 5 })
  await walkTo(0)
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  const climb = page.url()

  await page.goto('/#/trace')
  await page.getByRole('button', { name: 'Start trace' }).click()
  const running = page.getByRole('region', { name: 'Trace is running' })
  await expect(running).toBeVisible()
  await expect(running.getByText('Waiting for GPS')).toHaveCount(0)
  const line = page.locator('.line.trace')
  for (const step of [1, 2]) {
    const before = await line.getAttribute('d')
    await walkTo(step)
    await expect(line).not.toHaveAttribute('d', before!)
  }

  // It goes on after a restart, and the climb is on it.
  await page.goto(climb)
  await page.reload()
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await page.goto('/#/')
  await page.getByRole('link', { name: /Trace is running/ }).click()
  await expect(running.getByRole('link', { name: /^1 7a Moss Roof/ })).toBeVisible()
  const before = await line.getAttribute('d')
  await walkTo(4)
  await expect(line).not.toHaveAttribute('d', before!)
  await page.getByRole('button', { name: 'Stop trace' }).click()

  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
  // Only the date and the order, no distance, duration or time of day.
  await expect(page.locator('.panel')).not.toHaveText(/\d (m|km|min|h)\b|\d:\d\d/)
  await expect(page.locator('.line.trace')).toHaveAttribute('d', /L/)
  await expect(page.locator('.marker-label')).toHaveText('1 Moss Roof')
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()

  await page.goto('/#/logbook')
  await page.getByRole('link', { name: 'Trace', exact: true }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('link', { name: /^Magic Wood/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('link', { name: /^Magic Wood/ }).click()
  await expect(page.locator('.line.trace')).toHaveAttribute('d', /L/)
})

test('says so when there is no permission for a trace', async ({ page }) => {
  await startAlone(page)
  await page.goto('/#/trace')
  await page.getByRole('button', { name: 'Start trace' }).click()
  await expect(page.getByRole('status')).toContainText('Your position is not available')
  await expect(page.getByRole('button', { name: 'Start trace' })).toBeVisible()
})

test('the time of an entry can be corrected', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  const entry = page.getByRole('button', { name: /^Flash Flash/ })
  await entry.click()
  await expect(page.getByLabel('Time')).toHaveValue(/^\d\d:\d\d$/)
  await page.getByLabel('Time').fill('07:15')
  await page.getByRole('button', { name: 'Save' }).click()
  await entry.click()
  await expect(page.getByLabel('Time')).toHaveValue('07:15')
})

test('plays the year on the map from the first day to the last', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await page.getByRole('link', { name: 'Logbook', exact: true }).click()
  await page.getByRole('link', { name: /Play the year/ }).click()
  await expect(page.getByRole('heading', { name: 'Magic Wood' })).toBeVisible()
  await expect(page.getByRole('link', { name: /7a Moss Roof/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Climbing year/ })).toBeVisible()
  await expect(page.getByText('1 climbed')).toBeVisible()

  // Dragging goes back in time and stops the film.
  await page.getByRole('slider', { name: 'Timeline' }).fill('0')
  await expect(page.getByText('0 climbed')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
})

test('the animated year becomes a video', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await page.goto(`/#/replay/${new Date().getFullYear()}`)
  await page.getByRole('button', { name: 'Share as a video' }).first().click()
  const video = page.getByLabel('Video of your climbing year')
  await expect(video).toBeVisible({ timeout: 60_000 })
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.duration)).toBeGreaterThan(3)
  expect(await video.evaluate((element: HTMLVideoElement) => element.videoWidth / element.videoHeight)).toBeCloseTo(9 / 16)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save video' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^climbing-\d{4}\.mp4$/)
})

test('a phone offers its camera, a computer does not', async ({ page, isMobile }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  const take = page.getByRole('button', { name: 'Take photo' })
  if (!isMobile) {
    await expect(page.getByRole('button', { name: 'Add photos or videos' })).toBeVisible()
    await expect(take).toBeHidden()
    await expect(page.getByRole('button', { name: 'Record video' })).toBeHidden()
    return
  }
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), take.click()])
  expect(await chooser.element().getAttribute('capture')).toBe('environment')
  await chooser.setFiles({ name: 'camera.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.locator('.item img')).toBeVisible()
  await expect(take).toBeVisible()

  const record = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Record video' }).click()
  const videoCamera = (await record).element()
  expect([await videoCamera.getAttribute('accept'), await videoCamera.getAttribute('capture')]).toEqual(['video/*', 'environment'])
  await (await record).setFiles(film)
  await expect(page.getByRole('button', { name: 'Open video' })).toBeVisible({ timeout: 30_000 })
})

test('photos reach the friend', async ({ page, friend }) => {
  await register(page, 'Joel')
  await addArea(page, 'Céüse')
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'crag.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.locator('.item img')).toBeVisible()
  await page.locator('.item').click()
  await page.getByLabel('Caption').fill('Evening light')
  await page.getByRole('button', { name: 'Close' }).click()

  await register(friend, 'Marie', await inviteLink(page))
  await showList(friend)
  await friend.getByRole('link', { name: /Céüse/ }).click()
  await expect(friend.getByRole('img', { name: 'Evening light' })).toBeVisible()
})

test('videos get smaller, and only their picture reaches the friend until it is opened', async ({ page, friend }) => {
  const downloads: string[] = []
  friend.on('request', (request) => {
    if (request.method() === 'GET' && request.url().includes('/api/media/')) downloads.push(request.url())
  })
  await register(page, 'Joel')
  await addArea(page, 'Céüse')
  await addClimb(page, 'Berger', 'Fissure', '6a+')
  const climb = new URL(page.url()).hash
  await page.locator('input[type=file][multiple]').setInputFiles(film)
  await expect(page.getByRole('button', { name: 'Open video' })).toBeVisible({ timeout: 30_000 })
  const link = await inviteLink(page)

  await register(friend, 'Marie', link)
  await friend.goto(`/${climb}`)
  await expect(friend.getByRole('img', { name: 'Video' })).toBeVisible()
  expect(downloads).toHaveLength(1)
  expect(downloads[0]).toMatch(/\/poster$/)

  await friend.getByRole('button', { name: 'Open video' }).click()
  const video = friend.getByRole('dialog', { name: 'Video' }).locator('video')
  await expect(video).toBeVisible()
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight])).toEqual([720, 1280])
  expect(downloads).toHaveLength(2)
  const stored = await video.evaluate(async (v: HTMLVideoElement) => {
    const blob = await (await fetch(v.src)).blob()
    const text = await blob.text()
    return { size: blob.size, place: text.includes('+46.5'), sound: text.includes('mp4a') }
  })
  expect(stored.size).toBeLessThan(statSync(film).size)
  // The place where it was filmed stays on the phone, the sound does not.
  expect(readFileSync(film, 'latin1').includes('+46.5')).toBe(true)
  expect(stored).toMatchObject({ place: false, sound: true })
  await video.evaluate((v: HTMLVideoElement) => v.play())
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.3)
})

test('a video that cannot be read says so, and a cancelled one adds nothing', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  const input = page.locator('input[type=file][multiple]')
  await input.setInputFiles({ name: 'old.avi', mimeType: 'video/x-msvideo', buffer: Buffer.from('nothing') })
  await expect(page.getByRole('status')).toContainText('This format is not supported')

  await input.setInputFiles(film)
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(page.locator('.item')).toHaveCount(0)
})

test('entries made without an account move into the group', async ({ page, friend }) => {
  await startAlone(page)
  await addArea(page, 'Local Crag')
  await page.goto('/#/register')
  await expect(page.getByText('1 area or climb from this device')).toBeVisible()
  await register(page, 'Joel')
  await register(friend, 'Marie', await inviteLink(page))
  await showList(friend)
  await expect(friend.getByRole('link', { name: /Local Crag/ })).toBeVisible()
})

test('a backup restores everything on another device, once', async ({ page, friend }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'crag.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.locator('.item img')).toBeVisible()
  await page.locator('input[type=file][multiple]').setInputFiles(film)
  await expect(page.getByRole('button', { name: 'Open video' })).toBeVisible({ timeout: 30_000 })
  await page.goto('/#/settings')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save backup' }).click(),
  ])
  const file = await download.path()

  await startAlone(friend)
  await friend.goto('/#/settings')
  await friend.locator('input[type=file]').setInputFiles({ name: 'b.zip', mimeType: 'application/zip', buffer: await readAll(file) })
  await expect(friend.getByRole('status')).toContainText('6 entries added')
  await friend.locator('input[type=file]').setInputFiles({ name: 'b.zip', mimeType: 'application/zip', buffer: await readAll(file) })
  await expect(friend.getByRole('status')).toContainText('0 entries added')
  await friend.goto('/#/logbook')
  await friend.getByRole('link', { name: /Moss Roof/ }).first().click()
  await expect(friend.locator('.item img')).toHaveCount(2)
  await friend.getByRole('button', { name: 'Open video' }).click()
  await expect
    .poll(() => friend.locator('dialog video').evaluate((v: HTMLVideoElement) => v.videoHeight))
    .toBe(1280)
})

test('deleting an area can be undone', async ({ page }) => {
  await startAlone(page)
  await addArea(page, 'Magic Wood')
  await addClimb(page, 'Bridge', 'Moss Roof', '7a')
  await page.goto('/#/')
  await showList(page)
  await page.getByRole('link', { name: /Magic Wood/ }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('dialog')).toContainText('1 route')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('link', { name: /Magic Wood/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('link', { name: /Magic Wood/ }).click()
  await expect(page.getByRole('link', { name: /Moss Roof/ })).toBeVisible()
})

test('switches language without leaving the page', async ({ page }) => {
  await startAlone(page)
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Deutsch' }).click()
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible()
  await page.getByRole('button', { name: 'Français' }).click()
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible()
})

/** Everything that can be tapped and lies outside the part of the screen the phone leaves to the app. */
const outOfReach = (page: Page, inside: string, safe: { right: number; bottom: number }) =>
  page.evaluate(
    ({ inside, safe }) => {
      const right = visualViewport!.width - safe.right + 0.5
      const bottom = visualViewport!.height - safe.bottom + 0.5
      const found: string[] = []
      for (const element of document.querySelectorAll<HTMLElement>(inside)) {
        if (!element.checkVisibility()) continue
        element.scrollIntoView({ block: 'center' })
        const box = element.getBoundingClientRect()
        if (box.right > right || box.bottom > bottom)
          found.push(`${element.innerText || element.ariaLabel || element.tagName}: ${box.right}, ${box.bottom}`)
      }
      const { scrollWidth } = document.documentElement
      if (scrollWidth > visualViewport!.width) found.push(`${location.hash} is ${scrollWidth} wide`)
      return found
    },
    { inside, safe },
  )

const phones = [
  { name: 'upright', size: { width: 360, height: 780 }, safe: { top: 36, right: 0, bottom: 48 }, text: 100 },
  { name: 'upright with large text', size: { width: 360, height: 780 }, safe: { top: 36, right: 0, bottom: 48 }, text: 130 },
  { name: 'on its side', size: { width: 780, height: 360 }, safe: { top: 24, right: 48, bottom: 0 }, text: 100 },
  { name: 'large and on its side', size: { width: 915, height: 412 }, safe: { top: 24, right: 48, bottom: 24 }, text: 100 },
]
for (const { name, size, safe, text } of phones) {
  test(`the buttons of the phone cover no button of the app: ${name}`, async ({ page, isMobile }) => {
    test.skip(!isMobile)
    await page.setViewportSize(size)
    await startAlone(page)
    await addArea(page, 'Magic Wood')
    const area = new URL(page.url()).hash
    await addClimb(page, 'Bridge', 'Moss Roof', '7a')
    const climb = new URL(page.url()).hash
    // What Capacitor sets on a phone with back and home buttons.
    await page.evaluate(
      ({ safe, text }) => {
        const { style } = document.documentElement
        for (const [edge, width] of Object.entries(safe)) style.setProperty(`--safe-area-inset-${edge}`, `${width}px`)
        style.fontSize = `${text}%`
      },
      { safe, text },
    )
    const tappable = 'button, a[href], input, select, textarea'
    const inDialog = tappable.replace(/[^,]+/g, 'dialog $&')

    for (const [language, redpoint] of [
      ['English', 'Redpoint'],
      ['Deutsch', 'Rotpunkt'],
      ['Français', 'Après travail'],
    ] as const) {
      await page.goto('/#/settings')
      await page.getByRole('button', { name: language }).click()
      for (const hash of ['#/settings', '#/', area, '#/logbook', '#/achievements', '#/trace', climb]) {
        await page.goto(`/${hash}`)
        await expect(page.locator('main').getByRole('button').or(page.locator('main a')).first()).toBeVisible()
        expect.soft(await outOfReach(page, tappable, safe), `${language} ${hash}`).toEqual([])
      }
      await page.getByRole('button', { name: redpoint, exact: true }).click()
      await expect(page.getByRole('dialog', { name: redpoint })).toBeVisible()
      // The sheet slides in.
      await page.locator('dialog').evaluate((sheet) => Promise.all(sheet.getAnimations().map((run) => run.finished)))
      expect.soft(await outOfReach(page, inDialog, safe), `${language} dialog`).toEqual([])
      await page.locator('dialog header button').click()
    }
  })
}

async function readAll(path: string): Promise<Buffer> {
  const { readFile } = await import('node:fs/promises')
  return readFile(path)
}
