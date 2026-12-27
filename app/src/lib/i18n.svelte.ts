import { de, type Messages } from './messages/de.ts'
import { en } from './messages/en.ts'
import { fr } from './messages/fr.ts'

const messages = { de, en, fr }
export type Language = keyof typeof messages
export const LANGUAGES: { id: Language; name: string }[] = [
  { id: 'de', name: 'Deutsch' },
  { id: 'en', name: 'English' },
  { id: 'fr', name: 'Français' },
]

type Key = keyof Messages
type PluralKey = { [K in Key]: K extends `${infer Base}_one` ? Base : never }[Key]
type Values = Record<string, string | number>

function initial(): Language {
  const known = [localStorage.getItem('language'), ...navigator.languages.map((tag) => tag.slice(0, 2))]
  return (known.find((id) => id && id in messages) as Language | undefined) ?? 'de'
}

class I18n {
  language = $state<Language>(initial())

  set(language: Language) {
    this.language = language
    localStorage.setItem('language', language)
    document.documentElement.lang = language
  }
}
export const i18n = new I18n()
document.documentElement.lang = i18n.language

export function t(key: Key, values: Values = {}): string {
  return messages[i18n.language][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''))
}

/** Picks the _one or _other text for n. */
export function tn(key: PluralKey, n: number): string {
  const form = new Intl.PluralRules(i18n.language).select(n) === 'one' ? 'one' : 'other'
  return t(`${key}_${form}` as Key, { n })
}

/** "3 routes, 2 boulders", leaving out a kind that is not there. */
export function countClimbs(climbs: { kind: 'route' | 'boulder' }[]): string {
  const boulders = climbs.filter((climb) => climb.kind === 'boulder').length
  const routes = climbs.length - boulders
  const parts = [...(routes || !boulders ? [tn('routeCount', routes)] : []), ...(boulders ? [tn('boulderCount', boulders)] : [])]
  return parts.join(', ')
}

/** 2026-08-01 as 1. Aug. 2026 */
export function formatDay(day: string): string {
  const options = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } as const
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(i18n.language, options)
}

/** 2 h 14 min */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

export function formatDistance(metres: number): string {
  return metres < 1000
    ? `${Math.round(metres / 10) * 10} m`
    : `${(metres / 1000).toLocaleString(i18n.language, { maximumFractionDigits: 1 })} km`
}
