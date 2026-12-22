import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listSessions, type SessionSummary } from '../../db/laps';
import { getSessionCategoryLabel } from '../../telemetry/sessionType';
import { getTrackName } from '../../telemetry/tracks';
import { colors, fonts } from '../../theme/colors';
import { floatingTabBarClearance } from '../../theme/layout';

export default function HistoryScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const insets = useSafeAreaInsets();

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      listSessions().then((rows) => {
        if (!cancelled) setSessions(rows);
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
      data={sessions ?? []}
      keyExtractor={(session) => session.sessionUid}
      ListHeaderComponent={<Text style={styles.largeTitle}>{t('nav.history')}</Text>}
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
  const { t } = useTranslation();

  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{getTrackName(t, session.track)}</Text>
        <Text style={styles.rowSubtitle}>
          {getSessionCategoryLabel(t, session.sessionType)} · {t('history.lapsCount', { count: session.lapCount })}
        </Text>
      </View>
      <Text style={styles.rowDate}>{new Date(session.date).toLocaleString()}</Text>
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
  rowDate: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.textMuted,
  },
});
