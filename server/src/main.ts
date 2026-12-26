import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { config } from './config.ts'
import { openDb } from './db.ts'

const db = openDb(config.dataDir)
const app = createApp({ db, ...config })
const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, () => {
  console.log(`Climbing Logbook runs at http://localhost:${config.port} (data in ${config.dataDir})`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => {
      db.close()
      process.exit(0)
    })
    if ('closeAllConnections' in server) server.closeAllConnections()
  })
}
