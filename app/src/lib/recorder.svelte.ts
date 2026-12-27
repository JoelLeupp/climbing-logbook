import { liveQuery } from 'dexie'
import { db, type RecordedPoint } from './db.ts'
import { t } from './i18n.svelte.ts'
import { allowRecording, recordPositions, takePositions } from './platform.ts'
import { go } from './router.svelte.ts'
import { save } from './store.svelte.ts'
import { buildTrace } from './trace.ts'
import { toasts } from './ui.svelte.ts'
import { distance } from './view.ts'

/** After a longer break the person has moved on, and a straight line would be made up. */
const MAX_BREAK = 3 * 60 * 60 * 1000
const COLLECT_EVERY = 15_000

/**
 * The trace that is being recorded. The database knows whether one is running and holds its positions,
 * so it goes on after a restart and ends in every open tab at once.
 */
class Recorder {
  since = $state<number | null>(null)
  points = $state.raw<RecordedPoint[]>([])
  private stop?: () => Promise<void>
  private finishing?: Promise<string | null>

  async load() {
    const since = await db.getMeta('tracingSince')
    if (since) {
      await this.collect()
      const last = Math.max(since, (await db.points.orderBy('time').last())?.time ?? 0)
      if (Date.now() - last > MAX_BREAK) {
        const id = await this.finish(last)
        if (id) {
          toasts.show({ text: t('traceInterrupted'), actions: [{ label: t('details'), run: () => go(`/trace/${id}`) }] })
        }
      }
    }
    liveQuery(async () => (await db.getMeta('tracingSince')) ?? null).subscribe((since) => this.follow(since))
    liveQuery(() => db.points.orderBy('time').toArray()).subscribe((points) => (this.points = points))
    const collect = () => {
      if (this.since && document.visibilityState === 'visible') void this.collect()
    }
    document.addEventListener('visibilitychange', collect)
    setInterval(collect, COLLECT_EVERY)
  }

  async start() {
    if (this.since) return
    await allowRecording()
    await db.points.clear()
    await db.setMeta('tracingSince', Date.now())
  }

  /** Ends the running trace and saves it. Returns its id, or null when nothing was recorded. */
  finish(endedAt = Date.now()): Promise<string | null> {
    this.finishing ??= this.save(endedAt).finally(() => (this.finishing = undefined))
    return this.finishing
  }

  private async save(endedAt: number) {
    const since = await db.getMeta('tracingSince')
    if (!since) return null
    await this.stop?.()
    this.stop = undefined
    await this.collect()
    const trace = buildTrace(await db.points.orderBy('time').toArray(), since, endedAt)
    const id = trace && (await save('trace', trace))
    await db.transaction('rw', db.points, db.meta, async () => {
      await db.points.clear()
      await db.setMeta('tracingSince', null)
    })
    return id
  }

  private follow(since: number | null) {
    this.since = since
    if (!since) {
      void this.stop?.()
      this.stop = undefined
    } else if (!this.finishing) {
      this.stop ??= recordPositions(
        { title: t('traceRunning'), message: t('traceNotification') },
        (point) => void this.keep(point),
        () => void this.fail(),
      )
    }
  }

  private async keep(position: RecordedPoint) {
    // The first one may be the position a browser found just before the start.
    const point = { ...position, time: Math.max(position.time, this.since ?? 0) }
    const last = this.points.at(-1)
    // A browser reports every second, also when nothing changes.
    if (last && point.time - last.time < 10_000 && distance(last, point) < 10) return
    await db.points.put(point)
  }

  private collect() {
    return takePositions((points) => db.points.bulkPut(points)).catch((error: unknown) => console.error(error))
  }

  /** No permission any more, or the phone's location is switched off. */
  private async fail() {
    await this.finish()
    toasts.show({ text: t('noPosition'), error: true })
  }
}

export const recorder = new Recorder()

/** The time of day for screens that count it up. */
class Now {
  time = $state(Date.now())
  constructor() {
    setInterval(() => (this.time = Date.now()), 10_000)
  }
}
export const now = new Now()

/** Starts right away and shows it, or says why it does not work. */
export async function startTrace() {
  try {
    await recorder.start()
    now.time = Date.now()
    go('/trace')
  } catch {
    toasts.show({ text: t('noPosition'), error: true })
  }
}
