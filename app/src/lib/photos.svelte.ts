import { KeepAwake } from '@capacitor-community/keep-awake'
import { MEDIA_MAX_BYTES, MEDIA_TYPES, type Photo } from '@logbook/shared'
import { db, posterId } from './db.ts'
import { toJpeg } from './image.ts'
import { uuid } from './uuid.ts'
import { save } from './store.svelte.ts'
import { posterOf, shrinkVideo } from './video.ts'

const MAX_EDGE = 2400

type Reason = 'unsupported' | 'photo_too_large' | 'video_too_large'

export class PhotoError extends Error {
  readonly reason: Reason
  constructor(reason: Reason) {
    super(reason)
    this.reason = reason
  }
}

/** A video that is being made smaller. */
interface Job {
  id: string
  parentId: string
  /** From 0 to 1. */
  progress: number
  cancel: () => void
}

/** Outlives the page it was started on, so coming back shows how far it is. */
class Jobs {
  list = $state<Job[]>([])
}
export const jobs = new Jobs()

export const isVideo = (mime: string) => mime.startsWith('video/')

/** Phone photos are far larger than any screen. Shrinking them keeps sync usable on mobile data. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new PhotoError('unsupported')
  })
  try {
    return await toJpeg(bitmap, bitmap.width, bitmap.height, MAX_EDGE, 0.85)
  } catch {
    throw new PhotoError('unsupported')
  } finally {
    bitmap.close()
  }
}

/** Adds a photo or video. A cancelled video adds nothing. */
export async function addPhoto(file: File, parentType: Photo['parentType'], parentId: string) {
  if (isVideo(file.type)) return addVideo(file, parentType, parentId)
  await store(await shrink(file), null, parentType, parentId)
}

async function addVideo(file: File, parentType: Photo['parentType'], parentId: string) {
  const id = uuid()
  const abort = new AbortController()
  jobs.list.push({ id, parentId, progress: 0, cancel: () => abort.abort() })
  const done = () => (jobs.list = jobs.list.filter((job) => job.id !== id))
  // Android stops an app soon after the screen goes dark. Not every browser can prevent that.
  await KeepAwake.keepAwake().catch(() => {})
  try {
    const progress = (value: number) => {
      const job = jobs.list.find((job) => job.id === id)
      if (job) job.progress = value
    }
    const video = await shrinkVideo(file, progress, abort.signal)
    const poster = await posterOf(video)
    // From here on it can no longer be cancelled.
    done()
    if (!abort.signal.aborted) await store(video, poster, parentType, parentId)
  } finally {
    done()
    if (!jobs.list.length) await KeepAwake.allowSleep().catch(() => {})
  }
}

async function store(blob: Blob, poster: Blob | null, parentType: Photo['parentType'], parentId: string) {
  const mime = MEDIA_TYPES.find((type) => type === blob.type)
  if (!mime) throw new PhotoError('unsupported')
  if (blob.size > MEDIA_MAX_BYTES) throw new PhotoError(isVideo(mime) ? 'video_too_large' : 'photo_too_large')
  const id = uuid()
  // The file first: a record without its file would show as a broken photo.
  await db.files.bulkPut([
    { id, blob, uploaded: 0 },
    ...(poster ? [{ id: posterId(id), blob: poster, uploaded: 0 as const }] : []),
  ])
  await save('photo', { parentType, parentId, mime, caption: '' }, id)
}
