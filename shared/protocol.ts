import { z } from 'zod'
import { ENTITY_TYPES, type Entity, type EntityType } from './model.ts'

/** `data` is checked per change, so one bad record cannot block the rest of a sync. */
export const changeSchema = z.object({
  id: z.uuid(),
  type: z.enum(ENTITY_TYPES as [EntityType, ...EntityType[]]),
  data: z.unknown(),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  deleted: z.boolean(),
})

export const PUSH_LIMIT = 200
export const PULL_LIMIT = 500
export const MEDIA_MAX_BYTES = 200 * 1024 * 1024

export const syncRequestSchema = z.object({
  cursor: z.number().int().min(0),
  changes: z.array(changeSchema).max(PUSH_LIMIT),
})
export type SyncRequest = z.infer<typeof syncRequestSchema>

export type RejectReason = 'invalid' | 'forbidden'

export interface SyncResponse {
  cursor: number
  more: boolean
  entities: Entity[]
  rejected: { id: string; reason: RejectReason }[]
  group: Group
}

export interface Member {
  id: string
  name: string
}
export interface Group {
  id: string
  name: string
  inviteCode: string
  members: Member[]
}
export interface Session {
  token: string
  user: Member & { email: string }
  group: Group
}

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.email().max(200).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(200),
  groupName: z.string().trim().max(60).optional(),
  inviteCode: z.string().trim().max(40).optional(),
})
export const loginSchema = z.object({
  email: z.string().trim().max(200).transform((email) => email.toLowerCase()),
  password: z.string().max(200),
})

/** Stable codes. The app translates them, the server never sends prose. */
export type ErrorCode =
  | 'invalid_request'
  | 'invalid_login'
  | 'invalid_invite'
  | 'invite_required'
  | 'email_taken'
  | 'unauthorized'
  | 'not_found'
  | 'too_large'
  | 'too_many_attempts'
  | 'server_error'
