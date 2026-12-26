import { session } from './session.svelte.ts'
import { remove, save } from './store.svelte.ts'
import type { LogItem } from './view.ts'

/** Gives a fist bump, or takes it back. */
export async function toggleCheer(log: LogItem) {
  const mine = log.cheers.filter((cheer) => cheer.createdBy === session.userId)
  if (!mine.length) await save('cheer', { logId: log.id })
  // Two devices may both have given one while offline.
  for (const cheer of mine) await remove(cheer.id)
}
