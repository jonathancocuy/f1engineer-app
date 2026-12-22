import type { SectorCategory } from './types';

export function classifySector(sectorMs: number, bestMs: number, previousMs: number | null): SectorCategory {
  if (sectorMs <= bestMs) return 'best';
  if (previousMs === null || sectorMs < previousMs) return 'good';
  return 'bad';
}

interface SectorLap {
  id: string;
  track: number;
  date: string;
  sectorsMs: [number, number, number] | null;
}

/**
 * Classifies each lap's sectors the same way a live session does (best so far /
 * better than the previous attempt / worse), but replayed over a track's whole
 * saved history in chronological order, one track at a time. Laps with no saved
 * sector data (from before this feature, or another track) are left out of the map.
 */
export function classifySectorHistory(laps: SectorLap[]): Map<string, [SectorCategory, SectorCategory, SectorCategory]> {
  const result = new Map<string, [SectorCategory, SectorCategory, SectorCategory]>();

  const byTrack = new Map<number, SectorLap[]>();
  for (const lap of laps) {
    if (!lap.sectorsMs) continue;
    const list = byTrack.get(lap.track);
    if (list) list.push(lap);
    else byTrack.set(lap.track, [lap]);
  }

  for (const trackLaps of byTrack.values()) {
    trackLaps.sort((a, b) => a.date.localeCompare(b.date));
    let bests: [number, number, number] = [Infinity, Infinity, Infinity];
    let previous: [number, number, number] | null = null;
    for (const lap of trackLaps) {
      const sectorsMs = lap.sectorsMs!;
      const categories = sectorsMs.map((ms, i) => classifySector(ms, bests[i], previous ? previous[i] : null)) as [
        SectorCategory,
        SectorCategory,
        SectorCategory,
      ];
      bests = [Math.min(bests[0], sectorsMs[0]), Math.min(bests[1], sectorsMs[1]), Math.min(bests[2], sectorsMs[2])];
      previous = sectorsMs;
      result.set(lap.id, categories);
    }
  }

  return result;
}
