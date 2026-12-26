/** Hash routes work the same from a web server, an installed app and the Android package. */
class Router {
  path = $state(read())

  constructor() {
    addEventListener('hashchange', () => {
      this.path = read()
      scrollTo(0, 0)
    })
  }

  /** "/climb/abc" gives ["climb", "abc"] */
  parts = $derived(this.path.split('/').filter(Boolean))
}

const read = () => decodeURI(location.hash.slice(1)) || '/'

export const router = new Router()

export function go(path: string, options: { replace?: boolean } = {}) {
  if (options.replace) location.replace(`#${path}`)
  else location.hash = path
}
