import { computeDeltaMs, computeWorseningSegments, interpolateBestTimeMs, type LiveSample } from './analysis';
import type { LapSample } from './types';

function bestSample(d: number, timeMs: number): LapSample {
  return { d, x: 0, z: 0, timeMs, speed: 0, throttle: 0, brake: 0, gear: 0 };
}

function liveSample(d: number, deltaMs: number | null): LiveSample {
  return { d, x: 0, z: 0, timeMs: 0, speed: 0, throttle: 0, brake: 0, gear: 0, deltaMs };
}

describe('interpolateBestTimeMs', () => {
  const best = [bestSample(0, 0), bestSample(100, 10000), bestSample(200, 25000)];

  it('returns null when there is no best lap', () => {
    expect(interpolateBestTimeMs([], 50)).toBeNull();
  });

  it('clamps to the first sample before the lap start', () => {
    expect(interpolateBestTimeMs(best, -10)).toBe(0);
  });

  it('clamps to the last sample past the lap end', () => {
    expect(interpolateBestTimeMs(best, 500)).toBe(25000);
  });

  it('returns the exact sample time when d matches one exactly', () => {
    expect(interpolateBestTimeMs(best, 100)).toBe(10000);
  });

  it('linearly interpolates between the two bracketing samples', () => {
    // Halfway between d=0 (t=0) and d=100 (t=10000) -> t=5000
    expect(interpolateBestTimeMs(best, 50)).toBeCloseTo(5000);
    // Halfway between d=100 (t=10000) and d=200 (t=25000) -> t=17500
    expect(interpolateBestTimeMs(best, 150)).toBeCloseTo(17500);
  });
});

describe('computeDeltaMs', () => {
  const best = [bestSample(0, 0), bestSample(100, 10000)];

  it('returns null when there is no best lap', () => {
    expect(computeDeltaMs(null, { d: 50, x: 0, z: 0, timeMs: 6000, speed: 0, throttle: 0, brake: 0, gear: 0 })).toBeNull();
  });

  it('is negative when ahead of the best lap (gaining time)', () => {
    const delta = computeDeltaMs(best, { d: 50, x: 0, z: 0, timeMs: 4000, speed: 0, throttle: 0, brake: 0, gear: 0 });
    expect(delta).toBeCloseTo(4000 - 5000); // -1000
  });

  it('is positive when behind the best lap (losing time)', () => {
    const delta = computeDeltaMs(best, { d: 50, x: 0, z: 0, timeMs: 6000, speed: 0, throttle: 0, brake: 0, gear: 0 });
    expect(delta).toBeCloseTo(6000 - 5000); // +1000
  });
});

describe('computeWorseningSegments', () => {
  const segmentLengthM = 50;
  const thresholdMs = 50;

  it('flags no segments when the delta is flat or improving', () => {
    const samples: LiveSample[] = [liveSample(10, 100), liveSample(60, 100), liveSample(110, 90)];
    expect(computeWorseningSegments(samples, segmentLengthM, thresholdMs)).toEqual([]);
  });

  it('flags a segment whose average delta worsens past the threshold vs. the previous segment', () => {
    // Segment 0 ([0,50)): avg delta 100ms. Segment 1 ([50,100)): avg delta 200ms (worse by 100 > 50).
    const samples: LiveSample[] = [liveSample(10, 100), liveSample(60, 200)];
    const result = computeWorseningSegments(samples, segmentLengthM, thresholdMs);
    expect(result).toEqual([{ fromD: 50, toD: 100 }]);
  });

  it('does not flag a segment that worsens within the threshold', () => {
    // Worsens by only 30ms, under the 50ms threshold.
    const samples: LiveSample[] = [liveSample(10, 100), liveSample(60, 130)];
    expect(computeWorseningSegments(samples, segmentLengthM, thresholdMs)).toEqual([]);
  });

  it('ignores samples with no delta (no best lap yet)', () => {
    const samples: LiveSample[] = [liveSample(10, null), liveSample(60, null)];
    expect(computeWorseningSegments(samples, segmentLengthM, thresholdMs)).toEqual([]);
  });

  it('breaks the previous-segment comparison across an empty segment', () => {
    // Segment 0: 100ms. Segment 1 (d in [50,100)) has no samples. Segment 2: 500ms.
    // Segment 2 should NOT be flagged, since the immediately preceding segment is empty.
    const samples: LiveSample[] = [liveSample(10, 100), liveSample(110, 500)];
    expect(computeWorseningSegments(samples, segmentLengthM, thresholdMs)).toEqual([]);
  });
});
