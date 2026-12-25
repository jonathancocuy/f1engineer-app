import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrackTrace } from '../../components/TrackTrace';
import { getTrackTrace, listTracks, type TrackSummary } from '../../db/laps';
import type { Point2D } from '../../telemetry/geometry';
import { formatLongDate, formatTime24h } from '../../telemetry/format';
import { getTrackFlag, getTrackName } from '../../telemetry/tracks';
import { colors, fonts } from '../../theme/colors';
import { floatingTabBarClearance } from '../../theme/layout';

export default function HistoryScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [tracks, setTracks] = useState<TrackSummary[] | null>(null);
  const insets = useSafeAreaInsets();

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listTracks().then((rows) => {
        if (!cancelled) setTracks(rows);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: floatingTabBarClearance(insets.bottom) }}
      data={tracks ?? []}
      keyExtractor={(track) => String(track.track)}
      ListHeaderComponent={<Text style={styles.largeTitle}>{t('nav.history')}</Text>}
      ListEmptyComponent={tracks !== null ? <Text style={styles.empty}>{t('history.empty')}</Text> : undefined}
      renderItem={({ item }) => (
        <TrackCard
          track={item}
          onPress={() => router.push({ pathname: '/track-sessions', params: { track: String(item.track) } })}
        />
      )}
    />
  );
}

function TrackCard({ track, onPress }: { track: TrackSummary; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const [trace, setTrace] = useState<Point2D[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getTrackTrace(track.track).then((points) => {
      if (!cancelled) setTrace(points);
    });
    return () => {
      cancelled = true;
    };
  }, [track.track]);

  const flag = getTrackFlag(track.track);

  return (
    <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={onPress}>
      <View style={styles.traceBox}>
        {trace ? <TrackTrace points={trace} size={84} /> : null}
        {flag ? (
          <View style={styles.flagBadge}>
            <Text style={styles.flagEmoji}>{flag}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.cardText}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {getTrackName(t, track.track)}
        </Text>
        <Text style={styles.cardSubtitle}>
          {t('history.sessionsCount', { count: track.sessionCount })} · {t('history.lapsCount', { count: track.lapCount })}
        </Text>
        <Text style={styles.cardDate}>
          {formatLongDate(track.date, i18n.language)}, <Text style={styles.cardTime}>{formatTime24h(track.date, i18n.language)}</Text>
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
    </Pressable>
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
    paddingBottom: 8,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 40,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    backgroundColor: colors.card,
    borderRadius: 24,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(238, 241, 246, 0.06)',
  },
  pressed: {
    opacity: 0.7,
  },
  traceBox: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 30,
    height: 30,
    borderRadius: 15,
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
  flagEmoji: {
    fontSize: 16,
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.text,
  },
  cardSubtitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 4,
  },
  cardDate: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  cardTime: {
    fontFamily: fonts.bodyMedium,
    color: colors.text,
  },
});
