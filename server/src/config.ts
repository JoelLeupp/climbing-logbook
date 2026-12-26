import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../..', import.meta.url))

export const config = {
  port: Number(process.env.PORT ?? 8787),
  /** Only this computer by default. Use 0.0.0.0 to let phones and friends connect. */
  host: process.env.HOST ?? '127.0.0.1',
  dataDir: resolve(process.env.DATA_DIR ?? `${root}/data`),
  appDir: resolve(`${root}/app/dist`),
  /** With "invite", only the first person can register without an invite code. */
  inviteOnly: process.env.REGISTRATION === 'invite',
}
