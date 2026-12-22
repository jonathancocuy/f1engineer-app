import type { LapSample } from './types';

export interface LiveSample extends LapSample {
  deltaMs: number | null; // vs the best lap, at the same lap distance; null if there's no best lap yet
}

export interface WorseningSegment {
  fromD: number;
  toD: number;
}

export const SEGMENT_LENGTH_M = 50;
export const WORSENING_THRESHOLD_MS = 50; // 0.05 s

/**
 * Linear interpolation of the best lap's time at distance `d`, between the two
 * best-lap samples that bracket it. `bestSamples` must be sorted by `d` ascending.
 */
export function interpolateBestTimeMs(bestSamples: LapSample[], d: number): number | null {
  if (bestSamples.length === 0) return null;
  if (d <= bestSamples[0].d) return bestSamples[0].timeMs;
  const last = bestSamples[bestSamples.length - 1];
  if (d >= last.d) return last.timeMs;

  // bestSamples is short enough (one lap, ~5 m spacing) that a linear scan is fine.
  for (let i = 1; i < bestSamples.length; i++) {
    const a = bestSamples[i - 1];
    const b = bestSamples[i];
    if (d >= a.d && d <= b.d) {
      if (b.d === a.d) return a.timeMs;
      const t = (d - a.d) / (b.d - a.d);
      return a.timeMs + (b.timeMs - a.timeMs) * t;
    }
  }
  return null;
}

export function computeDeltaMs(bestSamples: LapSample[] | null, sample: LapSample): number | null {
  if (!bestSamples || bestSamples.length === 0) return null;
  const bestTimeMs = interpolateBestTimeMs(bestSamples, sample.d);
  if (bestTimeMs === null) return null;
  return sample.timeMs - bestTimeMs;
}

/**
 * Groups the current lap's samples into ~`segmentLengthM` segments, averages the
 * delta within each, and flags a segment as "worsening" when its average delta is
 * more than `thresholdMs` worse than the previous segment's. Used to paint the
 * amber halo on the track map.
 */
export function computeWorseningSegments(
  samples: LiveSample[],
  segmentLengthM: number = SEGMENT_LENGTH_M,
  thresholdMs: number = WORSENING_THRESHOLD_MS
): WorseningSegment[] {
  const segments: { fromD: number; toD: number; sum: number; count: number }[] = [];

  for (const sample of samples) {
    if (sample.deltaMs === null) continue;
    const index = Math.floor(sample.d / segmentLengthM);
    const fromD = index * segmentLengthM;
    const toD = fromD + segmentLengthM;
    let segment = segments[index];
    if (!segment) {
      segment = { fromD, toD, sum: 0, count: 0 };
      segments[index] = segment;
    }
    segment.sum += sample.deltaMs;
    segment.count += 1;
  }

  const result: WorseningSegment[] = [];
  let previousAvg: number | null = null;
  for (const segment of segments) {
    if (!segment || segment.count === 0) {
      previousAvg = null;
      continue;
    }
    const avg = segment.sum / segment.count;
    if (previousAvg !== null && avg - previousAvg > thresholdMs) {
      result.push({ fromD: segment.fromD, toD: segment.toD });
    }
    previousAvg = avg;
  }
  return result;
}
