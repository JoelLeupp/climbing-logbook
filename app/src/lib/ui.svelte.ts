import { localDay } from './day.ts'

interface Toast {
  id: number
  text: string
  /** A second line for something to celebrate. */
  detail?: string
  /** Numbers and grades, like a logbook line. */
  mono?: boolean
  error?: boolean
  actions?: { label: string; run: () => void }[]
}

class Toasts {
  current = $state.raw<Toast | null>(null)
  private timer?: ReturnType<typeof setTimeout>

  show(toast: Omit<Toast, 'id'>) {
    this.current = { ...toast, id: Date.now() }
    clearTimeout(this.timer)
    this.timer = setTimeout(() => (this.current = null), toast.actions ? 7000 : 4000)
  }
  dismiss() {
    this.current = null
  }
}
export const toasts = new Toasts()

const query = matchMedia('(min-width: 860px)')
class Viewport {
  wide = $state(query.matches)
  constructor() {
    query.addEventListener('change', () => (this.wide = query.matches))
  }
}
export const viewport = new Viewport()

/** A choice that survives a restart, such as list or map. */
export function remembered<T extends string>(key: string, fallback: T) {
  let value = $state((localStorage.getItem(key) as T | null) ?? fallback)
  return {
    get value() {
      return value
    },
    set value(next: T) {
      value = next
      localStorage.setItem(key, next)
    },
  }
}

/** Today in local time as YYYY-MM-DD. */
export function today(): string {
  return localDay(Date.now())
}
