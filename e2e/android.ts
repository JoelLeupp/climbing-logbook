/**
 * Installs the debug APK on a connected device or emulator and logs a climb in it. Then installs the APK
 * we publish over it, like an update on a phone, and checks that the climb is still there.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { _android as android, expect } from '@playwright/test'

const pkg = 'io.github.joelleupp.climbinglogbook'
const [debugApk, publishedApk] = process.argv.slice(2)
if (!debugApk || !publishedApk) throw new Error('Usage: node e2e/android.ts <debug.apk> <published.apk>')

const out = 'test-results/android'
mkdirSync(out, { recursive: true })


const [device] = await android.devices()
if (!device) throw new Error('No Android device connected')
device.setDefaultTimeout(60_000)
/** FAIL means that adb lost the device for a moment and refused to pass the command on, so it never ran. */
async function shell(command: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      return (await device!.shell(command)).toString()
    } catch (error) {
      if (attempt === 4 || !String(error).includes('FAIL')) throw error
      const state = execFileSync(`${process.env.ANDROID_HOME}/platform-tools/adb`, ['devices', '-l'])
      console.log(`adb refused "${command}", attempt ${attempt}. ${state}`)
      await new Promise((resolve) => setTimeout(resolve, 3000))
    }
  }
}
const install = async (apk: string) => {
  await device.installApk(readFileSync(apk))
  console.log(apk, await shell(`dumpsys package ${pkg} | grep -E 'versionName|versionCode'`))
}
const start = () => shell(`am start -W -n ${pkg}/.MainActivity`)
/** Taps something in another app, found by a part of its description in the view tree. Returns the command. */
async function tapOutside(pattern: RegExp, attempts = 20) {
  let tree = ''
  for (let attempt = 0; attempt < attempts; attempt++) {
    tree = await shell('rm -f /data/local/tmp/view.xml; uiautomator dump /data/local/tmp/view.xml > /dev/null 2>&1; cat /data/local/tmp/view.xml')
    const node = tree.match(/<node [^>]*>/g)?.find((text) => pattern.test(text))
    const bounds = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number)
    if (bounds) {
      const [left, top, right, bottom] = bounds as [number, number, number, number]
      // Above the middle: the camera draws its button half under the back and home buttons.
      const tap = `input tap ${(left + right) / 2} ${Math.round(top + (bottom - top) / 4)}`
      await shell(tap)
      return tap
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`${pattern} is not on the screen: ${tree}`)
}
const shot = (name: string) => device.screenshot({ path: `${out}/${name}.png` })

try {
  await install(debugApk)
  // A real position, so the GPS button can be tried.
  await shell(`pm grant ${pkg} android.permission.ACCESS_FINE_LOCATION`)
  await shell(`pm grant ${pkg} android.permission.ACCESS_COARSE_LOCATION`)
  // A narrow phone with back and home buttons instead of gestures.
  await shell('wm density 480')
  await shell('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton')
  await shell(`cmd locale set-app-locales ${pkg} --locales en-GB`)
  expect(await shell(`dumpsys package ${pkg}`)).toContain('DEBUGGABLE')
  await start()

  let page = await (await device.webView({ pkg })).page()
  page.setDefaultTimeout(30_000)
  await page.getByRole('button', { name: 'English' }).click()
  await shot('1-welcome')
  await page.getByRole('button', { name: 'Start without an account' }).click()
  await page.getByRole('button', { name: 'List', exact: true }).click()
  await page.getByRole('button', { name: 'New area' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Magic Wood')
  await page.getByLabel('Coordinates').fill('46.5272, 9.4418')
  await page.getByLabel('Coordinates').press('Tab')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Magic Wood' })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'New sector' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Bridge')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'New climb' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Moss Roof')
  await page.getByLabel('Grade').selectOption('7a')
  await page.getByRole('button', { name: 'Save' }).click()
  // The address changes only once the climb is stored.
  await expect(page.getByRole('heading', { name: 'Moss Roof' })).toBeVisible()

  // German has the longest labels. The dialog still has to end above the buttons of the phone.
  const climb = page.url()
  await page.goto('http://localhost/#/settings')
  await page.getByRole('button', { name: 'Deutsch' }).click()
  await page.goto(climb)
  await page.getByRole('button', { name: 'Rotpunkt', exact: true }).click()
  await page.waitForTimeout(1000)
  await shot('redpoint-german')
  const room = await page.getByRole('button', { name: 'Speichern' }).evaluate((button) => {
    const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-bottom')) || 0
    return visualViewport!.height - safe - button.getBoundingClientRect().bottom
  })
  expect(room).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Schliessen' }).click()
  await page.goto('http://localhost/#/settings')
  await page.getByRole('button', { name: 'English' }).click()
  await page.goto(climb)

  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Flash 7a')
  await shot('2-flash')

  // The camera app of the phone takes the photo.
  await shell('pm grant com.android.camera2 android.permission.ACCESS_FINE_LOCATION')
  await page.getByRole('button', { name: 'Take photo' }).click()
  await expect.poll(() => shell('dumpsys activity activities | grep -i ResumedActivity'), { timeout: 30_000 }).toMatch(/camera/i)
  await shot('camera-open')
  // The button is there before the camera is ready, and then a tap does nothing.
  for (let attempt = 1; ; attempt++) {
    await tapOutside(/resource-id="[^"]*shutter_button"/)
    try {
      await tapOutside(/resource-id="[^"]*done_button"/)
      break
    } catch (error) {
      if (attempt === 3) throw error
    }
  }
  await expect(page.locator('.item img')).toBeVisible({ timeout: 30_000 })
  await shot('camera-photo')

  // A video as phones write it, made smaller by the WebView of the phone.
  const videos = page.getByRole('button', { name: 'Open video' })
  /** What the app stored. Read without showing the player, because that ends the whole emulator. */
  const storedVideos = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const open = indexedDB.open('climbing-logbook')
        open.onsuccess = () => resolve(open.result)
      })
      const files = await new Promise<{ blob: Blob }[]>((resolve) => {
        const all = db.transaction('files').objectStore('files').getAll()
        all.onsuccess = () => resolve(all.result)
      })
      db.close()
      const videos = files.map(({ blob }) => blob).filter((blob) => blob.type.startsWith('video/'))
      return Promise.all(
        videos.map(
          ({ size, type }, index) =>
            new Promise<{ size: number; type: string; width: number; height: number }>((resolve, reject) => {
              const video = document.createElement('video')
              video.onloadedmetadata = () => resolve({ size, type, width: video.videoWidth, height: video.videoHeight })
              video.onerror = () => reject(new Error(video.error?.message))
              video.src = URL.createObjectURL(videos[index]!)
            }),
        ),
      )
    })
  await page.locator('input[type=file][multiple]').setInputFiles({
    name: 'phone.mp4',
    mimeType: 'video/mp4',
    buffer: readFileSync(new URL('files/phone.mp4', import.meta.url)),
  })
  await expect(videos).toHaveCount(1, { timeout: 120_000 })
  await expect(page.locator('.item img')).toHaveCount(2)
  const converted = await storedVideos()
  console.log('The video:', converted)
  expect(converted).toMatchObject([{ width: 720, height: 1280 }])
  await shot('video')

  // The button opens the camera app for filming.
  for (const permission of ['CAMERA', 'RECORD_AUDIO'])
    await shell(`pm grant com.android.camera2 android.permission.${permission}`)
  await page.getByRole('button', { name: 'Record video' }).click()
  await expect.poll(() => shell('dumpsys activity activities | grep -i ResumedActivity'), { timeout: 30_000 }).toMatch(/camera/i)
  // Filming itself is reported but not required: the encoder of a slow emulator may not write a single frame.
  try {
    // The button is there before the camera is ready.
    await new Promise((resolve) => setTimeout(resolve, 3000))
    // Its place cannot be looked up while filming, because the view tree is only readable when nothing moves.
    const shutter = await tapOutside(/resource-id="[^"]*shutter_button"/)
    await new Promise((resolve) => setTimeout(resolve, 15_000))
    await shot('camera-filming')
    await shell(shutter)
    await tapOutside(/resource-id="[^"]*done_button"/, 5)
    await expect(videos).toHaveCount(2, { timeout: 60_000 })
    console.log('With the filmed video:', await storedVideos())
  } catch (error) {
    console.log('::warning::The camera app of the emulator did not deliver a video.', String(error).slice(0, 300))
    await shot('camera-not-filmed')
  }
  // Leaves the camera app if it is still open.
  await start()
  await expect(page.getByRole('button', { name: 'Record video' })).toBeEnabled()

  // A trace has to go on while the app is in the background and the screen is off.
  const walkTo = (step: number) =>
    execFileSync(`${process.env.ANDROID_HOME}/platform-tools/adb`, ['emu', 'geo', 'fix', '9.4418', String(46.5272 + step * 0.0005)])
  const walk = async (from: number, to: number) => {
    for (let step = from; step <= to; step++) {
      walkTo(step)
      await new Promise((resolve) => setTimeout(resolve, 4000))
    }
  }
  await shell(`pm grant ${pkg} android.permission.POST_NOTIFICATIONS`)
  await page.goto('http://localhost/#/trace')
  await page.getByRole('button', { name: 'Start trace' }).click()
  await expect(page.getByRole('button', { name: 'Stop trace' })).toBeVisible()
  await walk(0, 3)
  await shell('input keyevent HOME')
  await shell('input keyevent SLEEP')
  await walk(4, 14)
  expect(await shell('dumpsys notification --noredact')).toContain('Trace is running')
  await shell('input keyevent WAKEUP')
  await shell('wm dismiss-keyguard')
  await start()
  await page.getByRole('button', { name: 'Stop trace' }).click()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible({ timeout: 30_000 })
  await shot('trace')
  const walked = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('climbing-logbook')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const records = await new Promise<{ type: string; data: { points: number[][] } }[]>((resolve, reject) => {
      const all = database.transaction('entities').objectStore('entities').getAll()
      all.onsuccess = () => resolve(all.result)
      all.onerror = () => reject(all.error)
    })
    database.close()
    const lats = records.find(({ type }) => type === 'trace')!.data.points.map(([lat]) => lat!)
    return Math.round((Math.max(...lats) - Math.min(...lats)) * 111_195)
  })
  console.log(`Trace: ${walked} m`)
  // 14 steps of 55 m, most of them with the screen off.
  expect(walked).toBeGreaterThan(550)
  expect(await shell('dumpsys notification --noredact')).not.toContain('Trace is running')

  // The video is made by the encoder of the phone and handed to the share sheet of Android.
  await page.goto(`http://localhost/#/replay/${new Date().getFullYear()}`)
  await page.getByRole('button', { name: 'Share as a video' }).first().click()
  // Drawing a player can end the whole emulator, so the page loads the video without showing it.
  await page.addStyleTag({ content: 'video { display: none !important }' })
  const video = page.locator('dialog video')
  await expect(video).toBeAttached({ timeout: 180_000 })
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.duration)).toBeGreaterThan(3)
  await shot('video')
  await page.getByRole('button', { name: 'Share video' }).click()
  await expect
    .poll(() => shell('dumpsys activity activities | grep -i ResumedActivity'), { timeout: 30_000 })
    .toMatch(/chooser|resolver/i)
  await shot('video-share')
  await shell('input keyevent BACK')
  await page.getByRole('button', { name: 'Close' }).click()

  // Real map servers. Reported but not required, so their outages do not fail our build.
  await page.goto('http://localhost/#/')
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  for (const layer of ['OpenTopoMap', 'swisstopo', 'OpenStreetMap']) {
    await page.getByRole('button', { name: 'Map style' }).click()
    await page.getByRole('button', { name: layer }).click()
    await page.waitForTimeout(6000)
    await shot(`map-${layer}`)
  }
  const kept = await page.evaluate(async () => {
    const hosts = (await (await caches.open('map-tiles')).keys()).map((key) => new URL(key.url).host)
    return Object.fromEntries([...new Set(hosts)].map((host) => [host, hosts.filter((other) => other === host).length]))
  })
  console.log('Map tiles kept for offline use:', kept)
  await page.getByRole('button', { name: 'List', exact: true }).click()
  // The walk ended nearby, so the app also points to this area above the list.
  await page.getByRole('listitem').getByRole('link', { name: /Magic Wood/ }).click()
  await page.getByRole('link', { name: /Moss Roof/ }).click()
  await expect(page.getByRole('heading', { name: 'Moss Roof' })).toBeVisible()

  // Back leaves the climb instead of closing the app.
  await shell('input keyevent BACK')
  await expect(page.getByRole('heading', { name: 'Magic Wood' })).toBeVisible({ timeout: 30_000 })

  // Everything has to be there after the app was killed, without any connection.
  await shell(`am force-stop ${pkg}`)
  await shell('cmd connectivity airplane-mode enable')
  await start()
  page = await (await device.webView({ pkg })).page()
  await page.getByRole('link', { name: 'Logbook' }).click()
  await expect(page.getByText('Hardest sends')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Moss Roof').first()).toBeVisible()
  expect(await shell(`ls /sdcard/Android/data/${pkg}/files/Pictures`)).not.toContain('JPEG')
  await shot('3-restarted-offline')

  // The published APK cannot be inspected, so it only has to start and stay open. The debug APK then
  // looks at the data it left behind.
  await install(publishedApk)
  expect(await shell(`dumpsys package ${pkg}`)).not.toContain('DEBUGGABLE')
  await start()
  await new Promise((resolve) => setTimeout(resolve, 8000))
  expect((await shell(`pidof ${pkg}`)).trim()).not.toBe('')
  await shot('4-updated')
  await install(debugApk)
  await start()
  page = await (await device.webView({ pkg })).page()
  await page.getByRole('link', { name: 'Logbook' }).click()
  await expect(page.getByText('Moss Roof').first()).toBeVisible({ timeout: 30_000 })
  console.log('The APK works.')
} catch (error) {
  await shot('failure').catch(() => {})
  console.log(await shell('logcat -d -t 300').catch(String))
  console.log(await shell("logcat -d | grep -E 'CAM_|MediaRecorder|StagefrightRecorder|chromium|FileChooser' | tail -n 150").catch(String))
  throw error
} finally {
  await device.close()
}
