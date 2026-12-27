import type { TFunction } from 'i18next';
import { computeDeltaMs, computeWorseningSegments, type LiveSample } from './analysis';
import { formatLapTime, formatSectorTime } from './format';
import { getTrackName } from './tracks';
import type { CompletedLap } from './types';

/** A short, plain-text summary of one lap vs the best lap/sectors, for the AI race engineer's prompt. */
export function buildLapSummary(
  t: TFunction,
  lap: CompletedLap,
  bestLap: CompletedLap | null,
  bestSectors: [number, number, number] | null
): string {
  const lines: string[] = [];
  lines.push(`${t('engineer.summary.track')}: ${getTrackName(t, lap.track)}`);
  lines.push(`${t('engineer.summary.lapTime')}: ${formatLapTime(lap.timeMs)}${lap.valid ? '' : ` (${t('history.invalid')})`}`);

  if (lap.sectorsMs) {
    const sectorLines = lap.sectorsMs.map((ms, i) => {
      const bestMs = bestSectors?.[i];
      const delta = bestMs !== undefined && bestMs !== null ? ms - bestMs : null;
      const deltaText = delta === null ? '' : ` (${delta <= 0 ? '-' : '+'}${(Math.abs(delta) / 1000).toFixed(3)}s)`;
      return `S${i + 1} ${formatSectorTime(ms)}${deltaText}`;
    });
    lines.push(`${t('engineer.summary.sectors')}: ${sectorLines.join(', ')}`);
  }

  if (bestLap) {
    const liveSamples: LiveSample[] = lap.samples.map((sample) => ({
      ...sample,
      deltaMs: computeDeltaMs(bestLap.samples, sample),
    }));
    const totalDeltaMs = liveSamples.length > 0 ? liveSamples[liveSamples.length - 1].deltaMs : null;
    if (totalDeltaMs !== null) {
      const sign = totalDeltaMs <= 0 ? '-' : '+';
      lines.push(`${t('engineer.summary.totalDelta')}: ${sign}${(Math.abs(totalDeltaMs) / 1000).toFixed(3)}s`);
    }

    const worseningSegments = computeWorseningSegments(liveSamples).slice(0, 3);
    if (worseningSegments.length > 0) {
      const segmentText = worseningSegments.map((s) => `${s.fromD}-${s.toD}m`).join(', ');
      lines.push(`${t('engineer.summary.worseningSegments')}: ${segmentText}`);
    }
  }

  return lines.join('\n');
}
