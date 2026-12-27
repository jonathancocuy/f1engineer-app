import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { colors, fonts } from '../../theme/colors';
import { StatRow, StatSection } from '../StatSection';

function weatherLabel(t: TFunction, weather: number): string {
  return t(`environment.weather.${weather}`, { defaultValue: t('environment.weather.unknown', { weather }) });
}

/** See TelemetryPanel for why these default to 0 and who passes a non-zero value. */
export function EnvironmentPanel({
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
      <StatSection title={t('environment.sectionCurrent')} icon="partly-sunny-outline" accentColor={colors.worsening}>
        <StatRow label={t('environment.weatherLabel')} value={weatherLabel(t, state.weather)} />
        <StatRow label={t('environment.trackTemperature')} value={`${state.trackTemperature} °C`} />
        <StatRow label={t('environment.airTemperature')} value={`${state.airTemperature} °C`} last />
      </StatSection>

      <StatSection title={t('environment.sectionForecast')} icon="cloud-outline" accentColor={colors.cold}>
        {state.weatherForecast.length === 0 ? (
          <View style={styles.forecastEmptyRow}>
            <Text style={styles.forecastEmptyText}>{t('environment.noForecast')}</Text>
          </View>
        ) : (
          state.weatherForecast.map((sample, index) => (
            <StatRow
              key={index}
              label={sample.timeOffsetMin === 0 ? t('environment.forecastNow') : t('environment.forecastInMinutes', { minutes: sample.timeOffsetMin })}
              value={`${weatherLabel(t, sample.weather)} · ${sample.rainPercentage}%`}
              last={index === state.weatherForecast.length - 1}
            />
          ))
        )}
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
