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

export const areaSchema = z.strictObject({
  name,
  description: text,
  approach: text,
  notes: text,
  rating,
  lat: latitude,
  lng: longitude,
})

export const sectorSchema = z
  .strictObject({
    areaId: ref,
    name,
    description: text,
    notes: text,
    rating,
    lat: latitude.nullable(),
    lng: longitude.nullable(),
  })
  .refine(bothOrNeither, 'lat and lng belong together')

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

export const TRACE_MAX_POINTS = 2000

/** Where a person was from the start to the end of a recording. Only its owner ever sees it. */
export const traceSchema = z
  .strictObject({
    startedAt: z.number().int().positive(),
    endedAt: z.number().int().positive(),
    /** Latitude, longitude and seconds since the start, in the order of time. */
    points: z.array(z.tuple([latitude, longitude, z.number().int().min(0)])).max(TRACE_MAX_POINTS),
  })
  .refine((trace) => trace.endedAt >= trace.startedAt, 'a trace ends after it starts')

export const schemas = {
  area: areaSchema,
  sector: sectorSchema,
  climb: climbSchema,
  log: logSchema,
  comment: commentSchema,
  cheer: cheerSchema,
  photo: photoSchema,
  trace: traceSchema,
}

export type Area = z.infer<typeof areaSchema>
export type Sector = z.infer<typeof sectorSchema>
export type Climb = z.infer<typeof climbSchema>
export type Log = z.infer<typeof logSchema>
export type Comment = z.infer<typeof commentSchema>
export type Cheer = z.infer<typeof cheerSchema>
export type Photo = z.infer<typeof photoSchema>
export type Trace = z.infer<typeof traceSchema>
export type LogStatus = Log['status']

export interface DataByType {
  area: Area
  sector: Sector
  climb: Climb
  log: Log
  comment: Comment
  cheer: Cheer
  photo: Photo
  trace: Trace
}
export type EntityType = keyof DataByType
export const ENTITY_TYPES = Object.keys(schemas) as EntityType[]
/** Only the person who created one of these may change it. */
export const PERSONAL_TYPES: EntityType[] = ['log', 'comment', 'cheer', 'trace']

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
