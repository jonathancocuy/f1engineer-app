import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import type { LiveSample } from '../telemetry/analysis';
import { colors, fonts } from '../theme/colors';

interface LiveDeltaProps {
  currentSamples: LiveSample[];
  hasBestLap: boolean;
  lapInProgress: boolean;
}

function formatDelta(deltaMs: number): string {
  const seconds = Math.abs(deltaMs) / 1000;
  const sign = deltaMs < 0 ? '-' : '+';
  return `${sign}${seconds.toFixed(3)}`;
}

export function LiveDelta({ currentSamples, hasBestLap, lapInProgress }: LiveDeltaProps) {
  const { t } = useTranslation();
  const lastSample = currentSamples[currentSamples.length - 1];
  const deltaMs = lastSample?.deltaMs ?? null;

  // No timed lap in progress (garage, pits, stopped on the grid): nothing to
  // show at all, rather than a message that may not even be true (e.g. "first
  // lap on this track" while sitting in the garage with laps already on record).
  if (!lapInProgress) return null;

  if (!hasBestLap) {
    return (
      <View style={styles.container}>
        <Text style={styles.message}>{t('live.noBestLap')}</Text>
      </View>
    );
  }

  if (deltaMs === null) return null;

  return (
    <View style={styles.container}>
      <Text style={[styles.delta, { color: deltaMs < 0 ? colors.deltaGaining : colors.deltaLosing }]}>
        {formatDelta(deltaMs)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(19, 23, 31, 0.85)',
  },
  delta: {
    fontFamily: fonts.numeric,
    fontSize: 44,
    lineHeight: 52,
    fontVariant: ['tabular-nums'],
  },
  message: {
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 22,
    color: colors.textMuted,
  },
});
