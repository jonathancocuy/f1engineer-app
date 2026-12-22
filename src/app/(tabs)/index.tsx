import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavGroup, NavRow } from '../../components/NavRow';
import { TrackTrace } from '../../components/TrackTrace';
import { getLatestLap } from '../../db/laps';
import { getSnapshot, subscribe } from '../../state/telemetryStore';
import { formatLapTime } from '../../telemetry/format';
import { getTrackName } from '../../telemetry/tracks';
import type { CompletedLap } from '../../telemetry/types';
import { colors, fonts } from '../../theme/colors';
import { floatingTabBarClearance } from '../../theme/layout';

export default function PitWallScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const state = useSyncExternalStore(subscribe, getSnapshot);
  const insets = useSafeAreaInsets();
  const [latestLap, setLatestLap] = useState<CompletedLap | null>(null);

  // Only needed while there's no live session; refreshed on focus so a lap
  // saved elsewhere (or by the simulator) shows up without needing a restart.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getLatestLap().then((lap) => {
        if (!cancelled) setLatestLap(lap);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: floatingTabBarClearance(insets.bottom) }}
    >
      <Text style={styles.largeTitle}>{t('nav.pitWall')}</Text>

      <View style={styles.summaryCard}>
        {state.track !== -1 ? (
          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.summaryLabel}>{getTrackName(t, state.track)}</Text>
              <Text style={styles.summaryValue}>
                {state.bestLap ? formatLapTime(state.bestLap.timeMs) : t('live.noBestLap')}
              </Text>
            </View>
            {state.bestLap ? <TrackTrace points={state.bestLap.samples} /> : null}
          </View>
        ) : latestLap ? (
          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.summaryLabel}>{t('pitWall.lastLap')}</Text>
              <Text style={styles.summarySubLabel}>{getTrackName(t, latestLap.track)}</Text>
              <Text style={styles.summaryValue}>{formatLapTime(latestLap.timeMs)}</Text>
            </View>
            <TrackTrace points={latestLap.samples} />
          </View>
        ) : (
          <Text style={styles.summaryMuted}>{t('pitWall.noLapsYet')}</Text>
        )}
      </View>

      <NavGroup>
        <NavRow icon="speedometer-outline" title={t('nav.telemetry')} subtitle={t('pitWall.telemetrySubtitle')} onPress={() => router.push('/telemetry')} />
        <NavRow icon="car-sport-outline" title={t('nav.car')} subtitle={t('pitWall.carSubtitle')} onPress={() => router.push('/car')} />
        <NavRow icon="ellipse-outline" title={t('nav.tyres')} subtitle={t('pitWall.tyresSubtitle')} onPress={() => router.push('/tyres')} />
        <NavRow icon="list-outline" title={t('nav.positions')} subtitle={t('pitWall.positionsSubtitle')} onPress={() => router.push('/positions')} />
        <NavRow icon="analytics-outline" title={t('nav.analysis')} subtitle={t('pitWall.analysisSubtitle')} onPress={() => router.push('/analysis')} />
        <NavRow icon="partly-sunny-outline" title={t('nav.environment')} subtitle={t('pitWall.environmentSubtitle')} onPress={() => router.push('/environment')} />
        <NavRow icon="flag-outline" title={t('nav.race')} subtitle={t('pitWall.raceSubtitle')} onPress={() => router.push('/race')} />
        <NavRow icon="construct-outline" title={t('nav.setup')} subtitle={t('pitWall.setupSubtitle')} onPress={() => router.push('/setup')} isLast />
      </NavGroup>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  largeTitle: {
    fontFamily: fonts.heading,
    fontSize: 34,
    color: colors.text,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
  },
  summaryMuted: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  summarySubLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.text,
    marginTop: 2,
  },
  summaryValue: {
    fontFamily: fonts.numeric,
    fontSize: 28,
    color: colors.text,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
});
