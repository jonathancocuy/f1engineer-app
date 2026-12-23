import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { formatGear } from '../../telemetry/format';
import { engineTempColor, rpmBarColor } from '../../telemetry/status';
import { colors, fonts } from '../../theme/colors';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const MAX_RPM = 13000; // typical F1 engine rev limit, just for the bar's scale

function Bar({ icon, label, fraction, color }: { icon: IoniconName; label: string; fraction: number; color: string }) {
  const pct = `${Math.max(0, Math.min(1, fraction)) * 100}%` as const;
  return (
    <View style={styles.section}>
      <View style={styles.barLabelRow}>
        <Ionicons name={icon} size={15} color={color} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: pct, backgroundColor: color }]} />
      </View>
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
      <View style={styles.heroCard}>
        <View style={styles.speedRow}>
          <Text style={styles.speedValue}>{Math.round(speed)}</Text>
          <Text style={styles.speedUnit}>{t('telemetry.kph')}</Text>
        </View>
        <View style={styles.gearRow}>
          <View style={styles.gearBadge}>
            <Text style={styles.gear}>{formatGear(gear)}</Text>
          </View>
          <View style={[styles.drsBadge, drs ? styles.drsBadgeActive : null]}>
            <Ionicons name="flash" size={13} color={drs ? '#fff' : colors.textMuted} />
            <Text style={[styles.drsValue, { color: drs ? '#fff' : colors.textMuted }]}>
              {t(drs ? 'telemetry.drsActive' : 'telemetry.drsInactive')}
            </Text>
          </View>
        </View>
      </View>

      <Bar icon="speedometer-outline" label={t('telemetry.rpm')} fraction={rpmFraction} color={rpmBarColor(rpmFraction)} />
      <Bar
        icon="flash-outline"
        label={t('telemetry.revLights')}
        fraction={revLightsPercent / 100}
        color={rpmBarColor(revLightsPercent / 100)}
      />
      <Bar icon="chevron-up-outline" label={t('telemetry.throttle')} fraction={throttle} color={colors.throttle} />
      <Bar icon="hand-left-outline" label={t('telemetry.brake')} fraction={brake} color={colors.brake} />

      <View style={styles.section}>
        <View style={styles.barLabelRow}>
          <Ionicons name="flame-outline" size={15} color={engineTempColor(engineTemperature)} />
          <Text style={styles.label}>{t('car.engineTemperature')}</Text>
        </View>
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
  heroCard: {
    backgroundColor: colors.card,
    borderRadius: 24,
    paddingVertical: 24,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: 'rgba(238, 241, 246, 0.06)',
  },
  speedRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  speedValue: {
    fontFamily: fonts.numeric,
    fontSize: 88,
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
    gap: 16,
    marginTop: 16,
  },
  gearBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gear: {
    fontFamily: fonts.numeric,
    fontSize: 32,
    color: colors.text,
    textAlign: 'center',
  },
  drsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  drsBadgeActive: {
    backgroundColor: colors.throttle,
  },
  drsValue: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
  },
  section: {
    marginBottom: 24,
  },
  barLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.textMuted,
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
