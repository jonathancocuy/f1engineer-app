import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { engineTempColor, ersEnergyColor, fiaFlagColor, fuelLapsColor } from '../../telemetry/status';
import { colors, fonts, severityColor } from '../../theme/colors';
import { StatRow, StatSection } from '../StatSection';

function enumLabel(t: TFunction, prefix: string, value: number): string {
  return t(`car.${prefix}.${value}`, { defaultValue: String(value) });
}

function yesNo(t: TFunction, value: boolean): string {
  return t(value ? 'car.yes' : 'car.no');
}

/** See TelemetryPanel for why these default to 0 and who passes a non-zero value. */
export function CarPanel({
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
  const { carStatus, carDamage, telemetry, carTelemetry2 } = state;

  if (!carStatus) {
    return (
      <View style={[styles.container, { paddingTop: extraTopPadding }]}>
        <Text style={styles.waiting}>{t('live.waitingForTelemetry')}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingTop: extraTopPadding, paddingBottom: 32 + extraBottomPadding }}>
      <StatSection title={t('car.sectionFuel')} icon="water-outline" accentColor={colors.cold}>
        <StatRow label={t('car.fuelInTank')} value={`${carStatus.fuelInTank.toFixed(1)} kg`} />
        <StatRow
          label={t('car.fuelRemainingLaps')}
          value={carStatus.fuelRemainingLaps.toFixed(1)}
          valueColor={fuelLapsColor(carStatus.fuelRemainingLaps)}
        />
        <StatRow label={t('car.fuelMixLabel')} value={enumLabel(t, 'fuelMix', carStatus.fuelMix)} last />
      </StatSection>

      <StatSection title={t('car.sectionEngine')} icon="flame-outline" accentColor={colors.worsening}>
        <StatRow
          label={t('car.engineTemperature')}
          value={`${telemetry.engineTemperature} °C`}
          valueColor={engineTempColor(telemetry.engineTemperature)}
        />
        <StatRow label={t('car.enginePowerIce')} value={`${Math.round(carStatus.enginePowerIce / 1000)} kW`} />
        <StatRow label={t('car.enginePowerMguk')} value={`${Math.round(carStatus.enginePowerMguk / 1000)} kW`} />
        <StatRow label={t('car.maxRpm')} value={String(carStatus.maxRpm)} last />
      </StatSection>

      <StatSection title={t('car.sectionErs')} icon="battery-charging-outline" accentColor={colors.throttle}>
        <StatRow
          label={t('car.ersStoreEnergy')}
          value={`${Math.round(carStatus.ersStoreEnergy / 1000)} kJ`}
          valueColor={ersEnergyColor(carStatus.ersStoreEnergy)}
        />
        <StatRow label={t('car.ersDeployMode')} value={enumLabel(t, 'ersMode', carStatus.ersDeployMode)} />
        <StatRow label={t('car.ersHarvestedMguk')} value={`${Math.round(carStatus.ersHarvestedThisLapMguk / 1000)} kJ`} />
        <StatRow label={t('car.ersHarvestedMguh')} value={`${Math.round(carStatus.ersHarvestedThisLapMguh / 1000)} kJ`} />
        <StatRow label={t('car.ersDeployedThisLap')} value={`${Math.round(carStatus.ersDeployedThisLap / 1000)} kJ`} last />
      </StatSection>

      {carTelemetry2 ? (
        <StatSection title={t('car.sectionAeroOvertake')} icon="flash-outline" accentColor={colors.bestLap}>
          <StatRow
            label={t('car.activeAero')}
            value={carTelemetry2.activeAeroAvailable ? t('car.ready') : t('car.notAvailable')}
          />
          <StatRow
            label={t('car.overtake')}
            value={
              !carTelemetry2.overtakeAvailable
                ? t('car.notAvailable')
                : carTelemetry2.overtakeActive
                  ? t('car.overtakeActive')
                  : t('car.overtakeReady')
            }
            valueColor={carTelemetry2.overtakeActive ? colors.deltaGaining : undefined}
            last
          />
        </StatSection>
      ) : null}

      <StatSection title={t('car.sectionAssists')} icon="options-outline" accentColor={colors.cold}>
        <StatRow label={t('car.tractionControlLabel')} value={enumLabel(t, 'tractionControl', carStatus.tractionControl)} />
        <StatRow label={t('car.antiLockBrakes')} value={yesNo(t, carStatus.antiLockBrakes)} />
        <StatRow label={t('car.frontBrakeBias')} value={`${carStatus.frontBrakeBias}%`} />
        <StatRow
          label={t('car.pitLimiterStatus')}
          value={yesNo(t, carStatus.pitLimiterStatus)}
          valueColor={carStatus.pitLimiterStatus ? colors.worsening : undefined}
        />
        <StatRow label={t('car.drsAllowed')} value={yesNo(t, carStatus.drsAllowed)} />
        <StatRow
          label={t('car.fiaFlagLabel')}
          value={enumLabel(t, 'fiaFlag', carStatus.vehicleFiaFlags)}
          valueColor={fiaFlagColor(carStatus.vehicleFiaFlags)}
          last
        />
      </StatSection>

      {carDamage ? (
        <StatSection title={t('car.sectionDamage')} icon="warning-outline" accentColor={colors.brake}>
          <StatRow label={t('car.frontLeftWing')} value={`${carDamage.frontLeftWingDamage}%`} valueColor={severityColor(carDamage.frontLeftWingDamage)} />
          <StatRow label={t('car.frontRightWing')} value={`${carDamage.frontRightWingDamage}%`} valueColor={severityColor(carDamage.frontRightWingDamage)} />
          <StatRow label={t('car.rearWing')} value={`${carDamage.rearWingDamage}%`} valueColor={severityColor(carDamage.rearWingDamage)} />
          <StatRow label={t('car.floor')} value={`${carDamage.floorDamage}%`} valueColor={severityColor(carDamage.floorDamage)} />
          <StatRow label={t('car.diffuser')} value={`${carDamage.diffuserDamage}%`} valueColor={severityColor(carDamage.diffuserDamage)} />
          <StatRow label={t('car.sidepod')} value={`${carDamage.sidepodDamage}%`} valueColor={severityColor(carDamage.sidepodDamage)} />
          <StatRow label={t('car.gearbox')} value={`${carDamage.gearBoxDamage}%`} valueColor={severityColor(carDamage.gearBoxDamage)} />
          <StatRow label={t('car.engineDamage')} value={`${carDamage.engineDamage}%`} valueColor={severityColor(carDamage.engineDamage)} />
          <StatRow label={t('car.drsFault')} value={yesNo(t, carDamage.drsFault)} valueColor={carDamage.drsFault ? colors.deltaLosing : undefined} />
          <StatRow label={t('car.ersFault')} value={yesNo(t, carDamage.ersFault)} valueColor={carDamage.ersFault ? colors.deltaLosing : undefined} />
          <StatRow label={t('car.engineBlown')} value={yesNo(t, carDamage.engineBlown)} valueColor={carDamage.engineBlown ? colors.deltaLosing : undefined} />
          <StatRow label={t('car.engineSeized')} value={yesNo(t, carDamage.engineSeized)} valueColor={carDamage.engineSeized ? colors.deltaLosing : undefined} last />
        </StatSection>
      ) : null}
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
});
