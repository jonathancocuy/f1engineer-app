import { getDatabase } from './schema';
import type { Point2D } from '../telemetry/geometry';
import type { CompletedLap, LapSample } from '../telemetry/types';

export async function saveLap(lap: CompletedLap): Promise<void> {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      'INSERT INTO laps (id, date, track, time_ms, valid, sector1_ms, sector2_ms, sector3_ms, session_uid, session_type, lap_number) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      lap.id,
      lap.date,
      lap.track,
      lap.timeMs,
      lap.valid ? 1 : 0,
      lap.sectorsMs?.[0] ?? null,
      lap.sectorsMs?.[1] ?? null,
      lap.sectorsMs?.[2] ?? null,
      lap.sessionUid || null,
      lap.sessionType >= 0 ? lap.sessionType : null,
      lap.lapNumber || null
    );
    for (const sample of lap.samples) {
      await txn.runAsync(
        'INSERT INTO lap_samples (lap_id, d, x, z, time_ms, speed, throttle, brake, gear) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        lap.id,
        sample.d,
        sample.x,
        sample.z,
        sample.timeMs,
        sample.speed,
        sample.throttle,
        sample.brake,
        sample.gear
      );
    }
  });
}

/** Inserts or fully replaces a lap pulled from Supabase (already the remote's current state), marked clean. */
export async function upsertLapFromRemote(lap: CompletedLap): Promise<void> {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO laps
        (id, date, track, time_ms, valid, sector1_ms, sector2_ms, sector3_ms, session_uid, session_type, lap_number, dirty, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)`,
      lap.id,
      lap.date,
      lap.track,
      lap.timeMs,
      lap.valid ? 1 : 0,
      lap.sectorsMs?.[0] ?? null,
      lap.sectorsMs?.[1] ?? null,
      lap.sectorsMs?.[2] ?? null,
      lap.sessionUid || null,
      lap.sessionType >= 0 ? lap.sessionType : null,
      lap.lapNumber || null
    );
    await txn.runAsync('DELETE FROM lap_samples WHERE lap_id = ?', lap.id);
    for (const sample of lap.samples) {
      await txn.runAsync(
        'INSERT INTO lap_samples (lap_id, d, x, z, time_ms, speed, throttle, brake, gear) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        lap.id,
        sample.d,
        sample.x,
        sample.z,
        sample.timeMs,
        sample.speed,
        sample.throttle,
        sample.brake,
        sample.gear
      );
    }
  });
}

/** Soft-deletes a lap pulled from Supabase as already-deleted there; a no-op if it was never saved locally. */
export async function softDeleteLapFromRemote(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('UPDATE laps SET deleted_at = ?, dirty = 0 WHERE id = ?', new Date().toISOString(), id);
    await txn.runAsync('DELETE FROM lap_samples WHERE lap_id = ?', id);
  });
}

type LapRow = {
  id: string;
  date: string;
  track: number;
  time_ms: number;
  valid: number;
  sector1_ms: number | null;
  sector2_ms: number | null;
  sector3_ms: number | null;
  session_uid: string | null;
  session_type: number | null;
  lap_number: number | null;
};
const LAP_COLUMNS =
  'id, date, track, time_ms, valid, sector1_ms, sector2_ms, sector3_ms, session_uid, session_type, lap_number';
type SampleRow = {
  d: number;
  x: number;
  z: number;
  time_ms: number;
  speed: number;
  throttle: number;
  brake: number;
  gear: number;
};

async function readSamples(db: Awaited<ReturnType<typeof getDatabase>>, lapId: string): Promise<LapSample[]> {
  const sampleRows = await db.getAllAsync<SampleRow>(
    'SELECT d, x, z, time_ms, speed, throttle, brake, gear FROM lap_samples WHERE lap_id = ? ORDER BY d ASC',
    lapId
  );
  return sampleRows.map((row) => ({
    d: row.d,
    x: row.x,
    z: row.z,
    timeMs: row.time_ms,
    speed: row.speed,
    throttle: row.throttle,
    brake: row.brake,
    gear: row.gear,
  }));
}

function rowToSectorsMs(row: LapRow): [number, number, number] | null {
  if (row.sector1_ms === null || row.sector2_ms === null || row.sector3_ms === null) return null;
  return [row.sector1_ms, row.sector2_ms, row.sector3_ms];
}

function toCompletedLap(row: LapRow, samples: LapSample[]): CompletedLap {
  return {
    id: row.id,
    date: row.date,
    track: row.track,
    timeMs: row.time_ms,
    valid: row.valid === 1,
    sectorsMs: rowToSectorsMs(row),
    samples,
    sessionUid: row.session_uid ?? '',
    sessionType: row.session_type ?? -1,
    lapNumber: row.lap_number ?? 0,
  };
}

export async function getBestLap(track: number): Promise<CompletedLap | null> {
  const db = await getDatabase();
  const lapRow = await db.getFirstAsync<LapRow>(
    `SELECT ${LAP_COLUMNS} FROM laps
     WHERE track = ? AND valid = 1 AND deleted_at IS NULL
     ORDER BY (SELECT COUNT(*) FROM lap_samples WHERE lap_id = laps.id) > 0 DESC, time_ms ASC
     LIMIT 1`,
    track
  );
  if (!lapRow) return null;
  return toCompletedLap(lapRow, await readSamples(db, lapRow.id));
}

/** The single most recently saved lap, for a home-screen summary when no live session is active. */
export async function getLatestLap(): Promise<CompletedLap | null> {
  const db = await getDatabase();
  const lapRow = await db.getFirstAsync<LapRow>(
    `SELECT ${LAP_COLUMNS} FROM laps
     WHERE deleted_at IS NULL
     ORDER BY (SELECT COUNT(*) FROM lap_samples WHERE lap_id = laps.id) > 0 DESC, date DESC
     LIMIT 1`
  );
  if (!lapRow) return null;
  return toCompletedLap(lapRow, await readSamples(db, lapRow.id));
}

export type LapSummary = Omit<CompletedLap, 'samples'>;

function rowToLapSummary(row: LapRow): LapSummary {
  return {
    id: row.id,
    date: row.date,
    track: row.track,
    timeMs: row.time_ms,
    valid: row.valid === 1,
    sectorsMs: rowToSectorsMs(row),
    sessionUid: row.session_uid ?? '',
    sessionType: row.session_type ?? -1,
    lapNumber: row.lap_number ?? 0,
  };
}

/** All saved laps, most recent first, without their samples (for a history list). */
export async function listLaps(): Promise<LapSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<LapRow>(`SELECT ${LAP_COLUMNS} FROM laps WHERE deleted_at IS NULL ORDER BY date DESC`);
  return rows.map(rowToLapSummary);
}

export interface SessionSummary {
  /** The game's own session_uid, or (for laps saved before sessions were tracked) the lap's own id. */
  sessionUid: string;
  track: number;
  sessionType: number;
  lapCount: number;
  /** Most recent lap in the session, for sorting and display. */
  date: string;
  /** Sum of every lap's time in the session, in ms. */
  durationMs: number;
}

type SessionRow = {
  session_uid: string;
  track: number;
  session_type: number | null;
  lap_count: number;
  date: string;
  duration_ms: number;
};

const SESSION_SUMMARY_COLUMNS = `COALESCE(session_uid, id) as session_uid, MIN(track) as track, MIN(session_type) as session_type,
            COUNT(*) as lap_count, MAX(date) as date, SUM(time_ms) as duration_ms`;

/**
 * laps, with every session_uid + lap_number collapsed to its single best
 * copy (the one with real samples, if any copy has them; otherwise the most
 * recently saved one). reconcileLapHistory's own "no-op if already saved"
 * check only looks at in-memory state, which resets on every app reload, so
 * a lap "recovered" again after a reload can end up saved a second time as a
 * sample-less duplicate under the same lap_number — every listing/count that
 * reads through this, instead of straight from `laps`, no longer shows or
 * tallies those as separate laps.
 */
const DEDUPED_LAPS = `(
  SELECT * FROM (
    SELECT *, ROW_NUMBER() OVER (
      PARTITION BY COALESCE(session_uid, id), COALESCE(lap_number, id)
      ORDER BY (SELECT COUNT(*) FROM lap_samples WHERE lap_id = laps.id) > 0 DESC, date DESC
    ) AS rn
    FROM laps
    WHERE deleted_at IS NULL
  ) WHERE rn = 1
) AS laps`;

function rowToSessionSummary(row: SessionRow): SessionSummary {
  return {
    sessionUid: row.session_uid,
    track: row.track,
    sessionType: row.session_type ?? -1,
    lapCount: row.lap_count,
    date: row.date,
    durationMs: row.duration_ms,
  };
}

/** Every saved session (grouped by session_uid), most recent first, for a Historial list. */
export async function listSessions(): Promise<SessionSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SessionRow>(
    `SELECT ${SESSION_SUMMARY_COLUMNS}
     FROM ${DEDUPED_LAPS}
     GROUP BY COALESCE(session_uid, id)
     ORDER BY date DESC`
  );
  return rows.map(rowToSessionSummary);
}

/** Every saved session on one track, most recent first, for the track's own session list. */
export async function listSessionsByTrack(track: number): Promise<SessionSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SessionRow>(
    `SELECT ${SESSION_SUMMARY_COLUMNS}
     FROM ${DEDUPED_LAPS}
     WHERE track = ?
     GROUP BY COALESCE(session_uid, id)
     ORDER BY date DESC`,
    track
  );
  return rows.map(rowToSessionSummary);
}

export interface TrackSummary {
  track: number;
  sessionCount: number;
  lapCount: number;
  /** Most recent lap saved on this track, for sorting and display. */
  date: string;
}

type TrackRow = {
  track: number;
  session_count: number;
  lap_count: number;
  date: string;
};

/** Every track with at least one saved lap, grouped by track, most recent first, for a Historial list. */
export async function listTracks(): Promise<TrackSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT track, COUNT(DISTINCT COALESCE(session_uid, id)) as session_count, COUNT(*) as lap_count, MAX(date) as date
     FROM ${DEDUPED_LAPS}
     GROUP BY track
     ORDER BY date DESC`
  );
  return rows.map((row) => ({
    track: row.track,
    sessionCount: row.session_count,
    lapCount: row.lap_count,
    date: row.date,
  }));
}

/**
 * A representative lap's X/Z path for a track's own card (its best valid
 * lap, or failing that its most recent lap), for a small preview trace.
 */
export async function getTrackTrace(track: number): Promise<Point2D[]> {
  const db = await getDatabase();
  let lapRow = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM laps
     WHERE track = ? AND valid = 1 AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM lap_samples WHERE lap_id = laps.id)
     ORDER BY time_ms ASC LIMIT 1`,
    track
  );
  if (!lapRow) {
    lapRow = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM laps
       WHERE track = ? AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM lap_samples WHERE lap_id = laps.id)
       ORDER BY date DESC LIMIT 1`,
      track
    );
  }
  if (!lapRow) return [];
  return db.getAllAsync<Point2D>('SELECT x, z FROM lap_samples WHERE lap_id = ? ORDER BY d ASC', lapRow.id);
}

/** All laps of one session (oldest first, i.e. lap order), without their samples. */
export async function listLapsBySession(sessionUid: string): Promise<LapSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<LapRow>(
    `SELECT ${LAP_COLUMNS} FROM ${DEDUPED_LAPS} WHERE COALESCE(session_uid, id) = ? ORDER BY date ASC`,
    sessionUid
  );
  return rows.map(rowToLapSummary);
}

/** The fastest ever recorded time for each sector on a track, across all valid saved laps. */
export async function getBestSectors(track: number): Promise<[number, number, number] | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ s1: number | null; s2: number | null; s3: number | null }>(
    'SELECT MIN(sector1_ms) as s1, MIN(sector2_ms) as s2, MIN(sector3_ms) as s3 FROM laps WHERE track = ? AND valid = 1 AND deleted_at IS NULL',
    track
  );
  if (!row || row.s1 === null || row.s2 === null || row.s3 === null) return null;
  return [row.s1, row.s2, row.s3];
}

/** Whether a lap for this session_uid + lap_number is already saved (regardless of in-memory state, so it survives an app reload). */
export async function lapExistsInSession(sessionUid: string, lapNumber: number, track: number): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM laps WHERE session_uid = ? AND lap_number = ? AND track = ? AND deleted_at IS NULL LIMIT 1',
    sessionUid,
    lapNumber,
    track
  );
  return row !== null;
}

/** Just a lap's X/Z path, for drawing a small trace (e.g. a Historial row) without its full samples. */
export async function getLapTrace(lapId: string): Promise<Point2D[]> {
  const db = await getDatabase();
  const lap = await db.getFirstAsync<{ id: string }>('SELECT id FROM laps WHERE id = ? AND deleted_at IS NULL', lapId);
  if (!lap) return [];
  return db.getAllAsync<Point2D>('SELECT x, z FROM lap_samples WHERE lap_id = ? ORDER BY d ASC', lapId);
}

export async function getLapById(id: string): Promise<CompletedLap | null> {
  const db = await getDatabase();
  const lapRow = await db.getFirstAsync<LapRow>(`SELECT ${LAP_COLUMNS} FROM laps WHERE id = ? AND deleted_at IS NULL`, id);
  if (!lapRow) return null;
  return toCompletedLap(lapRow, await readSamples(db, lapRow.id));
}

/** Soft-deletes a lap locally (tombstone) and clears its samples; `lapSync` pushes the tombstone next sync. */
export async function deleteLap(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `UPDATE laps SET deleted_at = ?, dirty = 1 WHERE id = ?`,
      new Date().toISOString(),
      id
    );
    await txn.runAsync('DELETE FROM lap_samples WHERE lap_id = ?', id);
  });
}

export interface DirtyLapRow {
  lap: CompletedLap;
  /** Set when this is a tombstone (locally deleted); `lapSync` pushes it as a delete, not a real upload. */
  deletedAt: string | null;
}

/** All laps with local changes not yet pushed to Supabase (new, or soft-deleted), for `lapSync`. */
export async function listDirtyLaps(): Promise<DirtyLapRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<LapRow & { deleted_at: string | null }>(
    `SELECT ${LAP_COLUMNS}, deleted_at FROM laps WHERE dirty = 1`
  );
  return Promise.all(
    rows.map(async (row) => ({
      lap: toCompletedLap(row, await readSamples(db, row.id)),
      deletedAt: row.deleted_at,
    }))
  );
}

export async function markLapSynced(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE laps SET dirty = 0 WHERE id = ?', id);
}

export async function isLapDirty(id: string): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ dirty: number }>('SELECT dirty FROM laps WHERE id = ?', id);
  return row ? row.dirty === 1 : false;
}

export async function countDirtyLaps(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM laps WHERE dirty = 1');
  return row?.count ?? 0;
}
