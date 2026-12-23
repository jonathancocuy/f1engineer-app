import {
  appendColoredPoint,
  buildColoredSegments,
  categorize,
  computeBoundingBox,
  pointsToPath,
  toViewBox,
  type ColoredSegment,
} from './geometry';

describe('computeBoundingBox', () => {
  it('returns a default box for no points', () => {
    const box = computeBoundingBox([]);
    expect(box.minX).toBeLessThan(box.maxX);
    expect(box.minZ).toBeLessThan(box.maxZ);
  });

  it('fits the points with padding', () => {
    const box = computeBoundingBox(
      [
        { x: 0, z: 0 },
        { x: 100, z: 50 },
      ],
      0.1
    );
    // 10% padding on a 100-wide, 50-tall box: width 100 -> pad 10, height 50 -> pad 5
    expect(box.minX).toBeCloseTo(-10);
    expect(box.maxX).toBeCloseTo(110);
    expect(box.minZ).toBeCloseTo(-5);
    expect(box.maxZ).toBeCloseTo(55);
  });
});

describe('toViewBox', () => {
  it('formats minX minZ width height', () => {
    expect(toViewBox({ minX: -10, maxX: 10, minZ: -5, maxZ: 5 })).toBe('-10 -5 20 10');
  });
});

describe('pointsToPath', () => {
  it('returns an empty string for no points', () => {
    expect(pointsToPath([])).toBe('');
  });

  it('builds an SVG path starting with M and following with L', () => {
    const path = pointsToPath([
      { x: 0, z: 0 },
      { x: 1, z: 2 },
      { x: 3, z: 4 },
    ]);
    expect(path).toBe('M 0 0 L 1 2 L 3 4');
  });
});

describe('categorize', () => {
  it('prioritizes braking over throttle', () => {
    expect(categorize(1, 1)).toBe('brake');
  });

  it('is throttle when above the throttle threshold and not braking', () => {
    expect(categorize(0.5, 0)).toBe('throttle');
  });

  it('is neutral below both thresholds', () => {
    expect(categorize(0.05, 0.01)).toBe('neutral');
  });
});

describe('appendColoredPoint / buildColoredSegments', () => {
  it('groups consecutive same-category points into one segment', () => {
    const samples = [
      { x: 0, z: 0, throttle: 1, brake: 0 },
      { x: 1, z: 0, throttle: 1, brake: 0 },
      { x: 2, z: 0, throttle: 1, brake: 0 },
    ];
    const segments = buildColoredSegments(samples);
    expect(segments).toHaveLength(1);
    expect(segments[0].color).toBe('throttle');
    expect(segments[0].points).toHaveLength(3);
  });

  it('starts a new segment when the category changes, sharing the boundary point', () => {
    const samples = [
      { x: 0, z: 0, throttle: 1, brake: 0 }, // throttle
      { x: 1, z: 0, throttle: 0, brake: 1 }, // brake
    ];
    const segments = buildColoredSegments(samples);
    expect(segments).toHaveLength(2);
    expect(segments[0].color).toBe('throttle');
    expect(segments[0].points).toEqual([{ x: 0, z: 0 }, { x: 1, z: 0 }]); // boundary shared
    expect(segments[1].color).toBe('brake');
    expect(segments[1].points).toEqual([{ x: 1, z: 0 }]);
  });

  it('keeps each segment\'s d string in sync with its points incrementally', () => {
    const segments: ColoredSegment[] = [];
    appendColoredPoint(segments, { x: 0, z: 0 }, 1, 0);
    appendColoredPoint(segments, { x: 1, z: 2 }, 1, 0);
    expect(segments[0].d).toBe('M 0 0 L 1 2');

    appendColoredPoint(segments, { x: 3, z: 4 }, 0, 1); // category change -> new segment
    expect(segments[0].d).toBe('M 0 0 L 1 2 L 3 4'); // boundary point appended to the closed segment
    expect(segments[1].d).toBe('M 3 4');
  });

  it('breaks the line on a large position jump instead of drawing a straight connector', () => {
    const segments: ColoredSegment[] = [];
    appendColoredPoint(segments, { x: 0, z: 0 }, 1, 0);
    appendColoredPoint(segments, { x: 5, z: 0 }, 1, 0); // normal ~5 m step
    // Teleport back to the garage: far from the previous point, same category.
    appendColoredPoint(segments, { x: 500, z: 500 }, 1, 0);

    expect(segments).toHaveLength(2);
    expect(segments[0].d).toBe('M 0 0 L 5 0'); // no L to the teleported point
    expect(segments[1].d).toBe('M 500 500');
    expect(segments[1].points).toEqual([{ x: 500, z: 500 }]); // no shared boundary point either
  });

  it('does not break the line for an ordinary small step between samples', () => {
    const segments: ColoredSegment[] = [];
    appendColoredPoint(segments, { x: 0, z: 0 }, 1, 0);
    appendColoredPoint(segments, { x: 5, z: 0 }, 1, 0);
    appendColoredPoint(segments, { x: 10, z: 0 }, 1, 0);

    expect(segments).toHaveLength(1);
    expect(segments[0].d).toBe('M 0 0 L 5 0 L 10 0');
  });

  it('produces the same result whether built incrementally or in one batch', () => {
    const samples = [
      { x: 0, z: 0, throttle: 1, brake: 0 },
      { x: 1, z: 0, throttle: 1, brake: 0 },
      { x: 2, z: 0, throttle: 0, brake: 1 },
      { x: 3, z: 0, throttle: 0, brake: 0 },
    ];

    const batch = buildColoredSegments(samples);

    const incremental: ColoredSegment[] = [];
    for (const s of samples) appendColoredPoint(incremental, { x: s.x, z: s.z }, s.throttle, s.brake);

    expect(incremental.map((s) => ({ color: s.color, points: s.points, d: s.d }))).toEqual(
      batch.map((s) => ({ color: s.color, points: s.points, d: s.d }))
    );
  });
});
