import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { formatDuration, formatLapTime } from '../../telemetry/format';
import { fiaFlagColor } from '../../telemetry/status';
import type { TimeTrialDataSet } from '../../telemetry/packets';
import { colors, fonts } from '../../theme/colors';
import { StatRow, StatSection } from '../StatSection';

function flagLabel(t: TFunction, flag: number): string {
  return t(`car.fiaFlag.${flag}`, { defaultValue: t('car.fiaFlag.-1') });
}

function timeTrialValue(set: TimeTrialDataSet): string {
  return set.valid ? formatLapTime(set.lapTimeMs) : '—';
}

/** See TelemetryPanel for why these default to 0 and who passes a non-zero value. */
export function RacePanel({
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

  if (state.track === -1) {
    return (
      <View style={[styles.container, { paddingTop: extraTopPadding }]}>
        <Text style={styles.waiting}>{t('live.waitingForTelemetry')}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingTop: extraTopPadding, paddingBottom: 32 + extraBottomPadding }}>
      <StatSection title={t('race.sectionSession')} icon="flag-outline" accentColor={colors.throttle}>
        <StatRow label={t('race.totalLaps')} value={String(state.totalLaps)} />
        <StatRow label={t('race.trackLength')} value={`${state.trackLength} m`} />
        <StatRow label={t('race.pitSpeedLimit')} value={`${state.pitSpeedLimit} km/h`} />
        <StatRow label={t('race.sessionTimeLeft')} value={formatDuration(state.sessionTimeLeftS)} last />
      </StatSection>

      <StatSection title={t('race.sectionFlags')} icon="alert-circle-outline" accentColor={colors.brake}>
        {state.marshalZones.length === 0 ? (
          <View style={styles.forecastEmptyRow}>
            <Text style={styles.forecastEmptyText}>{t('race.noFlags')}</Text>
          </View>
        ) : (
          state.marshalZones.map((zone, index) => (
            <StatRow
              key={index}
              label={t('race.zone', { number: index + 1 })}
              value={flagLabel(t, zone.zoneFlag)}
              valueColor={fiaFlagColor(zone.zoneFlag)}
              last={index === state.marshalZones.length - 1}
            />
          ))
        )}
      </StatSection>

      {state.timeTrial && (state.timeTrial.playerSessionBest.valid || state.timeTrial.personalBest.valid || state.timeTrial.rival.valid) ? (
        <StatSection title={t('race.sectionTimeTrial')} icon="stopwatch-outline" accentColor={colors.bestLap}>
          <StatRow label={t('race.timeTrialSessionBest')} value={timeTrialValue(state.timeTrial.playerSessionBest)} />
          <StatRow label={t('race.timeTrialPersonalBest')} value={timeTrialValue(state.timeTrial.personalBest)} />
          <StatRow label={t('race.timeTrialRival')} value={timeTrialValue(state.timeTrial.rival)} last />
        </StatSection>
      ) : null}

      {state.lapPositions.length > 0 ? (
        <StatSection title={t('race.sectionLapPositions')} icon="podium-outline" accentColor={colors.worsening}>
          {state.lapPositions.map((entry, index) => (
            <StatRow
              key={entry.lap}
              label={t('race.lap', { number: entry.lap })}
              value={t('race.position', { position: entry.position })}
              last={index === state.lapPositions.length - 1}
            />
          ))}
        </StatSection>
      ) : null}

      {state.lobbyPlayers.length > 0 ? (
        <StatSection title={t('race.sectionLobby')} icon="people-outline" accentColor={colors.cold}>
          {state.lobbyPlayers.map((player, index) => (
            <StatRow
              key={index}
              label={player.name || t('positions.car', { number: player.carNumber })}
              value={t(`race.readyStatus.${player.readyStatus}`, { defaultValue: t('race.readyStatus.unknown') })}
              last={index === state.lobbyPlayers.length - 1}
            />
          ))}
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
  forecastEmptyRow: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  forecastEmptyText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.textMuted,
  },
});
