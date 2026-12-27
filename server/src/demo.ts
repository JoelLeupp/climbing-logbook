/** Starts the server with a made-up logbook in data/demo. Handy for trying the app or a change. */
import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { schemas, type DataByType, type EntityType, type LogStatus, type Session } from '@logbook/shared'
import { createApp } from './app.ts'
import { config } from './config.ts'
import { openDb } from './db.ts'

const dataDir = `${config.dataDir}/demo`
rmSync(dataDir, { recursive: true, force: true })
const app = createApp({ db: openDb(dataDir), dataDir, appDir: config.appDir })

async function post(path: string, body: unknown, token = '') {
  const response = await app.request(`/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`${path} ${response.status}`)
  return response.json()
}

const password = 'climbing'
const demo = (await post('/register', {
  name: 'Demo',
  email: 'demo@example.com',
  password,
  groupName: 'Seilschaft',
})) as Session
const marie = (await post('/register', {
  name: 'Marie',
  email: 'marie@example.com',
  password,
  inviteCode: demo.group.inviteCode,
})) as Session

async function add<T extends EntityType>(who: Session, type: T, data: DataByType[T]): Promise<string> {
  const id = randomUUID()
  const now = Date.now()
  const change = { id, type, data: schemas[type].parse(data), createdAt: now, updatedAt: now, deleted: false }
  await post('/sync', { cursor: 0, changes: [change] }, who.token)
  return id
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)

const area = (name: string, lat: number, lng: number, description: string, approach: string, rating: number) =>
  add(demo, 'area', { name, lat, lng, description, approach, notes: '', rating })
const sector = (areaId: string, name: string, lat: number, lng: number) =>
  add(demo, 'sector', { areaId, name, description: '', notes: '', rating: null, lat, lng })
const climb = (
  sectorId: string,
  kind: 'route' | 'boulder',
  name: string,
  grade: string,
  tags: string[],
  length: number | null = null,
  description = '',
) => add(demo, 'climb', { sectorId, kind, name, grade, tags, length, description, rating: null, lat: null, lng: null })
const log = (who: Session, climbId: string, status: LogStatus, days: number, attempts: number | null = 1, notes = '', time?: string) =>
  add(who, 'log', { climbId, status, attempts, date: daysAgo(days), notes, time })

const wood = await area('Magic Wood', 46.5272, 9.4418, 'Granitblöcke im Wald, auch im Sommer kühl.', 'Vom Parkplatz über die Brücke, dann 5 Minuten zu Fuss.', 5)
const bridge = await sector(wood, 'An der Brücke', 46.5281, 9.4409)
const river = await sector(wood, 'Unten am Fluss', 46.5262, 9.4431)
const ceuse = await area('Céüse', 44.5033, 5.9397, 'Langer Kalkriegel hoch über dem Tal.', 'Eine gute Stunde steil bergauf.', 5)
const brolla = await area('Ponte Brolla', 46.1862, 8.7513, 'Gneisplatten über der Maggia.', 'Zehn Minuten vom Bahnhof.', 4)
const slab = await sector(brolla, 'Settore Est', 46.1866, 8.7521)
const berger = await sector(ceuse, 'Berger', 44.5049, 5.9372)
const north = await sector(ceuse, 'Face Nord', 44.5071, 5.9425)

const moss = await climb(bridge, 'boulder', 'Moosdach', '7a', ['Überhang', 'Leisten'])
const door = await climb(bridge, 'boulder', 'Hintertür', '6b+', ['technisch'])
const morning = await climb(bridge, 'boulder', 'Morgenkante', '5c', ['Platte'])
const flood = await climb(river, 'boulder', 'Hochwasser', '7b+', ['kräftig', 'Sloper'])
const otter = await climb(river, 'boulder', 'Otter', '6a+', ['Sloper'])
const quarzo = await climb(slab, 'route', 'Quarzo', '5b', ['Platte'], 35)
const stradivari = await climb(slab, 'route', 'Stradivari', '6a', ['Platte', 'technisch'], 40)
const fissure = await climb(berger, 'route', 'Fissure du Matin', '6a+', ['Überhang', 'Leisten'], 22, 'Ausdauernd an Löchern, dann ein guter Rastpunkt vor der Leistenreihe. Am Nachmittag im Schatten.')
const pilier = await climb(berger, 'route', 'Le Pilier des Débutants', '4c', ['Platte'], 18)
const ligne = await climb(berger, 'route', 'La Ligne Blanche', '7c', ['Ausdauer', 'Löcher'], 30)
const toit = await climb(north, 'route', 'Le Toit du Monde', '7a+', ['Überhang', 'kräftig'], 25)
const poussiere = await climb(north, 'route', 'Demande à la Poussière', '6c', ['technisch'], 28)

await log(demo, quarzo, 'flash', 200)
await log(demo, stradivari, 'redpoint', 200, 2)
await log(demo, morning, 'flash', 120)
await log(demo, otter, 'flash', 120)
await log(demo, door, 'redpoint', 120, 4, 'Der Zug zur Kante ist der ganze Boulder.')
await log(demo, moss, 'project', 119, 6)
const mossSend = await log(demo, moss, 'redpoint', 92, 3, 'Endlich, bei perfektem Grip.', '11:40')
await log(demo, flood, 'project', 92, 8, '', '14:25')
await log(demo, pilier, 'flash', 40)
const fissureFlash = await log(demo, fissure, 'flash', 40, 1, 'Kühl und trocken.')
await log(demo, poussiere, 'redpoint', 39, 2)
await log(demo, toit, 'project', 39, 3)
await log(demo, ligne, 'todo', 38, null)
await log(marie, fissure, 'redpoint', 40, 3)
await log(marie, toit, 'redpoint', 38, 5)
await log(marie, moss, 'flash', 92)
// From the car park over the bridge to both sectors and back, on the day of the send.
const start = new Date(`${daysAgo(92)}T09:50`).getTime()
await add(demo, 'trace', {
  startedAt: start,
  endedAt: start + 6 * 3_600_000,
  points: [
    [46.5302, 9.4372, 0],
    [46.5297, 9.4385, 180],
    [46.5291, 9.4392, 330],
    [46.5286, 9.4401, 520],
    [46.5281, 9.4409, 700],
    [46.5281, 9.4411, 9000],
    [46.5277, 9.4419, 9200],
    [46.527, 9.4423, 9420],
    [46.5262, 9.4431, 9700],
    [46.5262, 9.4433, 19_800],
    [46.5271, 9.4421, 20_200],
    [46.5281, 9.4408, 20_700],
    [46.5292, 9.4391, 21_200],
    [46.5302, 9.4372, 21_600],
  ],
})
await add(marie, 'cheer', { logId: mossSend })
await add(marie, 'cheer', { logId: fissureFlash })
await add(marie, 'comment', { climbId: moss, text: 'Linke Ferse früh setzen, dann geht der weite Zug fast von allein.' })

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, () => {
  console.log(`Demo runs at http://localhost:${config.port}, log in as demo@example.com with "${password}"`)
})
