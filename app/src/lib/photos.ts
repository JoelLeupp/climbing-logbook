import { MEDIA_MAX_BYTES, MEDIA_TYPES, type Photo } from '@logbook/shared'
import { db } from './db.ts'
import { uuid } from './uuid.ts'
import { save } from './store.svelte.ts'

const MAX_EDGE = 2400

export class PhotoError extends Error {
  readonly reason: 'unsupported' | 'too_large'
  constructor(reason: 'unsupported' | 'too_large') {
    super(reason)
    this.reason = reason
  }
}

/** Phone photos are far larger than any screen. Shrinking them keeps sync usable on mobile data. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new PhotoError('unsupported')
  })
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PhotoError('unsupported'))), 'image/jpeg', 0.85),
  )
}

export async function addPhoto(file: File, parentType: Photo['parentType'], parentId: string) {
  const blob = file.type.startsWith('image/') ? await shrink(file) : file
  const mime = MEDIA_TYPES.find((type) => type === blob.type)
  if (!mime) throw new PhotoError('unsupported')
  if (blob.size > MEDIA_MAX_BYTES) throw new PhotoError('too_large')
  const id = uuid()
  // The file first: a record without its file would show as a broken photo.
  await db.files.put({ id, blob, uploaded: 0 })
  await save('photo', { parentType, parentId, mime, caption: '' }, id)
}
