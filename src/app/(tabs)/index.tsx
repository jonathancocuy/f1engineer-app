import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavGroup, NavRow } from '../../components/NavRow';
import { TrackTrace } from '../../components/TrackTrace';
import { getLatestLap } from '../../db/laps';
import type { Point2D } from '../../telemetry/geometry';
import { getSnapshot, subscribe } from '../../state/telemetryStore';
import { formatLapTime, formatLongDate, formatTime24h } from '../../telemetry/format';
import { getTrackFlag, getTrackName } from '../../telemetry/tracks';
import type { CompletedLap } from '../../telemetry/types';
import { colors, fonts } from '../../theme/colors';
import { floatingTabBarClearance } from '../../theme/layout';

function HeroTrace({ track, samples }: { track: number; samples: Point2D[] }) {
  const flag = getTrackFlag(track);
  return (
    <View style={styles.heroTraceWrap}>
      {samples.length >= 2 ? (
        <TrackTrace points={samples} size={140} />
      ) : (
        <View style={styles.heroTracePlaceholder}>
          <Ionicons name="map-outline" size={36} color={colors.textMuted} />
        </View>
      )}
      {flag ? (
        <View style={styles.heroFlagBadge}>
          <Text style={styles.heroFlagEmoji}>{flag}</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function PitWallScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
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
          <>
            <Text style={styles.heroTrackName}>{getTrackName(t, state.track)}</Text>
            {state.bestLap ? <HeroTrace track={state.track} samples={state.bestLap.samples} /> : null}
            <Text style={styles.heroTime}>
              {state.bestLap ? formatLapTime(state.bestLap.timeMs) : t('live.noBestLap')}
            </Text>
            {state.bestLap ? (
              <Text style={styles.heroDate}>
                {formatLongDate(state.bestLap.date, i18n.language)},{' '}
                <Text style={styles.heroDateTime}>{formatTime24h(state.bestLap.date, i18n.language)}</Text>
              </Text>
            ) : null}
          </>
        ) : latestLap ? (
          <>
            <Text style={styles.heroKicker}>{t('pitWall.lastLap')}</Text>
            <Text style={styles.heroTrackName}>{getTrackName(t, latestLap.track)}</Text>
            <HeroTrace track={latestLap.track} samples={latestLap.samples} />
            <Text style={styles.heroTime}>{formatLapTime(latestLap.timeMs)}</Text>
            <Text style={styles.heroDate}>
              {formatLongDate(latestLap.date, i18n.language)},{' '}
              <Text style={styles.heroDateTime}>{formatTime24h(latestLap.date, i18n.language)}</Text>
            </Text>
          </>
        ) : (
          <Text style={styles.summaryMuted}>{t('pitWall.noLapsYet')}</Text>
        )}
      </View>

      <NavGroup>
        <NavRow icon="speedometer-outline" title={t('nav.telemetry')} subtitle={t('pitWall.telemetrySubtitle')} onPress={() => router.push('/telemetry')} />
        <NavRow icon="car-sport-outline" title={t('nav.car')} subtitle={t('pitWall.carSubtitle')} onPress={() => router.push('/car')} />
        <NavRow icon="ellipse-outline" title={t('nav.tyres')} subtitle={t('pitWall.tyresSubtitle')} onPress={() => router.push('/tyres')} />
        <NavRow icon="list-outline" title={t('nav.positions')} subtitle={t('pitWall.positionsSubtitle')} onPress={() => router.push('/positions')} />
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
    borderRadius: 24,
    marginHorizontal: 16,
    marginTop: 16,
    padding: 24,
    alignItems: 'center',
  },
  summaryMuted: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
  heroKicker: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    marginBottom: 6,
  },
  heroTrackName: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.text,
    textAlign: 'center',
  },
  heroTraceWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 16,
  },
  heroTracePlaceholder: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroFlagBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },
  heroFlagEmoji: {
    fontSize: 22,
  },
  heroTime: {
    fontFamily: fonts.numeric,
    fontSize: 36,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  heroDate: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 6,
  },
  heroDateTime: {
    fontFamily: fonts.bodyMedium,
    color: colors.text,
  },
});
