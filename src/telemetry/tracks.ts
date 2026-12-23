import type { TFunction } from 'i18next';

/**
 * Track IDs come from the public F1 UDP telemetry spec (PacketSessionData's
 * m_trackId), the same source already used for CarStatus — not independently
 * confirmed against this project's real game capture.
 */
export function getTrackName(t: TFunction, trackId: number): string {
  return t(`tracks.${trackId}`, { defaultValue: t('tracks.unknown', { track: trackId }) });
}

/** Each track's host country flag emoji, by the same m_trackId above. '' when unknown. */
const TRACK_FLAG: Record<number, string> = {
  0: '🇦🇺', // Melbourne
  1: '🇫🇷', // Paul Ricard
  2: '🇨🇳', // Shanghai
  3: '🇧🇭', // Bahrain (Sakhir)
  4: '🇪🇸', // Catalunya
  5: '🇲🇨', // Monaco
  6: '🇨🇦', // Montreal
  7: '🇬🇧', // Silverstone
  8: '🇩🇪', // Hockenheim
  9: '🇭🇺', // Hungaroring
  10: '🇧🇪', // Spa
  11: '🇮🇹', // Monza
  12: '🇸🇬', // Singapore
  13: '🇯🇵', // Suzuka
  14: '🇦🇪', // Abu Dhabi
  15: '🇺🇸', // Texas (COTA)
  16: '🇧🇷', // Brazil (Interlagos)
  17: '🇦🇹', // Austria
  18: '🇷🇺', // Sochi
  19: '🇲🇽', // Mexico
  20: '🇦🇿', // Baku
  21: '🇧🇭', // Bahrain Short
  22: '🇬🇧', // Silverstone Short
  23: '🇺🇸', // Texas Short
  24: '🇯🇵', // Suzuka Short
  25: '🇻🇳', // Hanoi
  26: '🇳🇱', // Zandvoort
  27: '🇮🇹', // Imola
  28: '🇵🇹', // Portimão
  29: '🇸🇦', // Jeddah
  30: '🇺🇸', // Miami
  31: '🇺🇸', // Las Vegas
  32: '🇶🇦', // Losail
};

export function getTrackFlag(trackId: number): string {
  return TRACK_FLAG[trackId] ?? '';
}
