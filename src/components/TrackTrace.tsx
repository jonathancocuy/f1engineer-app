import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { computeBoundingBox, pointsToPath, toViewBox, type Point2D } from '../telemetry/geometry';
import { colors } from '../theme/colors';

interface TrackTraceProps {
  points: Point2D[];
  size?: number;
}

/** A small static outline of a lap's own recorded X/Z path — not the circuit's official layout. */
export function TrackTrace({ points, size = 56 }: TrackTraceProps) {
  if (points.length < 2) return null;

  const box = computeBoundingBox(points);
  const viewBox = toViewBox(box);
  const path = pointsToPath(points);
  // Stroke width in viewBox units (meters), sized relative to the track's own
  // span so it reads the same whether the circuit is 1 km or 7 km across.
  const strokeWidth = Math.max(box.maxX - box.minX, box.maxZ - box.minZ) * 0.025;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
        <Path d={path} stroke={colors.text} strokeWidth={strokeWidth} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
