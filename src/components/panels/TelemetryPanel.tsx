import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { formatGear } from '../../telemetry/format';
import { engineTempColor, rpmBarColor } from '../../telemetry/status';
import { colors, fonts } from '../../theme/colors';

const MAX_RPM = 13000; // typical F1 engine rev limit, just for the bar's scale

function Bar({ fraction, color }: { fraction: number; color: string }) {
  const pct = `${Math.max(0, Math.min(1, fraction)) * 100}%` as const;
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: pct, backgroundColor: color }]} />
    </View>
  );
}

/**
 * `extraTopPadding`/`extraBottomPadding` let an embedding context (the live
 * screen's swipeable pager, which has no native header or tab bar clearance
 * of its own) add safe-area/tab-bar room on top of this panel's own padding.
 * The standalone route (telemetry.tsx) leaves both at their 0 default, since
 * a pushed stack screen's native header already reserves the top inset.
 */
export function TelemetryPanel({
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
  const { speed, gear, engineRpm, throttle, brake, engineTemperature, drs, revLightsPercent } = state.telemetry;
  const rpmFraction = engineRpm / MAX_RPM;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: 24 + extraTopPadding, paddingBottom: 24 + extraBottomPadding }]}
    >
      <View style={styles.speedRow}>
        <Text style={styles.speedValue}>{Math.round(speed)}</Text>
        <Text style={styles.speedUnit}>{t('telemetry.kph')}</Text>
      </View>
      <View style={styles.gearRow}>
        <Text style={styles.gear}>{formatGear(gear)}</Text>
        <View style={styles.drsBadge}>
          <Text style={styles.drsLabel}>{t('telemetry.drs')}</Text>
          <Text style={[styles.drsValue, { color: drs ? colors.deltaGaining : colors.textMuted }]}>
            {t(drs ? 'telemetry.drsActive' : 'telemetry.drsInactive')}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('telemetry.rpm')}</Text>
        <Bar fraction={rpmFraction} color={rpmBarColor(rpmFraction)} />
      </View>
      <View style={styles.section}>
        <Text style={styles.label}>{t('telemetry.revLights')}</Text>
        <Bar fraction={revLightsPercent / 100} color={rpmBarColor(revLightsPercent / 100)} />
      </View>
      <View style={styles.section}>
        <Text style={styles.label}>{t('telemetry.throttle')}</Text>
        <Bar fraction={throttle} color={colors.throttle} />
      </View>
      <View style={styles.section}>
        <Text style={styles.label}>{t('telemetry.brake')}</Text>
        <Bar fraction={brake} color={colors.brake} />
      </View>
      <View style={styles.section}>
        <Text style={styles.label}>{t('car.engineTemperature')}</Text>
        <Text style={[styles.tempValue, { color: engineTempColor(engineTemperature) }]}>{engineTemperature}°C</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 24,
  },
  speedRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 24,
  },
  speedValue: {
    fontFamily: fonts.numeric,
    fontSize: 84,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  speedUnit: {
    fontFamily: fonts.body,
    fontSize: 22,
    color: colors.textMuted,
    marginLeft: 8,
  },
  gearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    marginBottom: 32,
  },
  gear: {
    fontFamily: fonts.numeric,
    fontSize: 40,
    color: colors.textMuted,
    textAlign: 'center',
  },
  drsBadge: {
    alignItems: 'center',
  },
  drsLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  drsValue: {
    fontFamily: fonts.bodyMedium,
    fontSize: 18,
    marginTop: 2,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textMuted,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  barTrack: {
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 9,
  },
  tempValue: {
    fontFamily: fonts.numeric,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
  },
});
