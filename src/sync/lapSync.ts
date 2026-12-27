import * as Network from 'expo-network';
import { getSetting, setSetting } from '../db/settings';
import {
  isLapDirty,
  listDirtyLaps,
  markLapSynced,
  softDeleteLapFromRemote,
  upsertLapFromRemote,
  type DirtyLapRow,
} from '../db/laps';
import { getSession, supabase } from '../lib/supabase';
import type { CompletedLap, LapSample } from '../telemetry/types';

const LAST_PULL_AT_KEY = 'last_pull_at';
const PAGE_SIZE = 50;

type RemoteLapRow = {
  id: string;
  date: string;
  track: number;
  time_ms: number;
  valid: boolean;
  sector1_ms: number | null;
  sector2_ms: number | null;
  sector3_ms: number | null;
  session_uid: string | null;
  session_type: number | null;
  lap_number: number | null;
  samples: LapSample[];
  updated_at: string;
  deleted_at: string | null;
};

function remoteRowToLap(row: RemoteLapRow): CompletedLap {
  const sectorsMs: [number, number, number] | null =
    row.sector1_ms === null || row.sector2_ms === null || row.sector3_ms === null
      ? null
      : [row.sector1_ms, row.sector2_ms, row.sector3_ms];
  return {
    id: row.id,
    date: row.date,
    track: row.track,
    timeMs: row.time_ms,
    valid: row.valid,
    sectorsMs,
    samples: row.samples,
    sessionUid: row.session_uid ?? '',
    sessionType: row.session_type ?? -1,
    lapNumber: row.lap_number ?? 0,
  };
}

async function pushLap({ lap, deletedAt }: DirtyLapRow, userId: string): Promise<void> {
  const { error } = await supabase.from('laps').upsert({
    id: lap.id,
    user_id: userId,
    date: lap.date,
    track: lap.track,
    time_ms: lap.timeMs,
    valid: lap.valid,
    sector1_ms: lap.sectorsMs?.[0] ?? null,
    sector2_ms: lap.sectorsMs?.[1] ?? null,
    sector3_ms: lap.sectorsMs?.[2] ?? null,
    session_uid: lap.sessionUid || null,
    session_type: lap.sessionType >= 0 ? lap.sessionType : null,
    lap_number: lap.lapNumber || null,
    samples: deletedAt ? [] : lap.samples,
    deleted_at: deletedAt,
  });
  if (!error) await markLapSynced(lap.id);
}

async function pushPendingLaps(userId: string): Promise<void> {
  const dirty = await listDirtyLaps();
  for (const row of dirty) {
    try {
      await pushLap(row, userId);
    } catch {
      // Best-effort: one failed lap doesn't block the rest; it stays dirty and retries next sync.
    }
  }
}

async function pullRemoteLaps(): Promise<void> {
  let cursor = (await getSetting(LAST_PULL_AT_KEY)) ?? '1970-01-01T00:00:00Z';
  for (;;) {
    const { data, error } = await supabase
      .from('laps')
      .select('*')
      .gt('updated_at', cursor)
      .order('updated_at', { ascending: true })
      .limit(PAGE_SIZE);
    if (error || !data || data.length === 0) break;

    for (const row of data as RemoteLapRow[]) {
      if (await isLapDirty(row.id)) continue; // unpushed local change wins; resolved on the next push
      if (row.deleted_at) {
        await softDeleteLapFromRemote(row.id);
      } else {
        await upsertLapFromRemote(remoteRowToLap(row));
      }
    }

    cursor = data[data.length - 1].updated_at;
    await setSetting(LAST_PULL_AT_KEY, cursor);
    if (data.length < PAGE_SIZE) break;
  }
}

/** Pushes local changes then pulls remote ones; no-ops silently without a session or network. */
export async function syncAll(): Promise<void> {
  const session = await getSession();
  if (!session) return;
  const state = await Network.getNetworkStateAsync();
  if (!state.isConnected) return;

  await pushPendingLaps(session.user.id);
  await pullRemoteLaps();
}
