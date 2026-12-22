import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLiveSnapshot } from '../../state/telemetryStore';
import type { WheelValues } from '../../telemetry/packets';
import { brakeTempColor, tyrePressureColor, tyreTempColor } from '../../telemetry/status';
import { getTyreCompoundName } from '../../telemetry/tyreCompounds';
import { colors, fonts, severityColor } from '../../theme/colors';
import { CarDiagram } from '../CarDiagram';

// The game's own wheel order is [RL, RR, FL, FR]; laid out here to match a car
// seen from above (front wheels on top).
const GRID_ORDER: { index: number; labelKey: string }[] = [
  { index: 2, labelKey: 'tyres.wheel.fl' },
  { index: 3, labelKey: 'tyres.wheel.fr' },
  { index: 0, labelKey: 'tyres.wheel.rl' },
  { index: 1, labelKey: 'tyres.wheel.rr' },
];

function WheelCard({
  label,
  pressure,
  surfaceTemp,
  innerTemp,
  brakeTemp,
  brakeDamage,
  wear,
  damage,
  blisters,
  t,
}: {
  label: string;
  pressure: number;
  surfaceTemp: number;
  innerTemp: number;
  brakeTemp: number;
  brakeDamage: number;
  wear: number;
  damage: number;
  blisters: number;
  t: (key: string) => string;
}) {
  return (
    <View style={styles.wheelCard}>
      <Text style={styles.wheelLabel}>{label}</Text>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.pressure')}</Text>
        <Text style={[styles.wheelRowValue, { color: tyrePressureColor(pressure) }]}>{pressure.toFixed(1)} psi</Text>
      </View>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.surfaceTemp')}</Text>
        <Text style={[styles.wheelRowValue, { color: tyreTempColor(surfaceTemp) }]}>{surfaceTemp}°C</Text>
      </View>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.innerTemp')}</Text>
        <Text style={[styles.wheelRowValue, { color: tyreTempColor(innerTemp) }]}>{innerTemp}°C</Text>
      </View>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.brakeTemp')}</Text>
        <Text style={[styles.wheelRowValue, { color: brakeTempColor(brakeTemp) }]}>{brakeTemp}°C</Text>
      </View>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.brakeDamage')}</Text>
        <Text style={[styles.wheelRowValue, { color: severityColor(brakeDamage) }]}>{brakeDamage}%</Text>
      </View>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.wear')}</Text>
        <Text style={[styles.wheelRowValue, { color: severityColor(wear) }]}>{wear.toFixed(0)}%</Text>
      </View>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.damage')}</Text>
        <Text style={[styles.wheelRowValue, { color: severityColor(damage) }]}>{damage}%</Text>
      </View>
      <View style={styles.wheelRow}>
        <Text style={styles.wheelRowLabel}>{t('tyres.blisters')}</Text>
        <Text style={[styles.wheelRowValue, { color: severityColor(blisters) }]}>{blisters}%</Text>
      </View>
    </View>
  );
}

const ZERO_WHEELS: WheelValues = [0, 0, 0, 0];

/** See TelemetryPanel for why these default to 0 and who passes a non-zero value. */
export function TyresPanel({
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
  const { carStatus, carDamage, telemetry } = state;

  if (!carStatus) {
    return (
      <View style={[styles.container, { paddingTop: extraTopPadding }]}>
        <Text style={styles.waiting}>{t('live.waitingForTelemetry')}</Text>
      </View>
    );
  }

  const wear = carDamage?.tyresWear ?? ZERO_WHEELS;
  const damage = carDamage?.tyresDamage ?? ZERO_WHEELS;
  const brakesDamage = carDamage?.brakesDamage ?? ZERO_WHEELS;
  const blisters = carDamage?.tyresBlisters ?? ZERO_WHEELS;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: 16 + extraTopPadding, paddingBottom: 16 + extraBottomPadding, paddingHorizontal: 16 }}
    >
      <CarDiagram
        frontLeftWingDamage={carDamage?.frontLeftWingDamage ?? 0}
        frontRightWingDamage={carDamage?.frontRightWingDamage ?? 0}
        rearWingDamage={carDamage?.rearWingDamage ?? 0}
        floorDamage={carDamage?.floorDamage ?? 0}
        diffuserDamage={carDamage?.diffuserDamage ?? 0}
        sidepodDamage={carDamage?.sidepodDamage ?? 0}
        gearBoxDamage={carDamage?.gearBoxDamage ?? 0}
        engineDamage={carDamage?.engineDamage ?? 0}
        tyresWear={wear}
        tyresDamage={damage}
      />

      <View style={styles.header}>
        <Text style={styles.headerLabel}>{t('tyres.compoundLabel')}</Text>
        <Text style={styles.headerValue}>{getTyreCompoundName(t, carStatus.visualTyreCompound)}</Text>
        <Text style={styles.headerSub}>{t('tyres.ageLabel', { laps: carStatus.tyresAgeLaps })}</Text>
      </View>
      <View style={styles.grid}>
        {GRID_ORDER.map(({ index, labelKey }) => (
          <WheelCard
            key={labelKey}
            label={t(labelKey)}
            pressure={telemetry.tyresPressure[index]}
            surfaceTemp={telemetry.tyresSurfaceTemperature[index]}
            innerTemp={telemetry.tyresInnerTemperature[index]}
            brakeTemp={telemetry.brakesTemperature[index]}
            brakeDamage={brakesDamage[index]}
            wear={wear[index]}
            damage={damage[index]}
            blisters={blisters[index]}
            t={t}
          />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  waiting: {
    flex: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 17,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  headerLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  headerValue: {
    fontFamily: fonts.heading,
    fontSize: 26,
    color: colors.text,
    marginTop: 2,
  },
  headerSub: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  wheelCard: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
  },
  wheelLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 18,
    color: colors.text,
    marginBottom: 8,
  },
  wheelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  wheelRowLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
  wheelRowValue: {
    fontFamily: fonts.numeric,
    fontSize: 17,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
