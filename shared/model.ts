import { z } from 'zod'
import { GRADES } from './grades.ts'

// Zod probes for eval otherwise, which our Content-Security-Policy blocks and logs.
z.config({ jitless: true })

const name = z.string().trim().min(1).max(120)
const text = z.string().max(10_000)
const ref = z.uuid()
const rating = z.number().int().min(1).max(5).nullable()
const latitude = z.number().min(-90).max(90)
const longitude = z.number().min(-180).max(180)
const day = z.iso.date()

const bothOrNeither = (value: { lat: number | null; lng: number | null }) =>
  (value.lat === null) === (value.lng === null)

/** Room for the three texts of early versions, which had 10,000 characters each. */
export const DESCRIPTION_MAX = 31_000
const description = z.string().max(DESCRIPTION_MAX)

/**
 * Early versions had up to three texts for an area or sector: description, approach and notes.
 * Puts them into the description. Data that is already in the new form comes back unchanged.
 */
export function oneDescription<T>(data: T): T {
  if (typeof data !== 'object' || data === null || !('approach' in data || 'notes' in data)) return data
  const { approach, notes, ...rest } = data as Record<string, unknown>
  const texts = [rest.description, approach, notes].filter((value) => typeof value === 'string')
  return { ...rest, description: texts.map((value) => value.trim()).filter(Boolean).join('\n\n') } as T
}

export const areaSchema = z.preprocess(
  oneDescription,
  z.strictObject({ name, description, rating, lat: latitude, lng: longitude }),
)

export const sectorSchema = z.preprocess(
  oneDescription,
  z
    .strictObject({
      areaId: ref,
      name,
      description,
      rating,
      lat: latitude.nullable(),
      lng: longitude.nullable(),
    })
    .refine(bothOrNeither, 'lat and lng belong together'),
)

/** Not strict: climbs saved by early versions still carry a number of bolts, which is dropped here. */
export const climbSchema = z
  .object({
    sectorId: ref,
    kind: z.enum(['route', 'boulder']),
    name,
    grade: z.enum(GRADES as [string, ...string[]]).nullable(),
    rating,
    description: text,
    tags: z.array(z.string().trim().min(1).max(40)).max(20),
    length: z.number().int().min(1).max(5000).nullable(),
    lat: latitude.nullable(),
    lng: longitude.nullable(),
  })
  .refine(bothOrNeither, 'lat and lng belong together')
  .refine((climb) => climb.kind === 'route' || climb.length === null, 'only routes have a length')

export const LOG_STATUSES = ['flash', 'redpoint', 'project', 'todo'] as const

export const logSchema = z.strictObject({
  climbId: ref,
  status: z.enum(LOG_STATUSES),
  attempts: z.number().int().min(1).max(9999).nullable(),
  date: day,
  /** Local time as HH:MM, only when the person corrected it. Null means not known. See `timeOf` in the app. */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  notes: text,
})

export const commentSchema = z.strictObject({
  climbId: ref,
  text: text.trim().min(1),
})

/** A fist bump for somebody's log entry. */
export const cheerSchema = z.strictObject({ logId: ref })

export const MEDIA_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const

export const photoSchema = z.strictObject({
  parentType: z.enum(['area', 'sector', 'climb', 'log']),
  parentId: ref,
  mime: z.enum(MEDIA_TYPES),
  caption: z.string().max(200),
})

export const schemas = {
  area: areaSchema,
  sector: sectorSchema,
  climb: climbSchema,
  log: logSchema,
  comment: commentSchema,
  cheer: cheerSchema,
  photo: photoSchema,
}

export type Area = z.infer<typeof areaSchema>
export type Sector = z.infer<typeof sectorSchema>
export type Climb = z.infer<typeof climbSchema>
export type Log = z.infer<typeof logSchema>
export type Comment = z.infer<typeof commentSchema>
export type Cheer = z.infer<typeof cheerSchema>
export type Photo = z.infer<typeof photoSchema>
export type LogStatus = Log['status']

export interface DataByType {
  area: Area
  sector: Sector
  climb: Climb
  log: Log
  comment: Comment
  cheer: Cheer
  photo: Photo
}
export type EntityType = keyof DataByType
export const ENTITY_TYPES = Object.keys(schemas) as EntityType[]
/** Only the person who created one of these may change it. */
export const PERSONAL_TYPES: EntityType[] = ['log', 'comment', 'cheer']

/** Everything the app stores is one of these, on the device and on the server. */
export interface Entity<T extends EntityType = EntityType> {
  id: string
  type: T
  data: DataByType[T]
  /** Who created it. Records of the `PERSONAL_TYPES` can only be changed by this person. */
  createdBy: string
  updatedBy: string
  createdAt: number
  updatedAt: number
  deleted: boolean
}

export const isSend = (status: LogStatus) => status === 'flash' || status === 'redpoint'
