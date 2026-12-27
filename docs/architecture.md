# Architecture

```
 Browser, desktop app or Android app              Server (one process)
┌───────────────────────────────────┐          ┌──────────────────────────┐
│ Svelte screens                    │          │ Hono                     │
│   read from memory                │  POST    │   accounts, sync, media  │
│ IndexedDB                         │ /api/sync│ SQLite (logbook.db)      │
│   entities, photos, session       │ <──────> │   entities, history      │
│ Cache: map tiles                  │  media   │ media/ (photo files)     │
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
`log`, `comment`, `cheer` or `photo`. The Zod schemas in [`shared/model.ts`](../shared/model.ts) define the data and
are checked on both sides.

Deleting sets a flag. Records below a deleted one are not touched, they only stop being shown. So undoing
brings back an area with all its climbs and ascents.

Statistics are always calculated from the log entries and never stored. The same goes for achievements
([`achievements.ts`](../app/src/lib/achievements.ts)), the feed ([`feed.ts`](../app/src/lib/feed.ts)) and the
year in review ([`year.ts`](../app/src/lib/year.ts)). So correcting an entry corrects them too, and "every climb
in the sector" is open again when somebody adds a climb there.

A server refuses a whole sync that contains a record type it does not know. After adding a type, update the
server before the apps.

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

## Server

- **SQLite, built into Node.** One file to back up, no database container. A group writes a few hundred
  records a year.
- **No build step.** Node runs the TypeScript files directly.
- **Bearer tokens, no cookies.** The Android app comes from another origin, and without cookies there is
  no cross-site request forgery. Only a hash of each token is stored. Passwords use scrypt.
- Errors are short codes such as `invalid_invite`. The app translates them.
- The database is versioned with the list of migrations in [`db.ts`](../server/src/db.ts). Only add to it.

## App

- **Svelte and Vite without a framework on top.** There is nothing to render on a server.
- **Addresses use `#`**, which works the same from a web server, an installed app and an APK.
- **Android uses Capacitor:** the same app in a WebView with native GPS, sharing and back button.
  [`platform.ts`](../app/src/lib/platform.ts) contains every difference. The scheme in
  `capacitor.config.ts` must not change, because the data on people's phones belongs to it.
- **Leaflet** shows raster maps from OpenTopoMap (default, with hiking trails), swisstopo and
  OpenStreetMap. [`tiles.ts`](../app/src/lib/tiles.ts) keeps tiles that were looked at. The place search
  uses Nominatim and only runs on submit, as its rules require.
