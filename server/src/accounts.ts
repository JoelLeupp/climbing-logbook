import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Group, Member, Session, loginSchema, registerSchema } from '@logbook/shared'
import type { z } from 'zod'
import { transaction, type Db } from './db.ts'
import { ApiError } from './errors.ts'

const SESSION_MS = 365 * 24 * 60 * 60 * 1000
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 10
/** No 0/O, 1/I/L: codes get read out loud and typed by hand. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

const scryptAsync = promisify<string, Buffer, number, Buffer>(scrypt)
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export interface User {
  id: string
  groupId: string
  email: string
  name: string
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, 64)
  return `${salt.toString('hex')}:${key.toString('hex')}`
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt = '', key = ''] = stored.split(':')
  const expected = Buffer.from(key, 'hex')
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), 64)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function newInviteCode(): string {
  return Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
}

export function createAccounts(db: Db, options: { inviteOnly: boolean }) {
  const attempts = new Map<string, { count: number; resetAt: number }>()
  /** Compared against when the email is unknown, so both cases take equally long. */
  const decoy = hashPassword(randomUUID())

  function countAttempt(email: string) {
    const now = Date.now()
    for (const [key, entry] of attempts) if (entry.resetAt < now) attempts.delete(key)
    const entry = attempts.get(email) ?? { count: 0, resetAt: now + ATTEMPT_WINDOW_MS }
    if (entry.count >= MAX_ATTEMPTS) throw new ApiError(429, 'too_many_attempts')
    entry.count++
    attempts.set(email, entry)
  }

  function getGroup(groupId: string): Group {
    const group = db
      .prepare('SELECT id, name, invite_code AS inviteCode FROM groups WHERE id = ?')
      .get(groupId) as Omit<Group, 'members'>
    const members = db
      .prepare('SELECT id, name FROM users WHERE group_id = ? ORDER BY created_at')
      .all(groupId) as unknown as Member[]
    return { ...group, members: members.map((member) => ({ ...member })) }
  }

  function openSession(user: User): Session {
    const token = randomBytes(32).toString('base64url')
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now())
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hashToken(token), user.id, Date.now() + SESSION_MS)
    return {
      token,
      user: { id: user.id, name: user.name, email: user.email },
      group: getGroup(user.groupId),
    }
  }

  return {
    getGroup,

    async register(input: z.infer<typeof registerSchema>): Promise<Session> {
      const password = await hashPassword(input.password)
      const user = transaction(db, (): User => {
        if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(input.email)) {
          throw new ApiError(409, 'email_taken')
        }
        let groupId: string
        if (input.inviteCode) {
          const group = db
            .prepare('SELECT id FROM groups WHERE invite_code = ?')
            .get(input.inviteCode.toUpperCase()) as { id: string } | undefined
          if (!group) throw new ApiError(400, 'invalid_invite')
          groupId = group.id
        } else {
          if (options.inviteOnly && db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
            throw new ApiError(403, 'invite_required')
          }
          groupId = randomUUID()
          db.prepare('INSERT INTO groups VALUES (?, ?, ?, ?)').run(
            groupId,
            input.groupName || input.name,
            newInviteCode(),
            Date.now(),
          )
        }
        const created = { id: randomUUID(), groupId, email: input.email, name: input.name }
        db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)').run(
          created.id,
          groupId,
          created.email,
          created.name,
          password,
          Date.now(),
        )
        return created
      })
      return openSession(user)
    },

    async login(input: z.infer<typeof loginSchema>): Promise<Session> {
      countAttempt(input.email)
      const row = db
        .prepare('SELECT id, group_id AS groupId, email, name, password FROM users WHERE email = ?')
        .get(input.email) as (User & { password: string }) | undefined
      const matches = await verifyPassword(input.password, row?.password ?? (await decoy))
      if (!row || !matches) throw new ApiError(401, 'invalid_login')
      attempts.delete(input.email)
      return openSession(row)
    },

    authenticate(token: string): User {
      const user = db
        .prepare(
          `SELECT users.id, users.group_id AS groupId, users.email, users.name
           FROM sessions JOIN users ON users.id = sessions.user_id
           WHERE token_hash = ? AND expires_at > ?`,
        )
        .get(hashToken(token), Date.now()) as User | undefined
      if (!user) throw new ApiError(401, 'unauthorized')
      return user
    },

    logout(token: string) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
    },

    /** The old code stops working immediately. */
    renewInviteCode(groupId: string): Group {
      db.prepare('UPDATE groups SET invite_code = ? WHERE id = ?').run(newInviteCode(), groupId)
      return getGroup(groupId)
    },

    /** Also ends every session of that user. */
    async resetPassword(email: string, password: string): Promise<boolean> {
      const hash = await hashPassword(password)
      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase()) as
        | { id: string }
        | undefined
      if (!user) return false
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, user.id)
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id)
      return true
    },
  }
}

export type Accounts = ReturnType<typeof createAccounts>
