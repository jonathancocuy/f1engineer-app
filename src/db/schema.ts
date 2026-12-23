import * as SQLite from 'expo-sqlite';

const DATABASE_NAME = 'f1_engineer.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = openAndMigrate();
  return dbPromise;
}

async function openAndMigrate(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS laps (
      id TEXT PRIMARY KEY NOT NULL,
      date TEXT NOT NULL,
      track INTEGER NOT NULL,
      time_ms INTEGER NOT NULL,
      valid INTEGER NOT NULL
    );
  `);
  // Added after the laps table above already shipped; NULL for laps saved before
  // this column existed. SQLite has no "ADD COLUMN IF NOT EXISTS", so each add is
  // attempted and the "duplicate column" failure (already migrated) is ignored.
  for (const column of [
    'sector1_ms INTEGER',
    'sector2_ms INTEGER',
    'sector3_ms INTEGER',
    'session_uid TEXT',
    'session_type INTEGER',
    'lap_number INTEGER',
    'dirty INTEGER NOT NULL DEFAULT 1',
    'deleted_at TEXT',
  ]) {
    try {
      await db.execAsync(`ALTER TABLE laps ADD COLUMN ${column};`);
    } catch {
      // already added in a previous launch
    }
  }
  await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_laps_session_uid ON laps(session_uid);`);
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS lap_samples (
      lap_id TEXT NOT NULL REFERENCES laps(id),
      d INTEGER NOT NULL,
      x REAL NOT NULL,
      z REAL NOT NULL,
      time_ms INTEGER NOT NULL,
      speed INTEGER NOT NULL,
      throttle REAL NOT NULL,
      brake REAL NOT NULL,
      gear INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_lap_samples_lap_id ON lap_samples(lap_id);
    CREATE INDEX IF NOT EXISTS idx_laps_track_valid ON laps(track, valid);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS engineer_messages (
      id TEXT PRIMARY KEY NOT NULL,
      session_uid TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_engineer_messages_session ON engineer_messages(session_uid);
  `);
  return db;
}
