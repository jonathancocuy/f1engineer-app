import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { listSessionsByTrack, type SessionSummary } from '../db/laps';
import { formatDuration, formatLongDate, formatTime24h } from '../telemetry/format';
import { getSessionCategory, getSessionCategoryIcon, getSessionCategoryLabel } from '../telemetry/sessionType';
import { getTrackName } from '../telemetry/tracks';
import { colors, fonts } from '../theme/colors';

type IconName = ComponentProps<typeof Ionicons>['name'];

const SESSION_ICON_COLOR: Record<string, string> = {
  practice: colors.cold,
  qualifying: colors.bestLap,
  sprint: colors.worsening,
  race: colors.brake,
  timeTrial: colors.throttle,
  unknown: colors.textMuted,
};

export default function TrackSessionsScreen() {
  const { track } = useLocalSearchParams<{ track: string }>();
  const trackId = Number(track);
  const router = useRouter();
  const { t } = useTranslation();
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listSessionsByTrack(trackId).then((rows) => {
        if (!cancelled) setSessions(rows);
      });
      return () => {
        cancelled = true;
      };
    }, [trackId])
  );

  const totalLaps = sessions?.reduce((sum, session) => sum + session.lapCount, 0) ?? 0;

  return (
    <FlatList
      style={styles.container}
      data={sessions ?? []}
      keyExtractor={(session) => session.sessionUid}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{getTrackName(t, trackId)}</Text>
          {sessions && sessions.length > 0 ? (
            <Text style={styles.headerSubtitle}>
              {t('history.sessionsCount', { count: sessions.length })} · {t('history.lapsCount', { count: totalLaps })}
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={sessions !== null ? <Text style={styles.empty}>{t('history.empty')}</Text> : undefined}
      renderItem={({ item }) => (
        <SessionRow
          session={item}
          onPress={() => router.push({ pathname: '/session', params: { sessionUid: item.sessionUid } })}
        />
      )}
    />
  );
}

function SessionRow({ session, onPress }: { session: SessionSummary; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const category = getSessionCategory(session.sessionType);
  const iconColor = SESSION_ICON_COLOR[category] ?? colors.textMuted;

  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress}>
      <View style={[styles.iconBadge, { backgroundColor: iconColor }]}>
        <Ionicons name={getSessionCategoryIcon(session.sessionType) as IconName} size={20} color={colors.background} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{getSessionCategoryLabel(t, session.sessionType)}</Text>
        <Text style={styles.rowSubtitle}>
          {t('history.lapsCount', { count: session.lapCount })} · {formatDuration(session.durationMs / 1000)}
        </Text>
        <Text style={styles.rowDate}>
          {formatLongDate(session.date, i18n.language)}, <Text style={styles.rowTime}>{formatTime24h(session.date, i18n.language)}</Text>
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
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
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 18,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(238, 241, 246, 0.06)',
  },
  pressed: {
    opacity: 0.7,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 17,
    color: colors.text,
  },
  rowSubtitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 3,
  },
  rowDate: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
  },
  rowTime: {
    fontFamily: fonts.bodyMedium,
    color: colors.text,
  },
});
