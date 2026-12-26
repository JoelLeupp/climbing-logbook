import { randomBytes } from 'node:crypto'
import { createAccounts } from './accounts.ts'
import { config } from './config.ts'
import { openDb } from './db.ts'

const email = process.argv[2]
if (!email) {
  console.error('Usage: npm run reset-password -- someone@example.com')
  process.exit(1)
}

const password = randomBytes(9).toString('base64url')
const found = await createAccounts(openDb(config.dataDir), { inviteOnly: false }).resetPassword(email, password)
if (!found) {
  console.error(`No account with the email ${email}.`)
  process.exit(1)
}
console.log(`New password for ${email}: ${password}`)
