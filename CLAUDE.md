# Notes for coding agents

Read `docs/architecture.md` before changing data or sync, `docs/design.md` before changing a screen, and
`docs/product.md` for the words to use.

- Node 24. `npm run check`, `npm test`, then `npm run build && npm run e2e`.
- `npm run demo` starts a filled logbook for trying a change.
- The app must keep working offline and without an account. Never make a screen wait for the server.
- Change data only through `save` and `remove` in `app/src/lib/store.svelte.ts`.
- Every new text goes into all three files in `app/src/lib/messages`.
- `server` and `shared` run in Node without a build step: only erasable TypeScript, imports with `.ts`.
- Tests never call real map servers.
