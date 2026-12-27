import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { formatGear } from '../../telemetry/format';
import { engineTempColor } from '../../telemetry/status';
import { colors, fonts } from '../../theme/colors';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const MAX_RPM = 13000; // typical F1 engine rev limit, just for the gauge's scale
const MAX_SPEED_KPH = 340; // top speed on a typical F1 track, just for the gauge's scale
const LED_COUNT = 15; // segments in the rev-lights strip, like the real steering wheel's
const GAUGE_SIZE = 200;
const GAUGE_STROKE = 16;
// The gauge draws a 270° arc with a 90° gap centered at the bottom, like a
// classic speedometer; rotating the whole stroke-dasharray pattern by 135°
// moves its start (normally 3 o'clock) to where that arc should begin.
const GAUGE_ARC_FRACTION = 0.75;
const GAUGE_ROTATION = 135;

function speedGaugeColor(fraction: number): string {
  if (fraction < 0.55) return colors.throttle;
  if (fraction < 0.8) return colors.worsening;
  return colors.brake;
}

function SpeedGauge({ speed, gear }: { speed: number; gear: number }) {
  const { t } = useTranslation();
  const radius = (GAUGE_SIZE - GAUGE_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * GAUGE_ARC_FRACTION;
  const fraction = Math.max(0, Math.min(1, speed / MAX_SPEED_KPH));

  return (
    <View style={styles.gaugeWrap}>
      <Svg width={GAUGE_SIZE} height={GAUGE_SIZE} viewBox={`0 0 ${GAUGE_SIZE} ${GAUGE_SIZE}`}>
        <G rotation={GAUGE_ROTATION} origin={`${GAUGE_SIZE / 2}, ${GAUGE_SIZE / 2}`}>
          <Circle
            cx={GAUGE_SIZE / 2}
            cy={GAUGE_SIZE / 2}
            r={radius}
            stroke={colors.card}
            strokeWidth={GAUGE_STROKE}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
            fill="none"
          />
          <Circle
            cx={GAUGE_SIZE / 2}
            cy={GAUGE_SIZE / 2}
            r={radius}
            stroke={speedGaugeColor(fraction)}
            strokeWidth={GAUGE_STROKE}
            strokeDasharray={`${arcLength * fraction} ${circumference}`}
            strokeLinecap="round"
            fill="none"
          />
        </G>
      </Svg>
      <View style={styles.gaugeCenter} pointerEvents="none">
        <Text style={styles.gaugeSpeed}>{Math.round(speed)}</Text>
        <Text style={styles.gaugeUnit}>{t('telemetry.kph')}</Text>
        <View style={styles.gaugeGearBadge}>
          <Text style={styles.gaugeGearText}>{formatGear(gear)}</Text>
        </View>
      </View>
    </View>
  );
}

function RevLightStrip({ percent }: { percent: number }) {
  const lit = Math.round((Math.max(0, Math.min(100, percent)) / 100) * LED_COUNT);
  return (
    <View style={styles.ledRow}>
      {Array.from({ length: LED_COUNT }).map((_, i) => {
        const color = i < 6 ? colors.throttle : i < 11 ? colors.worsening : colors.brake;
        return <View key={i} style={[styles.led, i < lit ? { backgroundColor: color } : null]} />;
      })}
    </View>
  );
}

function RpmBar({ fraction }: { fraction: number }) {
  const pct = `${Math.max(0, Math.min(1, fraction)) * 100}%` as const;
  return (
    <View style={styles.rpmTrack}>
      <View style={[styles.rpmZone, styles.rpmZoneGreen]} />
      <View style={[styles.rpmZone, styles.rpmZoneAmber]} />
      <View style={[styles.rpmZone, styles.rpmZoneRed]} />
      <View style={[styles.rpmMask, { left: pct }]} />
    </View>
  );
}

function PedalBar({ icon, label, fraction, color }: { icon: IoniconName; label: string; fraction: number; color: string }) {
  const pct = `${Math.max(0, Math.min(1, fraction)) * 100}%` as const;
  return (
    <View style={styles.pedalCol}>
      <Text style={[styles.pedalPct, { color }]}>{Math.round(fraction * 100)}%</Text>
      <View style={styles.pedalTrack}>
        <View style={[styles.pedalFill, { height: pct, backgroundColor: color }]} />
      </View>
      <View style={styles.pedalLabelRow}>
        <Ionicons name={icon} size={13} color={color} />
        <Text style={styles.pedalLabel}>{label}</Text>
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
      <View style={styles.topRow}>
        <SpeedGauge speed={speed} gear={gear} />
        <View style={styles.sideColumn}>
          <View style={[styles.drsBadge, drs ? styles.drsBadgeActive : null]}>
            <Ionicons name="flash" size={16} color={drs ? '#fff' : colors.textMuted} />
            <Text style={[styles.drsValue, { color: drs ? '#fff' : colors.textMuted }]}>
              {t(drs ? 'telemetry.drsActive' : 'telemetry.drsInactive')}
            </Text>
          </View>
          <View style={styles.tempChip}>
            <Ionicons name="flame" size={16} color={engineTempColor(engineTemperature)} />
            <Text style={[styles.tempValue, { color: engineTempColor(engineTemperature) }]}>{engineTemperature}°C</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('telemetry.revLights')}</Text>
        <RevLightStrip percent={revLightsPercent} />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('telemetry.rpm')}</Text>
        <RpmBar fraction={rpmFraction} />
      </View>

      <View style={styles.pedalsRow}>
        <PedalBar icon="chevron-up-outline" label={t('telemetry.throttle')} fraction={throttle} color={colors.throttle} />
        <PedalBar icon="hand-left-outline" label={t('telemetry.brake')} fraction={brake} color={colors.brake} />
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    marginBottom: 32,
  },
  gaugeWrap: {
    width: GAUGE_SIZE,
    height: GAUGE_SIZE,
  },
  gaugeCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gaugeSpeed: {
    fontFamily: fonts.numeric,
    fontSize: 56,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  gaugeUnit: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
    marginTop: -4,
  },
  gaugeGearBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  gaugeGearText: {
    fontFamily: fonts.numeric,
    fontSize: 20,
    color: colors.text,
  },
  sideColumn: {
    gap: 12,
  },
  drsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
  },
  drsBadgeActive: {
    backgroundColor: colors.throttle,
  },
  drsValue: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
  },
  tempChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
  },
  tempValue: {
    fontFamily: fonts.numeric,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  ledRow: {
    flexDirection: 'row',
    gap: 4,
  },
  led: {
    flex: 1,
    height: 24,
    borderRadius: 5,
    backgroundColor: 'rgba(238, 241, 246, 0.06)',
  },
  rpmTrack: {
    height: 18,
    borderRadius: 9,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  rpmZone: {
    height: '100%',
  },
  rpmZoneGreen: {
    width: '55%',
    backgroundColor: colors.throttle,
  },
  rpmZoneAmber: {
    width: '25%',
    backgroundColor: colors.worsening,
  },
  rpmZoneRed: {
    width: '20%',
    backgroundColor: colors.brake,
  },
  rpmMask: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    backgroundColor: colors.card,
  },
  pedalsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
    marginTop: 8,
  },
  pedalCol: {
    alignItems: 'center',
  },
  pedalPct: {
    fontFamily: fonts.numeric,
    fontSize: 16,
    marginBottom: 8,
    fontVariant: ['tabular-nums'],
  },
  pedalTrack: {
    width: 56,
    height: 140,
    borderRadius: 18,
    backgroundColor: colors.card,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  pedalFill: {
    width: '100%',
  },
  pedalLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  pedalLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
});
