import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { randomUUID } from 'node:crypto'
import { serveStatic } from '@hono/node-server/serve-static'
import {
  MEDIA_MAX_BYTES,
  loginSchema,
  registerSchema,
  syncRequestSchema,
  type SyncResponse,
} from '@logbook/shared'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import type { z } from 'zod'
import { createAccounts, type User } from './accounts.ts'
import type { Db } from './db.ts'
import { ApiError } from './errors.ts'
import { createSync } from './sync.ts'

export interface Config {
  db: Db
  dataDir: string
  /** The built web app. Leave out to serve the API only. */
  appDir?: string
  inviteOnly?: boolean
}

type Env = { Variables: { user: User; token: string } }

/** Enough for a full batch of the largest traces. */
const JSON_LIMIT = 16 * 1024 * 1024

export function createApp({ db, dataDir, appDir, inviteOnly = false }: Config) {
  const accounts = createAccounts(db, { inviteOnly })
  const mediaPath = (id: string) => join(dataDir, 'media', id)
  const { sync, findPhoto } = createSync(db, (id) => void rm(mediaPath(id), { force: true }))

  async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
    const result = schema.safeParse(await c.req.json().catch(() => undefined))
    if (!result.success) throw new ApiError(400, 'invalid_request')
    return result.data
  }

  const api = new Hono<Env>()

  // The Android app calls from its own origin. Access is by bearer token, never by cookie,
  // so another website gains nothing from being allowed to ask.
  api.use(cors({ origin: '*', allowHeaders: ['Authorization', 'Content-Type'] }))
  const smallBody = bodyLimit({
    maxSize: JSON_LIMIT,
    onError: () => {
      throw new ApiError(413, 'too_large')
    },
  })

  api.get('/health', (c) => c.json({ app: 'climbing-logbook', version: 2 }))
  api.post('/register', smallBody, async (c) => c.json(await accounts.register(await body(c, registerSchema)), 201))
  api.post('/login', smallBody, async (c) => c.json(await accounts.login(await body(c, loginSchema))))

  // Everything below needs a session.
  api.use(async (c, next) => {
    const token = c.req.header('Authorization')?.replace(/^Bearer /, '') ?? ''
    c.set('user', accounts.authenticate(token))
    c.set('token', token)
    await next()
  })

  api.post('/logout', (c) => {
    accounts.logout(c.get('token'))
    return c.body(null, 204)
  })

  api.post('/invite-code', (c) => c.json(accounts.renewInviteCode(c.get('user').groupId)))

  api.post('/sync', smallBody, async (c) => {
    const user = c.get('user')
    const result = sync(user, await body(c, syncRequestSchema))
    return c.json({ ...result, group: accounts.getGroup(user.groupId) } satisfies SyncResponse)
  })

  api.put('/media/:id', async (c) => {
    const user = c.get('user')
    const photo = findPhoto(user, c.req.param('id'))
    if (!photo || photo.createdBy !== user.id) throw new ApiError(404, 'not_found')
    if (!c.req.raw.body) throw new ApiError(400, 'invalid_request')

    const partial = `${mediaPath(photo.id)}.${randomUUID()}.part`
    let size = 0
    try {
      await pipeline(
        Readable.fromWeb(c.req.raw.body as Parameters<typeof Readable.fromWeb>[0]),
        async function* (chunks: AsyncIterable<Uint8Array>) {
          for await (const chunk of chunks) {
            size += chunk.length
            if (size > MEDIA_MAX_BYTES) throw new ApiError(413, 'too_large')
            yield chunk
          }
        },
        createWriteStream(partial),
      )
      await rename(partial, mediaPath(photo.id))
    } catch (error) {
      await rm(partial, { force: true })
      throw error
    }
    return c.body(null, 204)
  })

  api.get('/media/:id', async (c) => {
    const photo = findPhoto(c.get('user'), c.req.param('id'))
    const file = photo && (await stat(mediaPath(photo.id)).catch(() => undefined))
    if (!photo || !file) throw new ApiError(404, 'not_found')
    return c.body(Readable.toWeb(createReadStream(mediaPath(photo.id))) as ReadableStream, 200, {
      'Content-Type': photo.data.mime,
      'Content-Length': String(file.size),
      'Cache-Control': 'private, no-store',
    })
  })

  const app = new Hono()
  app.use(
    secureHeaders({
      crossOriginResourcePolicy: false,
      // Whether the whole domain is https only is for the reverse proxy to decide.
      strictTransportSecurity: false,
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        // Map tiles and place search come from other hosts.
        imgSrc: ["'self'", 'blob:', 'data:', 'https:'],
        connectSrc: ["'self'", 'blob:', 'https:'],
        mediaSrc: ["'self'", 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
      },
      // Map tile servers expect to see which site asks.
      referrerPolicy: 'strict-origin-when-cross-origin',
    }),
  )
  app.route('/api', api)
  app.all('/api/*', () => {
    throw new ApiError(404, 'not_found')
  })
  if (appDir && existsSync(appDir)) {
    app.use(
      serveStatic({
        root: appDir,
        onFound: (path, c) => {
          const immutable = path.includes('/assets/')
          c.header('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache')
        },
      }),
    )
  }

  app.onError((error, c) => {
    if (error instanceof ApiError) return c.json({ error: error.code }, error.status)
    console.error(error)
    return c.json({ error: 'server_error' }, 500)
  })
  return app
}
