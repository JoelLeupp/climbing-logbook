import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Geolocation } from '@capacitor/geolocation'
import { Share } from '@capacitor/share'
import { BackgroundGeolocation } from '@capgo/background-geolocation'
import type { RecordedPoint } from './db.ts'
import type { Place } from './view.ts'

/** True inside the Android app, false in a browser. */
export const isNative = Capacitor.isNativePlatform()

/** In the browser the app talks to the server it came from. */
export const ownServer = isNative ? '' : location.origin

export async function currentPosition(): Promise<Place> {
  if (isNative) {
    const { location } = await Geolocation.requestPermissions({ permissions: ['location'] })
    if (location !== 'granted') throw new Error('Location permission denied')
  }
  const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15_000 })
  return { lat: coords.latitude, lng: coords.longitude }
}

/** Only answers when the person has allowed it before. Never opens a prompt. */
export async function knownPosition(): Promise<Place | null> {
  try {
    const { location } = await Geolocation.checkPermissions()
    return location === 'granted' ? await currentPosition() : null
  } catch {
    return null
  }
}

/** Asks for what recording a trace needs. Throws when there will be no positions. */
export async function allowRecording() {
  if (!isNative) return void (await currentPosition())
  // The notification is how Android shows that a trace is running. Recording works without it too.
  const { location } = await BackgroundGeolocation.requestPermissions({ permissions: ['location', 'notification'] })
  if (location !== 'granted') throw new Error('Location permission denied')
  await BackgroundGeolocation.clearLocationLog()
}

/**
 * Records positions until the returned function is called. A browser only does it while the page is open.
 * Android goes on with the screen off: a service writes to a file that `takePositions` reads, because
 * the app itself sleeps in the background.
 */
export function recordPositions(
  notification: { title: string; message: string },
  onposition: (point: RecordedPoint) => void,
  onfail: () => void,
): () => Promise<void> {
  if (isNative) {
    void BackgroundGeolocation.start(
      {
        backgroundTitle: notification.title,
        backgroundMessage: notification.message,
        distanceFilter: 10,
        minIntervalMs: 10_000,
        locationLog: true,
      },
      (_, error) => {
        // Already started means that only the page was loaded again, not the app.
        if (error && error.code !== 'ALREADY_STARTED') onfail()
      },
    )
    return () => BackgroundGeolocation.stop()
  }
  const id = navigator.geolocation.watchPosition(
    ({ coords, timestamp }) =>
      onposition({ time: timestamp, lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
    (error) => {
      // No position right now, as in a tunnel, is not the end.
      if (error.code === error.PERMISSION_DENIED) onfail()
    },
    { enableHighAccuracy: true },
  )
  return async () => navigator.geolocation.clearWatch(id)
}

/** Hands over what Android recorded since the last time, and forgets it there once `keep` is done. */
export async function takePositions(keep: (points: RecordedPoint[]) => Promise<unknown>) {
  if (!isNative) return
  for (;;) {
    const { entries } = await BackgroundGeolocation.getLocationLog({ limit: 1000 })
    if (!entries.length) return
    await keep(
      entries.flatMap(({ time, latitude, longitude, accuracy }) =>
        time ? [{ time, lat: latitude, lng: longitude, accuracy: accuracy ?? Infinity }] : [],
      ),
    )
    await BackgroundGeolocation.clearLocationLog({ upToId: entries.at(-1)!.id })
  }
}

export function directionsUrl({ lat, lng }: Place, label: string): string {
  return isNative
    ? `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label)})`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

/** Download in a browser, share sheet on Android. */
export async function saveFile(name: string, blob: Blob) {
  if (!isNative) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    return
  }
  const file = { path: name, directory: Directory.Cache }
  await Filesystem.writeFile({ ...file, data: '' })
  // The bridge only takes text. A multiple of 3 bytes keeps the base64 pieces joinable.
  const step = 3 * 256 * 1024
  for (let start = 0; start < blob.size; start += step) {
    await Filesystem.appendFile({ ...file, data: await toBase64(blob.slice(start, start + step)) })
  }
  const { uri } = await Filesystem.getUri(file)
  await Share.share({ title: name, files: [uri] })
}

/** Whether a file such as x.png can go straight to another app. Always true on Android. */
export const canShare = (name: string, type: string) =>
  isNative || !!navigator.canShare?.({ files: [new File([], name, { type })] })

/** Share sheet where there is one, otherwise a download. */
export async function shareFile(name: string, blob: Blob) {
  if (isNative || !canShare(name, blob.type)) return saveFile(name, blob)
  await navigator.share({ files: [new File([blob], name, { type: blob.type })] }).catch((error: unknown) => {
    // Closing the share sheet is not a failure.
    if (!(error instanceof DOMException && error.name === 'AbortError')) throw error
  })
}

/** Closing the share sheet counts as an error on Android. */
export const isCancelled = (error: unknown) => error instanceof Error && /cancel/i.test(error.message)

async function toBase64(blob: Blob): Promise<string> {
  const reader = new FileReader()
  const done = new Promise((resolve, reject) => {
    reader.onload = resolve
    reader.onerror = reject
  })
  reader.readAsDataURL(blob)
  await done
  return (reader.result as string).split(',')[1] ?? ''
}

export const openDialogs: (() => void)[] = []

/** The Android back button closes the top dialog, then goes back, then leaves the app. */
export function handleBackButton() {
  if (!isNative) return
  void App.addListener('backButton', ({ canGoBack }) => {
    const close = openDialogs.at(-1)
    if (close) close()
    else if (canGoBack) history.back()
    else void App.exitApp()
  })
}
