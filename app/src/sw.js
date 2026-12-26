/* Keeps the app itself available offline. Data lives in IndexedDB, map tiles in their own cache. */
const CACHE = 'app-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => names.filter((name) => name.startsWith('app-') && name !== CACHE))
      .then((old) => Promise.all(old.map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (event.request.mode === 'navigate') {
    // Network first, so a new version shows up on the next visit.
    event.respondWith(fetch(event.request).catch(() => caches.match('./', { cacheName: CACHE })))
    return
  }
  event.respondWith(caches.match(event.request).then((hit) => hit ?? fetch(event.request)))
})
