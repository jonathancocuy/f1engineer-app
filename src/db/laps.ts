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
    `SELECT ${LAP_COLUMNS} FROM laps WHERE track = ? AND valid = 1 ORDER BY time_ms ASC LIMIT 1`,
    track
  );
  if (!lapRow) return null;
  return toCompletedLap(lapRow, await readSamples(db, lapRow.id));
}

/** The single most recently saved lap, for a home-screen summary when no live session is active. */
export async function getLatestLap(): Promise<CompletedLap | null> {
  const db = await getDatabase();
  const lapRow = await db.getFirstAsync<LapRow>(`SELECT ${LAP_COLUMNS} FROM laps ORDER BY date DESC LIMIT 1`);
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
  const rows = await db.getAllAsync<LapRow>(`SELECT ${LAP_COLUMNS} FROM laps ORDER BY date DESC`);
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
}

type SessionRow = {
  session_uid: string;
  track: number;
  session_type: number | null;
  lap_count: number;
  date: string;
};

/** Every saved session (grouped by session_uid), most recent first, for a Historial list. */
export async function listSessions(): Promise<SessionSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SessionRow>(
    `SELECT COALESCE(session_uid, id) as session_uid, MIN(track) as track, MIN(session_type) as session_type,
            COUNT(*) as lap_count, MAX(date) as date
     FROM laps
     GROUP BY COALESCE(session_uid, id)
     ORDER BY date DESC`
  );
  return rows.map((row) => ({
    sessionUid: row.session_uid,
    track: row.track,
    sessionType: row.session_type ?? -1,
    lapCount: row.lap_count,
    date: row.date,
  }));
}

/** All laps of one session (oldest first, i.e. lap order), without their samples. */
export async function listLapsBySession(sessionUid: string): Promise<LapSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<LapRow>(
    `SELECT ${LAP_COLUMNS} FROM laps WHERE COALESCE(session_uid, id) = ? ORDER BY date ASC`,
    sessionUid
  );
  return rows.map(rowToLapSummary);
}

/** The fastest ever recorded time for each sector on a track, across all valid saved laps. */
export async function getBestSectors(track: number): Promise<[number, number, number] | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ s1: number | null; s2: number | null; s3: number | null }>(
    'SELECT MIN(sector1_ms) as s1, MIN(sector2_ms) as s2, MIN(sector3_ms) as s3 FROM laps WHERE track = ? AND valid = 1',
    track
  );
  if (!row || row.s1 === null || row.s2 === null || row.s3 === null) return null;
  return [row.s1, row.s2, row.s3];
}

/** Just a lap's X/Z path, for drawing a small trace (e.g. a Historial row) without its full samples. */
export async function getLapTrace(lapId: string): Promise<Point2D[]> {
  const db = await getDatabase();
  return db.getAllAsync<Point2D>('SELECT x, z FROM lap_samples WHERE lap_id = ? ORDER BY d ASC', lapId);
}

export async function getLapById(id: string): Promise<CompletedLap | null> {
  const db = await getDatabase();
  const lapRow = await db.getFirstAsync<LapRow>(`SELECT ${LAP_COLUMNS} FROM laps WHERE id = ?`, id);
  if (!lapRow) return null;
  return toCompletedLap(lapRow, await readSamples(db, lapRow.id));
}
