import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { tyrePressureColor } from '../../telemetry/status';
import { colors, fonts, severityColor } from '../../theme/colors';
import { StatRow, StatSection } from '../StatSection';

function compoundLabel(t: TFunction, compound: number): string {
  return t(`tyres.compound.${compound}`, { defaultValue: t('tyres.compound.unknown', { compound }) });
}

function emptyRow(text: string) {
  return (
    <View style={styles.emptyRow}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

/** See TelemetryPanel for why these default to 0 and who passes a non-zero value. */
export function SetupPanel({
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
  const { carSetup, tyreSets, tyreStints } = state;

  if (!carSetup) {
    return (
      <View style={[styles.container, { paddingTop: extraTopPadding }]}>
        <Text style={styles.waiting}>{t('setup.waiting')}</Text>
      </View>
    );
  }

  const shownTyreSets = tyreSets.filter((set) => set.available || set.fitted);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingTop: extraTopPadding, paddingBottom: 32 + extraBottomPadding }}>
      <StatSection title={t('setup.sectionAero')} icon="layers-outline" accentColor={colors.cold}>
        <StatRow label={t('setup.frontWing')} value={String(carSetup.frontWing)} />
        <StatRow label={t('setup.rearWing')} value={String(carSetup.rearWing)} last />
      </StatSection>

      <StatSection title={t('setup.sectionDifferential')} icon="sync-outline" accentColor={colors.worsening}>
        <StatRow label={t('setup.onThrottle')} value={`${carSetup.onThrottle}%`} />
        <StatRow label={t('setup.offThrottle')} value={`${carSetup.offThrottle}%`} last />
      </StatSection>

      <StatSection title={t('setup.sectionSuspension')} icon="pulse-outline" accentColor={colors.throttle}>
        <StatRow label={t('setup.frontCamber')} value={`${carSetup.frontCamber.toFixed(2)}°`} />
        <StatRow label={t('setup.rearCamber')} value={`${carSetup.rearCamber.toFixed(2)}°`} />
        <StatRow label={t('setup.frontToe')} value={`${carSetup.frontToe.toFixed(2)}°`} />
        <StatRow label={t('setup.rearToe')} value={`${carSetup.rearToe.toFixed(2)}°`} />
        <StatRow label={t('setup.frontSuspension')} value={String(carSetup.frontSuspension)} />
        <StatRow label={t('setup.rearSuspension')} value={String(carSetup.rearSuspension)} />
        <StatRow label={t('setup.frontAntiRollBar')} value={String(carSetup.frontAntiRollBar)} />
        <StatRow label={t('setup.rearAntiRollBar')} value={String(carSetup.rearAntiRollBar)} />
        <StatRow label={t('setup.frontRideHeight')} value={String(carSetup.frontSuspensionHeight)} />
        <StatRow label={t('setup.rearRideHeight')} value={String(carSetup.rearSuspensionHeight)} last />
      </StatSection>

      <StatSection title={t('setup.sectionBrakes')} icon="disc-outline" accentColor={colors.brake}>
        <StatRow label={t('setup.brakePressure')} value={`${carSetup.brakePressure}%`} />
        <StatRow label={t('setup.brakeBias')} value={`${carSetup.brakeBias}%`} />
        <StatRow label={t('setup.engineBraking')} value={`${carSetup.engineBraking}%`} last />
      </StatSection>

      <StatSection title={t('setup.sectionTyrePressure')} icon="speedometer-outline" accentColor={colors.cold}>
        <StatRow
          label={t('tyres.wheel.rl')}
          value={`${carSetup.tyresPressure[0].toFixed(1)} psi`}
          valueColor={tyrePressureColor(carSetup.tyresPressure[0])}
        />
        <StatRow
          label={t('tyres.wheel.rr')}
          value={`${carSetup.tyresPressure[1].toFixed(1)} psi`}
          valueColor={tyrePressureColor(carSetup.tyresPressure[1])}
        />
        <StatRow
          label={t('tyres.wheel.fl')}
          value={`${carSetup.tyresPressure[2].toFixed(1)} psi`}
          valueColor={tyrePressureColor(carSetup.tyresPressure[2])}
        />
        <StatRow
          label={t('tyres.wheel.fr')}
          value={`${carSetup.tyresPressure[3].toFixed(1)} psi`}
          valueColor={tyrePressureColor(carSetup.tyresPressure[3])}
          last
        />
      </StatSection>

      <StatSection title={t('setup.sectionFuel')} icon="water-outline" accentColor={colors.cold}>
        <StatRow label={t('setup.ballast')} value={`${carSetup.ballast} kg`} />
        <StatRow label={t('setup.fuelLoad')} value={`${carSetup.fuelLoad.toFixed(1)} kg`} last />
      </StatSection>

      <StatSection title={t('setup.sectionTyreSets')} icon="albums-outline" accentColor={colors.bestLap}>
        {shownTyreSets.length === 0
          ? emptyRow(t('setup.noTyreSets'))
          : shownTyreSets.map((set, index) => (
              <StatRow
                key={index}
                label={`${compoundLabel(t, set.visualCompound)}${set.fitted ? ` · ${t('setup.fitted')}` : ''}`}
                value={`${t('setup.wear')} ${set.wear}%`}
                valueColor={severityColor(set.wear)}
                last={index === shownTyreSets.length - 1}
              />
            ))}
      </StatSection>

      <StatSection title={t('setup.sectionStints')} icon="timer-outline" accentColor={colors.worsening}>
        {tyreStints.length === 0
          ? emptyRow(t('setup.noStints'))
          : tyreStints.map((stint, index) => (
              <StatRow
                key={index}
                label={t('setup.stint', { number: index + 1 })}
                value={`${compoundLabel(t, stint.visualCompound)} · ${t('setup.stintEndedLap', { lap: stint.endLap })}`}
                last={index === tyreStints.length - 1}
              />
            ))}
      </StatSection>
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
  emptyRow: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
});
