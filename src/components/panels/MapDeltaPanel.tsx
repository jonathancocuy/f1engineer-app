import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLiveSnapshot } from '../../state/telemetryStore';
import { formatGear, formatLapTime, formatSectorTime } from '../../telemetry/format';
import { getSessionCategoryLabel } from '../../telemetry/sessionType';
import { getTrackName } from '../../telemetry/tracks';
import { colors, fonts } from '../../theme/colors';
import { LiveDelta } from '../LiveDelta';
import { SessionLapList } from '../SessionLapList';
import { TrackMap } from '../TrackMap';

// Pushed down below the live screen's page-dots indicator, which this panel
// (the first page) renders underneath.
const TOP_OVERLAY_CLEARANCE = 44;

function SectorBox({ label, value, active }: { label: string; value: string; active: boolean }) {
  return (
    <View style={[styles.sectorBox, active && styles.sectorBoxActive]}>
      <Text style={[styles.sectorBoxLabel, active && styles.sectorBoxValueActive]}>{label}</Text>
      <Text style={[styles.sectorBoxValue, active && styles.sectorBoxValueActive]}>{value}</Text>
    </View>
  );
}

export function MapDeltaPanel({ active = true }: { active?: boolean }) {
  const state = useLiveSnapshot(active);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const currentLapTimeMs =
    state.lapInProgress && state.currentSamples.length > 0
      ? state.currentSamples[state.currentSamples.length - 1].timeMs
      : null;

  // Sector 1/2 come live off the Lap Data packet (frozen once each completes);
  // sector 3 has no such field from the game, so while it's the active sector
  // this just keeps a running clock from the elapsed lap time instead.
  const { currentSector1Ms: sector1Ms, currentSector2Ms: sector2Ms } = state;
  const activeSector = sector1Ms === 0 ? 0 : sector2Ms === 0 ? 1 : 2;
  const liveSectors =
    state.lapInProgress && currentLapTimeMs !== null
      ? ([
          sector1Ms > 0 ? formatSectorTime(sector1Ms) : activeSector === 0 ? formatSectorTime(currentLapTimeMs) : '—',
          sector2Ms > 0
            ? formatSectorTime(sector2Ms)
            : activeSector === 1
              ? formatSectorTime(currentLapTimeMs - sector1Ms)
              : '—',
          activeSector === 2 ? formatSectorTime(currentLapTimeMs - sector1Ms - sector2Ms) : '—',
        ] as const)
      : (['—', '—', '—'] as const);

  const warningText = (() => {
    if (!state.warning) return null;
    if (state.warning.code === 'wrong-format') return t('warning.wrongFormat');
    if (state.warning.code === 'size-mismatch') {
      return t('warning.sizeMismatch', { packetId: state.warning.packetId, size: state.warning.size });
    }
    if (state.warning.code === 'no-relay-host') return t('warning.noRelayHost');
    if (state.warning.code === 'relay-unreachable') return t('warning.relayUnreachable');
    if (state.warning.code === 'telemetry-paused') return t('warning.telemetryPaused');
    return t('warning.dbSaveFailed');
  })();

  const flagBanner = (() => {
    if (state.flagEvent) {
      switch (state.flagEvent.kind) {
        case 'red-flag':
          return { text: t('flags.redFlag'), color: colors.brake };
        case 'chequered-flag':
          return { text: t('flags.chequeredFlag'), color: colors.textMuted };
        case 'safety-car-deployed':
          return { text: t('flags.safetyCarDeployed'), color: colors.worsening };
        case 'safety-car-ending':
          return { text: t('flags.safetyCarEnding'), color: colors.worsening };
        case 'safety-car-ended':
          return { text: t('flags.safetyCarEnded'), color: colors.worsening };
        case 'safety-car-resume':
          return { text: t('flags.safetyCarResume'), color: colors.deltaGaining };
      }
    }
    if (state.safetyCarStatus !== 0) {
      return { text: t(`flags.safetyCarStatus.${state.safetyCarStatus}`), color: colors.worsening };
    }
    return null;
  })();

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top + TOP_OVERLAY_CLEARANCE, paddingBottom: insets.bottom + 12 },
      ]}
    >
      <View style={styles.mapBox}>
        {state.track === -1 ? (
          <Text style={styles.waiting}>{t('live.waitingForTelemetry')}</Text>
        ) : (
          <TrackMap
            currentSamples={state.currentSamples}
            coloredSegments={state.coloredSegments}
            worseningHaloPath={state.worseningHaloPath}
            bestLapSamples={state.bestLap?.samples ?? null}
          />
        )}

        {(state.crashWarning || state.offTrackWarning || state.wheelLockupWarning || state.drivingWrongWay || flagBanner) && (
          <View style={styles.alertRow} pointerEvents="none">
            {state.crashWarning ? (
              <View style={[styles.flagPill, { backgroundColor: colors.brake }]}>
                <Text style={styles.flagText}>{t('live.crashDetected')}</Text>
              </View>
            ) : null}
            {state.wheelLockupWarning ? (
              <View style={[styles.flagPill, { backgroundColor: colors.brake }]}>
                <Text style={styles.flagText}>{t('live.wheelLockup')}</Text>
              </View>
            ) : null}
            {state.drivingWrongWay ? (
              <View style={[styles.flagPill, { backgroundColor: colors.brake }]}>
                <Text style={styles.flagText}>{t('live.wrongWay')}</Text>
              </View>
            ) : null}
            {state.offTrackWarning ? (
              <View style={[styles.flagPill, { backgroundColor: colors.worsening }]}>
                <Text style={styles.flagText}>{t('live.offTrack')}</Text>
              </View>
            ) : null}
            {flagBanner ? (
              <View style={[styles.flagPill, { backgroundColor: flagBanner.color }]}>
                <Text style={styles.flagText}>{flagBanner.text}</Text>
              </View>
            ) : null}
          </View>
        )}

        {state.track !== -1 ? (
          <View style={[styles.corner, styles.cornerTopLeft]} pointerEvents="none">
            <Text style={styles.infoText}>
              {getTrackName(t, state.track)} · {getSessionCategoryLabel(t, state.sessionType)}
            </Text>
          </View>
        ) : null}

        {state.lapInProgress && state.currentLapInvalid ? (
          <View style={[styles.flagPill, styles.invalidLapPill, styles.invalidLapPillLeft]} pointerEvents="none">
            <Text style={styles.flagText}>{t('history.invalid')}</Text>
          </View>
        ) : null}

        {state.track !== -1 ? (
          <View style={[styles.corner, styles.cornerTopRight]} pointerEvents="none">
            <Text style={styles.speedText}>
              {state.telemetry.speed} <Text style={styles.speedUnit}>{t('telemetry.kph')}</Text>
            </Text>
            <Text style={styles.gearText}>{formatGear(state.telemetry.gear)}</Text>
          </View>
        ) : null}

        {state.track !== -1 ? (
          <View style={styles.sectorStack} pointerEvents="none">
            <SectorBox label="S1" value={liveSectors[0]} active={state.lapInProgress && activeSector === 0} />
            <SectorBox label="S2" value={liveSectors[1]} active={state.lapInProgress && activeSector === 1} />
            <SectorBox label="S3" value={liveSectors[2]} active={state.lapInProgress && activeSector === 2} />
          </View>
        ) : null}

        <View style={[styles.corner, styles.cornerBottomRight]} pointerEvents="none">
          {currentLapTimeMs !== null ? <Text style={styles.lapTimeText}>{formatLapTime(currentLapTimeMs)}</Text> : null}
          <LiveDelta currentSamples={state.currentSamples} hasBestLap={state.bestLap !== null} lapInProgress={state.lapInProgress} />
        </View>
      </View>

      {warningText ? (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{warningText}</Text>
        </View>
      ) : null}
      {state.track !== -1 ? <SessionLapList laps={state.sessionLaps} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 16,
    gap: 12,
  },
  // Its own box (not the whole screen), so the session lap list below gets a
  // guaranteed, non-overlapping place of its own instead of floating on top
  // of the map and hiding part of it.
  mapBox: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(238, 241, 246, 0.08)',
  },
  waiting: {
    flex: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 17,
  },
  alertRow: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 8,
  },
  corner: {
    position: 'absolute',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(19, 23, 31, 0.85)',
  },
  cornerTopLeft: {
    top: 10,
    left: 10,
  },
  cornerTopRight: {
    top: 10,
    right: 10,
    alignItems: 'center',
  },
  cornerBottomRight: {
    bottom: 10,
    right: 10,
    alignItems: 'flex-end',
    backgroundColor: 'transparent',
    padding: 0,
    gap: 4,
  },
  infoText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  speedText: {
    fontFamily: fonts.numeric,
    fontSize: 32,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  speedUnit: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  gearText: {
    fontFamily: fonts.numeric,
    fontSize: 22,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  // Anchored below the speed/gear corner, with intrinsic height (no `bottom`
  // here) so it can never grow down into the lap-time/invalid/delta stack
  // pinned at the opposite, bottom-right corner.
  sectorStack: {
    position: 'absolute',
    top: 120,
    right: 10,
    gap: 8,
  },
  sectorBox: {
    minWidth: 68,
    backgroundColor: 'rgba(19, 23, 31, 0.85)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  sectorBoxActive: {
    backgroundColor: colors.throttle,
  },
  sectorBoxLabel: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  sectorBoxValue: {
    fontFamily: fonts.numeric,
    fontSize: 16,
    color: colors.text,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  sectorBoxValueActive: {
    color: '#fff',
  },
  lapTimeText: {
    fontFamily: fonts.numeric,
    fontSize: 18,
    color: colors.text,
    fontVariant: ['tabular-nums'],
    backgroundColor: 'rgba(19, 23, 31, 0.85)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  flagPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
  },
  invalidLapPill: {
    backgroundColor: colors.brake,
  },
  // Below the track-name corner, on the opposite side from the sector
  // boxes/speed/lap-time stack so it never crowds or overlaps them.
  invalidLapPillLeft: {
    position: 'absolute',
    top: 50,
    left: 10,
  },
  flagText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: '#fff',
  },
  warningBanner: {
    backgroundColor: colors.brake,
    borderRadius: 12,
    padding: 12,
  },
  warningText: {
    color: '#fff',
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
});
