import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatLapTime, formatSectorTime } from '../telemetry/format';
import type { SectorCategory, SessionLapSummary } from '../telemetry/types';
import { colors, fonts } from '../theme/colors';

interface SessionLapListProps {
  laps: SessionLapSummary[];
}

const SECTOR_COLOR: Record<SectorCategory, string> = {
  best: colors.bestLap,
  good: colors.deltaGaining,
  bad: colors.deltaLosing,
};

// Fixed table size: the pinned best lap's row, plus a scrollable area sized
// to exactly this many rows — one more lap and the rest needs a scroll,
// without the table itself growing.
const VISIBLE_SCROLL_ROWS = 3;
const ROW_HEIGHT = 38;

function LapRow({ lap }: { lap: SessionLapSummary }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.lapNumber, styles.lapCell]}>{lap.lapNumber}</Text>
      {lap.sectorsMs.map((sectorMs, i) => (
        <Text key={i} style={[styles.sectorTime, styles.sectorCell, { color: SECTOR_COLOR[lap.sectorCategories[i]] }]}>
          {formatSectorTime(sectorMs)}
        </Text>
      ))}
      <View style={styles.timeCell}>
        {!lap.valid ? <Ionicons name="alert-circle" size={14} color={colors.brake} style={styles.invalidIcon} /> : null}
        <Text style={[styles.time, !lap.valid && styles.invalid]}>{formatLapTime(lap.timeMs)}</Text>
      </View>
    </View>
  );
}

/** This session's completed laps so far: the best valid lap pinned on top, the rest below (most recent first), with sectors colored like the game (purple/green/red). */
export function SessionLapList({ laps }: SessionLapListProps) {
  const { t } = useTranslation();

  if (laps.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.empty}>{t('live.noSessionLaps')}</Text>
      </View>
    );
  }

  const validLaps = laps.filter((lap) => lap.valid);
  const best = validLaps.length > 0 ? validLaps.reduce((a, b) => (b.timeMs < a.timeMs ? b : a)) : null;
  const rest = best ? laps.filter((lap) => lap.lapNumber !== best.lapNumber) : laps;

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Text style={[styles.headerCell, styles.lapCell]}>{t('live.lapHeader')}</Text>
        <Text style={[styles.headerCell, styles.sectorCell]}>S1</Text>
        <Text style={[styles.headerCell, styles.sectorCell]}>S2</Text>
        <Text style={[styles.headerCell, styles.sectorCell]}>S3</Text>
        <Text style={[styles.headerCell, styles.timeCell]}>{t('live.lapTimeHeader')}</Text>
      </View>
      {best ? (
        <View style={styles.pinnedRow}>
          <LapRow lap={best} />
        </View>
      ) : null}
      <ScrollView style={{ height: ROW_HEIGHT * VISIBLE_SCROLL_ROWS }}>
        {rest.map((lap) => (
          <LapRow key={lap.lapNumber} lap={lap} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(19, 23, 31, 0.9)',
    borderRadius: 16,
    padding: 10,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  pinnedRow: {
    borderRadius: 10,
    backgroundColor: 'rgba(168, 85, 247, 0.12)',
    paddingHorizontal: 4,
  },
  lapCell: {
    width: 36,
  },
  sectorCell: {
    flex: 1,
    textAlign: 'center',
  },
  timeCell: {
    width: 92,
    textAlign: 'right',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  invalidIcon: {
    marginBottom: -1,
  },
  headerCell: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  lapNumber: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.text,
  },
  sectorTime: {
    fontFamily: fonts.numeric,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  time: {
    fontFamily: fonts.numeric,
    fontSize: 16,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  invalid: {
    color: colors.brake,
  },
});
