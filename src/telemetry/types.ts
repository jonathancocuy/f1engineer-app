export interface LapSample {
  d: number; // lapDistance in meters, rounded
  x: number;
  z: number;
  timeMs: number; // currentLapTimeMs at this sample
  speed: number;
  throttle: number;
  brake: number;
  gear: number;
}

export interface CompletedLap {
  id: string; // uuid, for future sync
  date: string; // ISO UTC
  track: number;
  timeMs: number;
  valid: boolean;
  // null for laps saved before sector times were recorded.
  sectorsMs: [number, number, number] | null;
  samples: LapSample[];
  // '' and -1 for laps saved before session grouping existed.
  sessionUid: string;
  sessionType: number;
  lapNumber: number;
}

export type SectorCategory = 'best' | 'good' | 'bad';

/** One row of the current session's running lap log, shown live on "En vivo". */
export interface SessionLapSummary {
  lapNumber: number;
  timeMs: number;
  valid: boolean;
  sectorsMs: [number, number, number];
  sectorCategories: [SectorCategory, SectorCategory, SectorCategory];
}
