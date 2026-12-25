import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getSetting, setSetting } from '../../db/settings';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { formatGap } from '../../telemetry/format';
import { colors, fonts } from '../../theme/colors';

const GAP_MODES = ['interval', 'leader', 'both'] as const;
type GapMode = (typeof GAP_MODES)[number];
const GAP_MODE_SETTING_KEY = 'positionsGapMode';

function isGapMode(value: string | null): value is GapMode {
  return (GAP_MODES as readonly string[]).includes(value ?? '');
}

interface Row {
  carIndex: number;
  position: number;
  name: string;
  isPlayer: boolean;
  points?: number;
  numPitStops?: number;
  statusKey?: string;
  intervalMs?: number;
  gapToLeaderMs?: number;
}

/** 3 = finished, 4 = DNF, 5 = DSQ, 7 = retired — the only ones worth a label here. */
function statusKey(resultStatus: number): string | undefined {
  if (resultStatus === 4) return 'positions.status.dnf';
  if (resultStatus === 5) return 'positions.status.dsq';
  if (resultStatus === 7) return 'positions.status.retired';
  return undefined;
}

/**
 * `extraTopPadding`/`extraBottomPadding` let an embedding context (the live
 * screen's swipeable pager, which has no native header or tab bar clearance
 * of its own) add safe-area/tab-bar room on top of this panel's own padding.
 * The standalone route (positions.tsx) leaves both at their 0 default, since
 * a pushed stack screen's native header already reserves the top inset.
 */
export function PositionsPanel({
  extraTopPadding = 0,
  extraBottomPadding = 0,
  active = true,
}: {
  extraTopPadding?: number;
  extraBottomPadding?: number;
  active?: boolean;
}) {
  const state = useLiveSnapshot(active);
  const { t } = useTranslation();
  const { participants, livePositions, finalClassification, playerCarIndex } = state;
  const [gapMode, setGapMode] = useState<GapMode>('both');

  useEffect(() => {
    getSetting(GAP_MODE_SETTING_KEY).then((value) => {
      if (isGapMode(value)) setGapMode(value);
    });
  }, []);

  const chooseGapMode = (mode: GapMode) => {
    setGapMode(mode);
    setSetting(GAP_MODE_SETTING_KEY, mode);
  };

  const nameFor = (carIndex: number): string => {
    const name = participants?.[carIndex]?.name;
    return name && name.length > 0 ? name : t('positions.car', { number: carIndex + 1 });
  };

  const isFinal = finalClassification !== null && finalClassification.some((entry) => entry.position > 0);

  const rows: Row[] = useMemo(() => {
    if (isFinal && finalClassification) {
      return finalClassification
        .map((entry, carIndex) => ({ entry, carIndex }))
        .filter(({ entry }) => entry.position > 0)
        .sort((a, b) => a.entry.position - b.entry.position)
        .map(({ entry, carIndex }) => ({
          carIndex,
          position: entry.position,
          name: nameFor(carIndex),
          isPlayer: carIndex === playerCarIndex,
          points: entry.points,
          numPitStops: entry.numPitStops,
          statusKey: statusKey(entry.resultStatus),
        }));
    }
    if (!livePositions) return [];
    return livePositions
      .map((entry, carIndex) => ({ entry, carIndex }))
      .filter(({ entry }) => entry.position > 0)
      .sort((a, b) => a.entry.position - b.entry.position)
      .map(({ entry, carIndex }) => ({
        carIndex,
        position: entry.position,
        name: nameFor(carIndex),
        isPlayer: carIndex === playerCarIndex,
        intervalMs: entry.intervalMs,
        gapToLeaderMs: entry.gapToLeaderMs,
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFinal, finalClassification, livePositions, participants, playerCarIndex]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: 24 + extraTopPadding, paddingBottom: 24 + extraBottomPadding }]}
    >
      <View style={styles.titleRow}>
        <View style={styles.titleIconBadge}>
          <Ionicons name={isFinal ? 'trophy-outline' : 'podium-outline'} size={16} color={colors.bestLap} />
        </View>
        <Text style={styles.title}>{t(isFinal ? 'positions.finalClassification' : 'positions.livePositions')}</Text>
      </View>

      {!isFinal ? (
        <View style={styles.segmented}>
          {GAP_MODES.map((mode) => (
            <Pressable
              key={mode}
              onPress={() => chooseGapMode(mode)}
              style={[styles.segment, gapMode === mode && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, gapMode === mode && styles.segmentTextActive]}>
                {t(`positions.gapMode.${mode}`)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {rows.length === 0 ? (
        <Text style={styles.waiting}>{t('positions.waiting')}</Text>
      ) : (
        <View style={styles.list}>
          {rows.map((row) => (
            <View key={row.carIndex} style={[styles.row, row.isPlayer && styles.rowPlayer]}>
              <View style={[styles.positionBadge, row.isPlayer && styles.positionBadgePlayer]}>
                <Text style={[styles.position, row.isPlayer && styles.positionTextPlayer]}>{row.position}</Text>
              </View>
              <Text style={[styles.name, row.isPlayer && styles.textPlayer]} numberOfLines={1}>
                {row.name}
              </Text>
              {row.statusKey ? <Text style={styles.status}>{t(row.statusKey)}</Text> : null}
              {isFinal ? (
                <View style={styles.finalInfo}>
                  <Text style={styles.finalInfoValue}>{row.points} pts</Text>
                  <Text style={styles.finalInfoLabel}>
                    {row.numPitStops} {t('positions.pitStops')}
                  </Text>
                </View>
              ) : (
                <View style={styles.liveInfo}>
                  {gapMode !== 'leader' ? (
                    <View style={styles.liveInfoCol}>
                      <Text style={styles.liveInfoValue}>{formatGap(row.intervalMs ?? 0) || '—'}</Text>
                      <Text style={styles.liveInfoLabel}>{t('positions.interval')}</Text>
                    </View>
                  ) : null}
                  {gapMode !== 'interval' ? (
                    <View style={styles.liveInfoCol}>
                      <Text style={styles.liveInfoValue}>{formatGap(row.gapToLeaderMs ?? 0) || '—'}</Text>
                      <Text style={styles.liveInfoLabel}>{t('positions.gap')}</Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  titleIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.text,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: 3,
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  segment: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  segmentActive: {
    backgroundColor: '#ffffff1a',
  },
  segmentText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.textMuted,
  },
  segmentTextActive: {
    color: colors.text,
  },
  waiting: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
  list: {
    backgroundColor: colors.card,
    borderRadius: 14,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ffffff14',
  },
  rowPlayer: {
    backgroundColor: '#ffffff0f',
  },
  positionBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionBadgePlayer: {
    backgroundColor: colors.deltaGaining,
  },
  position: {
    fontFamily: fonts.numeric,
    fontSize: 14,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  positionTextPlayer: {
    color: colors.background,
  },
  name: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.text,
    flex: 1,
  },
  textPlayer: {
    color: colors.deltaGaining,
  },
  status: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.deltaLosing,
  },
  finalInfo: {
    alignItems: 'flex-end',
  },
  finalInfoValue: {
    fontFamily: fonts.numeric,
    fontSize: 15,
    color: colors.text,
  },
  finalInfoLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  liveInfo: {
    flexDirection: 'row',
    gap: 16,
  },
  liveInfoCol: {
    alignItems: 'flex-end',
    minWidth: 64,
  },
  liveInfoValue: {
    fontFamily: fonts.numeric,
    fontSize: 15,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  liveInfoLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
});
