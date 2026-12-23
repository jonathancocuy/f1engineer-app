import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { TrackTrace } from '../components/TrackTrace';
import { deleteLap, getLapTrace, listLapsBySession, type LapSummary } from '../db/laps';
import { syncAll } from '../sync/lapSync';
import type { Point2D } from '../telemetry/geometry';
import { formatLapTime, formatSectorTime } from '../telemetry/format';
import { classifySectorHistory } from '../telemetry/sectors';
import { getSessionCategoryLabel } from '../telemetry/sessionType';
import { getTrackName } from '../telemetry/tracks';
import type { SectorCategory } from '../telemetry/types';
import { colors, fonts } from '../theme/colors';

const SECTOR_COLOR: Record<SectorCategory, string> = {
  best: colors.bestLap,
  good: colors.deltaGaining,
  bad: colors.deltaLosing,
};

export default function SessionScreen() {
  const { sessionUid } = useLocalSearchParams<{ sessionUid?: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const [laps, setLaps] = useState<LapSummary[] | null>(null);

  const reload = useCallback(() => {
    if (!sessionUid) return;
    listLapsBySession(sessionUid).then(setLaps);
  }, [sessionUid]);

  useEffect(reload, [reload]);

  const confirmDelete = (lap: LapSummary) => {
    Alert.alert(t('history.deleteConfirmTitle'), t('history.deleteConfirmMessage'), [
      { text: t('history.deleteCancel'), style: 'cancel' },
      {
        text: t('history.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          await deleteLap(lap.id);
          reload();
          syncAll().catch(() => {});
        },
      },
    ]);
  };

  const sectorCategories = useMemo(() => classifySectorHistory(laps ?? []), [laps]);
  const track = laps?.[0]?.track;
  const sessionType = laps?.[0]?.sessionType;

  return (
    <View style={styles.container}>
      <FlatList
        data={laps ?? []}
        keyExtractor={(lap) => lap.id}
        ListHeaderComponent={
          track !== undefined && sessionType !== undefined
            ? () => (
                <View style={styles.header}>
                  <Text style={styles.headerTitle}>{getTrackName(t, track)}</Text>
                  <Text style={styles.headerSubtitle}>
                    {getSessionCategoryLabel(t, sessionType)} · {t('history.lapsCount', { count: laps?.length ?? 0 })}
                  </Text>
                </View>
              )
            : undefined
        }
        ListEmptyComponent={laps !== null ? <Text style={styles.empty}>{t('history.noLaps')}</Text> : undefined}
        renderItem={({ item, index }) => (
          <LapRow
            lap={item}
            index={index}
            categories={sectorCategories.get(item.id) ?? null}
            t={t}
            onPress={() => router.push({ pathname: '/analysis', params: { lapId: item.id } })}
            onLongPress={() => confirmDelete(item)}
          />
        )}
      />
      {sessionUid ? (
        <Pressable
          style={({ pressed }) => [styles.engineerButton, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/engineer', params: { sessionUid } })}
        >
          <Text style={styles.engineerButtonText}>{t('analysis.askEngineer')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function LapRow({
  lap,
  index,
  categories,
  t,
  onPress,
  onLongPress,
}: {
  lap: LapSummary;
  index: number;
  categories: [SectorCategory, SectorCategory, SectorCategory] | null;
  t: TFunction;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const [trace, setTrace] = useState<Point2D[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getLapTrace(lap.id).then((points) => {
      if (!cancelled) setTrace(points);
    });
    return () => {
      cancelled = true;
    };
  }, [lap.id]);

  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress} onLongPress={onLongPress}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{t('history.lap', { number: lap.lapNumber || index + 1 })}</Text>
        <Text style={styles.rowSubtitle}>{new Date(lap.date).toLocaleString()}</Text>
        {lap.sectorsMs && categories ? (
          <View style={styles.sectorsRow}>
            {lap.sectorsMs.map((sectorMs, i) => (
              <Text key={i} style={[styles.sectorTime, { color: SECTOR_COLOR[categories[i]] }]}>
                {formatSectorTime(sectorMs)}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      {trace ? <TrackTrace points={trace} size={40} /> : null}
      <View style={styles.rowTrailing}>
        <Text style={styles.rowTime}>{formatLapTime(lap.timeMs)}</Text>
        {!lap.valid ? (
          <View style={styles.invalidBadge}>
            <Ionicons name="alert-circle" size={12} color={colors.brake} />
            <Text style={styles.invalidText}>{t('history.invalid')}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  headerTitle: {
    fontFamily: fonts.heading,
    fontSize: 28,
    color: colors.text,
  },
  headerSubtitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 4,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 40,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 14,
    marginHorizontal: 16,
    marginTop: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  pressed: {
    opacity: 0.7,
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
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.text,
  },
  rowSubtitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
  },
  sectorsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  sectorTime: {
    fontFamily: fonts.numeric,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rowTrailing: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rowTime: {
    fontFamily: fonts.numeric,
    fontSize: 17,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  invalidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  invalidText: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.brake,
  },
});
