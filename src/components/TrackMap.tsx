import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import type { LiveSample } from '../telemetry/analysis';
import { computeBoundingBox, pointsToPath, type ColoredSegment } from '../telemetry/geometry';
import { colors } from '../theme/colors';
import type { LapSample } from '../telemetry/types';

interface TrackMapProps {
  currentSamples: LiveSample[];
  // Both derived from currentSamples, but kept incrementally up to date by the
  // telemetry store instead of being rebuilt from scratch on every redraw here.
  coloredSegments: ColoredSegment[];
  worseningHaloPath: string;
  bestLapSamples: LapSample[] | null;
}

export function TrackMap({ currentSamples, coloredSegments, worseningHaloPath, bestLapSamples }: TrackMapProps) {
  // Framing: fixed to the best lap's bounding box once it exists, so the view
  // doesn't jump as the current lap stretches it. Falls back to fitting the
  // current lap's own points when there's no best lap yet.
  const box = useMemo(() => {
    const points = bestLapSamples && bestLapSamples.length > 0 ? bestLapSamples : currentSamples;
    return computeBoundingBox(points);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestLapSamples, bestLapSamples ? null : currentSamples.length]);

  // The game's raw X/Z axes don't match the orientation circuit guides use
  // (pit straight along the bottom); rotating the drawing -90° (counter-
  // clockwise) around the track's own center fixes that without touching
  // any of the underlying telemetry math. Rotating swaps the footprint's
  // width/height, so the viewBox is built from the swapped extents while
  // the pivot stays the unrotated box's center.
  const { viewBox, rotateTransform } = useMemo(() => {
    const width = box.maxX - box.minX;
    const height = box.maxZ - box.minZ;
    const cx = box.minX + width / 2;
    const cz = box.minZ + height / 2;
    return {
      viewBox: `${cx - height / 2} ${cz - width / 2} ${height} ${width}`,
      rotateTransform: `rotate(-90 ${cx} ${cz})`,
    };
  }, [box]);

  const bestLapPath = useMemo(
    () => (bestLapSamples && bestLapSamples.length > 1 ? pointsToPath(bestLapSamples) : ''),
    [bestLapSamples]
  );

  return (
    <View style={styles.container}>
      <Svg style={StyleSheet.absoluteFill} viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
        <G transform={rotateTransform}>
          {worseningHaloPath ? (
            <Path d={worseningHaloPath} stroke={colors.worsening} strokeWidth={14} strokeOpacity={0.45} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ) : null}
          {bestLapPath ? (
            <Path d={bestLapPath} stroke={colors.bestLap} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ) : null}
          {coloredSegments.map((segment, index) => (
            <Path
              key={index}
              d={segment.d}
              stroke={
                segment.color === 'throttle' ? colors.throttle : segment.color === 'brake' ? colors.brake : colors.currentLap
              }
              strokeWidth={5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
