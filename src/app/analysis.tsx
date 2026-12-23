import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TrackMap } from '../components/TrackMap';
import { getBestLap, getBestSectors, getLapById } from '../db/laps';
import { computeDeltaMs, computeWorseningSegments, type LiveSample } from '../telemetry/analysis';
import { buildColoredSegments, pointsToPath } from '../telemetry/geometry';
import { formatLapTime, formatSectorTime } from '../telemetry/format';
import { classifySector } from '../telemetry/sectors';
import { getTrackName } from '../telemetry/tracks';
import type { CompletedLap, SectorCategory } from '../telemetry/types';
import { colors, fonts } from '../theme/colors';

const SECTOR_COLOR: Record<SectorCategory, string> = {
  best: colors.bestLap,
  good: colors.deltaGaining,
  bad: colors.deltaLosing,
};

function formatDeltaTotal(deltaMs: number): string {
  const seconds = Math.abs(deltaMs) / 1000;
  const sign = deltaMs <= 0 ? '-' : '+';
  return `${sign}${seconds.toFixed(3)}`;
}

export default function AnalysisScreen() {
  const { lapId } = useLocalSearchParams<{ lapId?: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const [lap, setLap] = useState<CompletedLap | null>(null);
  const [bestLap, setBestLap] = useState<CompletedLap | null>(null);
  const [bestSectors, setBestSectors] = useState<[number, number, number] | null>(null);

  useEffect(() => {
    if (!lapId) return;
    getLapById(lapId).then(setLap);
  }, [lapId]);

  useEffect(() => {
    if (!lap) return;
    getBestLap(lap.track).then(setBestLap);
    getBestSectors(lap.track).then(setBestSectors);
  }, [lap]);

  // Each sector classified against the track's all-time best (purple) and the
  // reference best lap drawn on the map (green if this lap beat it, red if not).
  const sectorCategories = useMemo(() => {
    if (!lap?.sectorsMs || !bestSectors) return null;
    return lap.sectorsMs.map((ms, i) => classifySector(ms, bestSectors[i], bestLap?.sectorsMs?.[i] ?? null)) as [
      SectorCategory,
      SectorCategory,
      SectorCategory,
    ];
  }, [lap, bestSectors, bestLap]);

  const liveSamples = useMemo<LiveSample[]>(() => {
    if (!lap) return [];
    const bestSamples = bestLap?.samples ?? null;
    return lap.samples.map((sample) => ({ ...sample, deltaMs: computeDeltaMs(bestSamples, sample) }));
  }, [lap, bestLap]);

  const coloredSegments = useMemo(() => buildColoredSegments(liveSamples), [liveSamples]);

  const worseningHaloPath = useMemo(() => {
    const segments = computeWorseningSegments(liveSamples);
    if (segments.length === 0) return '';
    const flagged = liveSamples.filter((sample) => segments.some((segment) => sample.d >= segment.fromD && sample.d <= segment.toD));
    return pointsToPath(flagged);
  }, [liveSamples]);

  const totalDeltaMs = liveSamples.length > 0 ? liveSamples[liveSamples.length - 1].deltaMs : null;

  if (!lap) {
    return (
      <View style={styles.container}>
        <Text style={styles.empty}>{t('analysis.pickFromHistory')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.map}>
        <TrackMap
          currentSamples={liveSamples}
          coloredSegments={coloredSegments}
          worseningHaloPath={worseningHaloPath}
          bestLapSamples={bestLap?.samples ?? null}
        />
      </View>
      <View style={styles.summary}>
        <View>
          <Text style={styles.summaryLabel}>{getTrackName(t, lap.track)}</Text>
          <Text style={styles.summaryValue}>{formatLapTime(lap.timeMs)}</Text>
        </View>
        {totalDeltaMs !== null ? (
          <Text style={[styles.delta, { color: totalDeltaMs <= 0 ? colors.deltaGaining : colors.deltaLosing }]}>
            {formatDeltaTotal(totalDeltaMs)}
          </Text>
        ) : null}
      </View>
      {lap.sectorsMs && sectorCategories ? (
        <View style={styles.sectors}>
          {lap.sectorsMs.map((sectorMs, i) => (
            <Text key={i} style={[styles.sectorTime, { color: SECTOR_COLOR[sectorCategories[i]] }]}>
              {formatSectorTime(sectorMs)}
            </Text>
          ))}
        </View>
      ) : null}
      <Pressable
        style={({ pressed }) => [styles.engineerButton, pressed && styles.pressed]}
        onPress={() => router.push({ pathname: '/engineer', params: { sessionUid: lap.sessionUid, lapId: lap.id } })}
      >
        <Text style={styles.engineerButtonText}>{t('analysis.askEngineer')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  empty: {
    flex: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 15,
    padding: 24,
  },
  map: {
    flex: 1,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    padding: 16,
  },
  summaryLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  summaryValue: {
    fontFamily: fonts.numeric,
    fontSize: 24,
    color: colors.text,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  delta: {
    fontFamily: fonts.numeric,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
  },
  sectors: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    backgroundColor: colors.card,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  sectorTime: {
    fontFamily: fonts.numeric,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  engineerButton: {
    backgroundColor: colors.card,
    padding: 16,
    alignItems: 'center',
  },
  engineerButtonText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.throttle,
  },
  pressed: {
    opacity: 0.6,
  },
});
