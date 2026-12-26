import type { Group, Session } from '@logbook/shared'
import { liveQuery } from 'dexie'
import { db } from './db.ts'
import { uuid } from './uuid.ts'

/** Who is using this device. Mirrors the meta table, so every open tab agrees. */
class CurrentSession {
  account = $state.raw<(Session & { server: string; expired?: boolean }) | null>(null)
  localUserId = $state('')
  localOnly = $state(false)

  userId = $derived(this.account?.user.id ?? this.localUserId)
  group = $derived<Group | null>(this.account?.group ?? null)
  started = $derived(this.account !== null || this.localOnly)

  async load() {
    if (!(await db.getMeta('localUserId'))) await db.setMeta('localUserId', uuid())
    await this.refresh()
    liveQuery(() => db.meta.toArray()).subscribe(() => void this.refresh())
  }

  private async refresh() {
    const [account, localUserId, localOnly] = await Promise.all([
      db.getMeta('session'),
      db.getMeta('localUserId'),
      db.getMeta('localOnly'),
    ])
    this.account = account ?? null
    this.localUserId = localUserId ?? ''
    this.localOnly = localOnly ?? false
  }

  nameOf(userId: string): string | undefined {
    return this.group?.members.find((member) => member.id === userId)?.name
  }
}

export const session = new CurrentSession()
