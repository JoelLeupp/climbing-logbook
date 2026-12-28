import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { oneDescription } from '@logbook/shared'

/** Append only. Each entry runs once, in order, tracked by SQLite's user_version. */
const migrations: (string | ((db: Db) => void))[] = [
  `
  CREATE TABLE groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES groups(id),
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password TEXT NOT NULL,
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT;

  -- The current version of every record. seq grows with each write and is the sync cursor.
  CREATE TABLE entities (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES groups(id),
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    updated_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted INTEGER NOT NULL,
    seq INTEGER NOT NULL UNIQUE
  ) STRICT;
  CREATE INDEX entities_by_group ON entities (group_id, seq);

  -- Every version anyone sent, including edits that lost to a newer one (applied = 0).
  CREATE TABLE history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id TEXT NOT NULL,
    group_id TEXT NOT NULL,
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    deleted INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    edited_at INTEGER NOT NULL,
    received_at INTEGER NOT NULL,
    applied INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX history_by_entity ON history (entity_id, id);
  `,
  // GPS recordings are no longer part of the app. The one with the highest seq stays without its positions,
  // because a seq must never be given twice.
  `
  DELETE FROM entities WHERE type = 'trace' AND seq < (SELECT max(seq) FROM entities);
  UPDATE entities SET data = '{}', deleted = 1 WHERE type = 'trace';
  `,
  // An area or sector has one text instead of three. The apps do the same on the device, so seq stays.
  (db) => {
    const update = db.prepare('UPDATE entities SET data = ? WHERE id = ?')
    for (const { id, data } of db.prepare("SELECT id, data FROM entities WHERE type IN ('area', 'sector')").all()) {
      update.run(JSON.stringify(oneDescription(JSON.parse(data as string))), id as string)
    }
  },
]

export type Db = DatabaseSync

export function openDb(dataDir: string): Db {
  mkdirSync(join(dataDir, 'media'), { recursive: true })
  const db = new DatabaseSync(join(dataDir, 'logbook.db'))
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  migrations.slice(version).forEach((migration, index) => {
    transaction(db, () => {
      if (typeof migration === 'string') db.exec(migration)
      else migration(db)
      db.exec(`PRAGMA user_version = ${version + index + 1}`)
    })
  })
  return db
}

export function transaction<T>(db: Db, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
