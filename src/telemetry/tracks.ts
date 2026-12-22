import type { TFunction } from 'i18next';

/**
 * Track IDs come from the public F1 UDP telemetry spec (PacketSessionData's
 * m_trackId), the same source already used for CarStatus — not independently
 * confirmed against this project's real game capture.
 */
export function getTrackName(t: TFunction, trackId: number): string {
  return t(`tracks.${trackId}`, { defaultValue: t('tracks.unknown', { track: trackId }) });
}
