/** Installs the APK on a connected device or emulator and logs a climb in it. */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { _android as android, expect } from '@playwright/test'

const pkg = 'io.github.joelleupp.climbinglogbook'
const apk = process.argv[2]
if (!apk) throw new Error('Usage: node e2e/android.ts <file.apk>')

const adb = (...args: string[]) => execFileSync('adb', args, { encoding: 'utf8' })
const out = 'test-results/android'
mkdirSync(out, { recursive: true })

const start = () => adb('shell', 'am', 'start', '-W', '-n', `${pkg}/.MainActivity`)

const [device] = await android.devices()
if (!device) throw new Error('No Android device connected')
device.setDefaultTimeout(60_000)
const shot = (name: string) => device.screenshot({ path: `${out}/${name}.png` })

try {
  await device.installApk(readFileSync(apk))
  // A real position, so the GPS button can be tried.
  adb('shell', 'pm', 'grant', pkg, 'android.permission.ACCESS_FINE_LOCATION')
  adb('shell', 'pm', 'grant', pkg, 'android.permission.ACCESS_COARSE_LOCATION')
  adb('shell', 'cmd', 'locale', 'set-app-locales', pkg, '--locales', 'en-GB')
  start()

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
  await page.getByRole('button', { name: 'Flash', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Flash 7a')
  await shot('2-flash')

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
  await page.getByRole('link', { name: /Magic Wood/ }).click()
  await page.getByRole('link', { name: /Moss Roof/ }).click()
  await expect(page.getByRole('heading', { name: 'Moss Roof' })).toBeVisible()

  // Back leaves the climb instead of closing the app.
  adb('shell', 'input', 'keyevent', 'BACK')
  await expect(page.getByRole('heading', { name: 'Magic Wood' })).toBeVisible({ timeout: 30_000 })

  // Everything has to be there after the app was killed, without any connection.
  adb('shell', 'am', 'force-stop', pkg)
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable')
  start()
  page = await (await device.webView({ pkg })).page()
  await page.getByRole('link', { name: 'Logbook' }).click()
  await expect(page.getByText('Hardest sends')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Moss Roof').first()).toBeVisible()
  await shot('3-restarted-offline')
  console.log('The APK works.')
} catch (error) {
  await shot('failure').catch(() => {})
  console.log(adb('logcat', '-d', '-t', '300'))
  throw error
} finally {
  await device.close()
}
