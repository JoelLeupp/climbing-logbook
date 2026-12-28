# Architecture

```
 Browser, desktop app or Android app              Server (one process)
┌───────────────────────────────────┐          ┌──────────────────────────┐
│ Svelte screens                    │          │ Hono                     │
│   read from memory                │  POST    │   accounts, sync, media  │
│ IndexedDB                         │ /api/sync│ SQLite (logbook.db)      │
│   entities, photos, session       │ <──────> │   entities, history      │
│ Cache: map tiles                  │  media   │ media/ (photos, videos)  │
└───────────────────────────────────┘          └──────────────────────────┘
```

## The device comes first

Every change is written to the local database and shown at once. Syncing happens afterwards and is
optional: without an account the app is complete on its own. This is the main decision of the project,
because a crag is exactly where there is no signal.

- [`store.svelte.ts`](../app/src/lib/store.svelte.ts) holds the whole logbook in memory and follows
  IndexedDB. `save` and `remove` are the only ways to change something.
- [`view.ts`](../app/src/lib/view.ts) turns the flat records into the tree the screens use. It is plain
  functions without side effects, and that is where search and statistics are.
- [`sync.svelte.ts`](../app/src/lib/sync.svelte.ts) is the only file that talks to the server.

## Data

Everything is an entity with an id made on the device, a type and its data: `area`, `sector`, `climb`,
`log`, `comment`, `cheer`, `photo` or `trace`. The Zod schemas in [`shared/model.ts`](../shared/model.ts) define the data and
are checked on both sides.

Deleting sets a flag. Records below a deleted one are not touched, they only stop being shown. So undoing
brings back an area with all its climbs and ascents.

Statistics are always calculated from the log entries and never stored. The same goes for achievements
([`achievements.ts`](../app/src/lib/achievements.ts)), the feed ([`feed.ts`](../app/src/lib/feed.ts)) and the
year in review ([`year.ts`](../app/src/lib/year.ts)). So correcting an entry corrects them too, and "every climb
in the sector" is open again when somebody adds a climb there.

A server refuses a whole sync that contains a record type it does not know. After adding a type, update the
server before the apps.

## Traces and the animated year

- [`recorder.svelte.ts`](../app/src/lib/recorder.svelte.ts) records. Its state and positions are in IndexedDB,
  so a trace goes on after a restart. When it ends, [`trace.ts`](../app/src/lib/trace.ts) turns the positions
  into one record: GPS noise goes, and what is left stays right in place and in time.
- On Android a service with a notification writes the positions to a file, because the app itself sleeps when
  the screen is off. The app collects them when it is open. We use `@capgo/background-geolocation` for that.
  A browser can only record while the page is open.
- A trace is private. The server gives it to nobody but its owner, keeps no older versions, and empties it
  when it is deleted.
- The time of a climb is the moment it was logged, unless the person corrected it (`timeOf` in
  [`day.ts`](../app/src/lib/day.ts)). An entry added on a later day has no time.
  It decides the order and the place on the trace. Only the form of the entry shows it, to correct the order.
- [`journey.ts`](../app/src/lib/journey.ts) works out the animated year from the log entries, so it also plays
  years without any trace. Everything on the screen follows from one point in time, which is why it can be
  dragged back and forth. The map only loads tiles where it stops, to be fair to the free map servers.
- [`yearVideo.ts`](../app/src/lib/yearVideo.ts) draws the same year frame by frame on a canvas and encodes it
  on the device with WebCodecs and `mediabunny`, so no server sees it. Traces are taken out before anything is
  drawn: a video gets passed on, and a trace may start at somebody's front door. WebCodecs needs https,
  localhost or the Android app. Elsewhere the button is hidden.

## Sync

One request, `POST /api/sync`, does both directions: the device sends what it changed and the number of the
last change it has seen, the server answers with everything newer.

- The server gives every write in the database a rising number (`seq`). That is the cursor.
- Conflicts are decided per record: the latest edit wins. The other version is kept in the `history` table.
  For ten friends this is enough, and it is easy to understand.
- A device clock in the future is set back to the server's time.
- Sending the same change twice has no effect, so a lost answer does no harm.
- The server checks each change alone. It refuses a forbidden or invalid one and accepts the rest.
- Photos are uploaded separately after their record, and downloaded when they are first shown.
- A video is a photo record with a video `mime` and two files: the video and a poster, a small picture at
  `/api/media/:id/poster`. Lists show the poster. The video is only downloaded when somebody opens it.

## Server

- **SQLite, built into Node.** One file to back up, no database container. A group writes a few hundred
  records a year.
- **No build step.** Node runs the TypeScript files directly.
- **Bearer tokens, no cookies.** The Android app comes from another origin, and without cookies there is
  no cross-site request forgery. Only a hash of each token is stored. Passwords use scrypt.
- Errors are short codes such as `invalid_invite`. The app translates them.
- The database is versioned with the list of migrations in [`db.ts`](../server/src/db.ts). Only add to it.

## Videos

Phones record 100 to 400 MB a minute, too much for mobile data and for a small server. So the device converts
every video before storing it ([`video.ts`](../app/src/lib/video.ts)): 720p H.264 at 2.5 Mbit/s, about
20 MB a minute, without the place the phone wrote into it. This uses the encoder of the device through
WebCodecs and [Mediabunny](https://mediabunny.dev). The server needs no ffmpeg, and it works without an account.

- WebCodecs needs https, `localhost` or the Android app. Without it the video is stored unchanged.
- A file may have up to 200 MB, which is about 10 minutes of converted video.
- The app has to stay open while it converts. A video taken with the camera is also in the phone's gallery.

## App

- **Svelte and Vite without a framework on top.** There is nothing to render on a server.
- **Addresses use `#`**, which works the same from a web server, an installed app and an APK.
- **Android uses Capacitor:** the same app in a WebView with native GPS, sharing and back button.
  [`platform.ts`](../app/src/lib/platform.ts) contains every difference. The scheme in
  `capacitor.config.ts` must not change, because the data on people's phones belongs to it.
- **Leaflet** shows raster maps from OpenTopoMap (default, with hiking trails), swisstopo and
  OpenStreetMap. [`tiles.ts`](../app/src/lib/tiles.ts) keeps tiles that were looked at.
- **The place search** ([`places.ts`](../app/src/lib/places.ts)) uses two free services with OpenStreetMap data.
  Suggestions while typing come from Photon, after three letters and a pause. The search button and Enter ask
  Nominatim, whose rules forbid search while typing. So the search still works when Photon does not answer.
