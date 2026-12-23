export interface Point2D {
  x: number;
  z: number;
}

export interface BoundingBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const MIN_SPAN = 10; // meters; avoids a degenerate viewBox with 0/1 points

export function computeBoundingBox(points: Point2D[], paddingRatio = 0.1): BoundingBox {
  if (points.length === 0) return { minX: -MIN_SPAN, maxX: MIN_SPAN, minZ: -MIN_SPAN, maxZ: MIN_SPAN };

  let minX = points[0].x;
  let maxX = points[0].x;
  let minZ = points[0].z;
  let maxZ = points[0].z;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  const width = Math.max(maxX - minX, MIN_SPAN);
  const height = Math.max(maxZ - minZ, MIN_SPAN);
  const padX = width * paddingRatio;
  const padZ = height * paddingRatio;
  return { minX: minX - padX, maxX: maxX + padX, minZ: minZ - padZ, maxZ: maxZ + padZ };
}

export function toViewBox(box: BoundingBox): string {
  const width = box.maxX - box.minX;
  const height = box.maxZ - box.minZ;
  return `${box.minX} ${box.minZ} ${width} ${height}`;
}

export function pointsToPath(points: Point2D[]): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  return `M ${first.x} ${first.z} ` + rest.map((p) => `L ${p.x} ${p.z}`).join(' ');
}

export type SegmentColor = 'throttle' | 'brake' | 'neutral';

export interface ColoredSegment {
  color: SegmentColor;
  points: Point2D[];
  /** SVG path `d` for `points`, kept up to date incrementally by `appendColoredPoint`. */
  d: string;
}

const THROTTLE_ON = 0.1;
const BRAKE_ON = 0.05;

export function categorize(throttle: number, brake: number): SegmentColor {
  if (brake > BRAKE_ON) return 'brake';
  if (throttle > THROTTLE_ON) return 'throttle';
  return 'neutral';
}

// Consecutive live samples are ~5 m apart (SAMPLE_DISTANCE_M in telemetryStore);
// anything much further than that in one step is a teleport (returning to the
// garage, a flashback) rather than driving, and must not be drawn as a line.
const POSITION_JUMP_THRESHOLD_M = 50;

function isPositionJump(a: Point2D, b: Point2D): boolean {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz > POSITION_JUMP_THRESHOLD_M * POSITION_JUMP_THRESHOLD_M;
}

function lastPoint(segments: ColoredSegment[]): Point2D | null {
  const segment = segments[segments.length - 1];
  if (!segment || segment.points.length === 0) return null;
  return segment.points[segment.points.length - 1];
}

/**
 * Appends one point to `segments` in place, starting a new segment when the
 * throttle/brake category changes. Consecutive segments share their boundary
 * point so the drawn line has no visual gaps. Each segment's `d` is extended
 * incrementally (not rebuilt from `points`), so appending stays O(1) regardless
 * of how long the lap or the segment has grown — this is what lets the live
 * track map redraw cheaply every publish tick instead of rebuilding history.
 *
 * A large jump from the previous point starts a fresh segment with no `L`
 * back to it, so a teleport doesn't draw a stray line across the track.
 */
export function appendColoredPoint(
  segments: ColoredSegment[],
  point: Point2D,
  throttle: number,
  brake: number
): void {
  const color = categorize(throttle, brake);
  const previous = lastPoint(segments);
  if (previous && isPositionJump(previous, point)) {
    segments.push({ color, points: [point], d: `M ${point.x} ${point.z}` });
    return;
  }

  const current = segments[segments.length - 1];
  if (current && current.color === color) {
    current.points.push(point);
    current.d += ` L ${point.x} ${point.z}`;
  } else {
    if (current) {
      current.points.push(point); // shared boundary point, avoids a gap
      current.d += ` L ${point.x} ${point.z}`;
    }
    segments.push({ color, points: [point], d: `M ${point.x} ${point.z}` });
  }
}

/** Batch form of `appendColoredPoint`, for one-off (non-live) use such as tests. */
export function buildColoredSegments(samples: (Point2D & { throttle: number; brake: number })[]): ColoredSegment[] {
  const segments: ColoredSegment[] = [];
  for (const sample of samples) {
    appendColoredPoint(segments, { x: sample.x, z: sample.z }, sample.throttle, sample.brake);
  }
  return segments;
}
