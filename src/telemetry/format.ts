/** Formats a lap time in milliseconds as `m:ss.mmm` (e.g. 106746 -> "1:46.746"). */
export function formatLapTime(timeMs: number): string {
  const totalMs = Math.max(0, Math.round(timeMs));
  const minutes = Math.floor(totalMs / 60000);
  const seconds = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Formats a sector time, dropping the minutes part when it's under a minute (e.g. 28174 -> "28.174"). */
export function formatSectorTime(timeMs: number): string {
  const totalMs = Math.max(0, Math.round(timeMs));
  if (totalMs < 60000) return (totalMs / 1000).toFixed(3);
  return formatLapTime(totalMs);
}

/** Formats a race gap/interval in ms as "+12.345" (or "+1:02.345" past a minute). "" for 0 (leader, or not set). */
export function formatGap(timeMs: number): string {
  if (timeMs <= 0) return '';
  if (timeMs < 60000) return `+${(timeMs / 1000).toFixed(3)}`;
  return `+${formatLapTime(timeMs)}`;
}

/** Formats a duration in whole seconds as "m:ss", or "h:mm:ss" past an hour (e.g. 125 -> "2:05"). */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

const DATE_TIME_LOCALE: Record<string, string> = { es: 'es-ES', en: 'en-US' };

function capitalizeFirst(s: string): string {
  return s.length > 0 ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Formats an ISO date as a long, capitalized weekday/day/month/year (e.g. "Martes, 2 de enero de 2026"). */
export function formatLongDate(iso: string, language: string): string {
  const locale = DATE_TIME_LOCALE[language] ?? DATE_TIME_LOCALE.en;
  const formatted = new Date(iso).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return capitalizeFirst(formatted);
}

/** Formats an ISO date's time of day as 24h, no seconds (e.g. "21:23"). */
export function formatTime24h(iso: string, language: string): string {
  const locale = DATE_TIME_LOCALE[language] ?? DATE_TIME_LOCALE.en;
  return new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** Formats a gear number as the game does: "R" for reverse, "N" for neutral, otherwise the digit. */
export function formatGear(gear: number): string {
  if (gear === 0) return 'N';
  if (gear === -1) return 'R';
  return String(gear);
}
