import { achievementsOf, highlights, type Achievement } from './achievements.ts'
import { t } from './i18n.svelte.ts'
import { session } from './session.svelte.ts'
import type { View } from './view.ts'

const memberIds = () => session.group?.members.map((member) => member.id) ?? [session.userId]

export const achievementsIn = (view: View, userId = session.userId) => achievementsOf(view, userId, memberIds())

/** What the person has reached in the second version of the logbook and not yet in the first. */
export function earnedBetween(before: View, after: View): Achievement[] {
  const old = new Set(achievementsIn(before).flatMap((item) => (item.earned ? [item.id] : [])))
  return highlights(achievementsIn(after).filter((item) => !old.has(item.id)))
}

export function titleOf(item: Achievement): string {
  if (item.type === 'badge') return t(`badge_${item.badge}`)
  const name = `${t(item.kind)} ${item.grade}`
  return { sent: name, flash: `${name} ${t('flash')}`, solid: `${item.need}× ${name}` }[item.style]
}

export function textOf(item: Achievement): string {
  if (item.type === 'badge') return t(`badgeText_${item.badge}`)
  return t(`stepText_${item.style}`, { grade: item.grade, n: item.need })
}
