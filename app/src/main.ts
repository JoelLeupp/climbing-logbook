import '@fontsource-variable/spline-sans'
import '@fontsource-variable/spline-sans-mono'
import 'leaflet/dist/leaflet.css'
import './app.css'
import { mount } from 'svelte'
import App from './App.svelte'
import { handleBackButton, isNative } from './lib/platform.ts'
import { recorder } from './lib/recorder.svelte.ts'
import { session } from './lib/session.svelte.ts'
import { store } from './lib/store.svelte.ts'
import { startSync } from './lib/sync.svelte.ts'
import { trimTiles } from './lib/tiles.ts'

await session.load()
store.start()
startSync()
void recorder.load()
handleBackButton()
void trimTiles()
// Asks the browser not to clear the logbook when the disk fills up.
void navigator.storage?.persist?.()

mount(App, { target: document.getElementById('app')! })

if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js')
}
