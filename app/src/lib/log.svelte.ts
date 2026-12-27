import type { Log } from '@logbook/shared'
import { earnedBetween, titleOf } from './achievements.svelte.ts'
import { db } from './db.ts'
import { t } from './i18n.svelte.ts'
import { session } from './session.svelte.ts'
import { remove, save, store, undelete } from './store.svelte.ts'
import { toasts } from './ui.svelte.ts'
import type { ClimbItem } from './view.ts'

/** How many different climbs of this grade the person has flashed, this one included. */
function flashCount(climb: ClimbItem): number {
  const flashed = store.view.climbs.filter(
    (other) =>
      other.grade === climb.grade &&
      other.logs.some((log) => log.status === 'flash' && log.createdBy === session.userId),
  )
  return new Set([...flashed.map((other) => other.id), climb.id]).size
}

/** Saves an entry, takes the climb off the todo list and offers to undo both. */
export async function logClimb(climb: ClimbItem, data: Log, onedit?: (id: string) => void) {
  const todos = climb.logs.filter((log) => log.status === 'todo' && log.createdBy === session.userId)
  const count = flashCount(climb)
  const before = store.view
  const id = await save('log', data)
  const saved = await db.entities.get(id)
  const earned = saved ? earnedBetween(before, store.viewWith(saved)) : []
  if (data.status !== 'todo') for (const todo of todos) await remove(todo.id)

  const grade = climb.grade ?? ''
  const text = {
    flash: climb.grade ? `${t('flash')} ${grade} ×${count}` : t('flash'),
    redpoint: `${t('redpoint')} ${grade}`,
    project: `${t('project')} +${data.attempts}`,
    todo: t('todoAdded'),
  }[data.status]
  toasts.show({
    text,
    detail: earned.length
      ? `${t('newAchievement')}: ${titleOf(earned[0]!)}${earned.length > 1 ? ` +${earned.length - 1}` : ''}`
      : undefined,
    mono: data.status !== 'todo',
    actions: [
      ...(onedit ? [{ label: t('details'), run: () => onedit(id) }] : []),
      {
        label: t('undo'),
        run: async () => {
          await remove(id)
          if (data.status !== 'todo') for (const todo of todos) await undelete(todo.id)
        },
      },
    ],
  })
}
