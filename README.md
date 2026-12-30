# Climbing Logbook

A private logbook for you and your climbing friends. Mark areas and sectors on a map, add routes and
boulders, log your flashes, redpoints and projects, and keep the photos with them.

It is not a public crag database and not a gym tick list. You run it yourself, and your group sees
only its own logbook.

- **Works without signal.** Everything is stored on your device first and syncs when there is a
  connection. Map tiles you have looked at stay available too.
- **One app everywhere.** In the browser, installed on the desktop, or as an Android APK.
- **Shared or alone.** Invite friends with a code, or use it on one device without any account.
- **Something to look forward to.** Achievements, a feed with fist bumps, your year as a
  picture, as an animated map and as a video to share.
- **German, English and French.**

## Try it

You need [Node.js 24](https://nodejs.org) or newer.

```bash
git clone https://github.com/JoelLeupp/climbing-logbook.git
cd climbing-logbook
npm install
npm run build
npm run demo
```

Open http://localhost:8787 and log in as `demo@example.com` with the password `climbing`. The demo
starts fresh every time.

## Use it on your computer

```bash
npm start
```

This opens your own, empty logbook at http://localhost:8787. In Chrome or Edge, choose **Install** in
the address bar to get it as a desktop app with its own window. Your data is in the `data` folder.

## Run it for your group

```bash
docker compose up -d --build
```

One container, one volume, no separate database. Read [docs/hosting.md](docs/hosting.md) before you
share it: phones need https for GPS and offline use in the browser.

## Android

Download the APK from the [releases page](https://github.com/JoelLeupp/climbing-logbook/releases). Every
merge also publishes an insider pre-release there. [docs/android.md](docs/android.md) explains
how to update, how to sign your own, and how to connect it to your server.

## Develop

```bash
npm run dev      # server on 8787, app with live reload on 5173
npm run check    # types
npm test         # unit and server tests
npm run build && npm run e2e   # the real app in a browser, desktop and phone size
```

| Folder   | What is in it                                              |
| -------- | ---------------------------------------------------------- |
| `app`    | The app: Svelte 5, Vite, Leaflet, and the Android project  |
| `server` | Accounts, sync and media storage: Hono and SQLite          |
| `shared` | Data model, grades and sync protocol, used by both         |
| `e2e`    | Browser and Android tests                                  |
| `deploy` | Setup script for a rented server                           |
| `docs`   | [Product](docs/product.md), [design](docs/design.md), [architecture](docs/architecture.md), [hosting](docs/hosting.md), [server](docs/server.md), [Android](docs/android.md) |

## License

[MIT](LICENSE)
