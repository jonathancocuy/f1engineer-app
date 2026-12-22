// Color thresholds for live telemetry readings, so a glance at a color says
// whether a value is fine, worth watching, or a problem. Boundaries are
// reasonable heuristics for a modern F1 car (not confirmed against this
// project's real game capture) — meant to read as "roughly right," not as an
// exact simulation of the game's own thresholds.
import { colors } from '../theme/colors';

export function engineTempColor(celsius: number): string {
  if (celsius > 120) return colors.deltaLosing;
  if (celsius > 108) return colors.worsening;
  return colors.text;
}

/** Shared by tyre surface and inner temperature: cold means no grip yet, hot means degrading fast. */
export function tyreTempColor(celsius: number): string {
  if (celsius < 70) return colors.cold;
  if (celsius > 130) return colors.deltaLosing;
  if (celsius > 110) return colors.worsening;
  return colors.deltaGaining;
}

export function brakeTempColor(celsius: number): string {
  if (celsius < 150) return colors.cold;
  if (celsius > 1000) return colors.deltaLosing;
  if (celsius > 850) return colors.worsening;
  return colors.text;
}

export function tyrePressureColor(psi: number): string {
  if (psi < 20 || psi > 25) return colors.worsening;
  return colors.text;
}

export function fuelLapsColor(lapsRemaining: number): string {
  if (lapsRemaining < 3) return colors.deltaLosing;
  if (lapsRemaining < 6) return colors.worsening;
  return colors.text;
}

/** ersStoreEnergy is in joules; the regulated max is 4 MJ. */
export function ersEnergyColor(joules: number): string {
  if (joules < 500000) return colors.worsening;
  return colors.text;
}

export function fiaFlagColor(flag: number): string {
  if (flag === 1) return colors.deltaGaining; // green
  if (flag === 2) return colors.cold; // blue
  if (flag === 3) return colors.worsening; // yellow (closest tone we have)
  if (flag === 4) return colors.deltaLosing; // red
  return colors.textMuted; // none / unknown
}

/** Color for the RPM bar's own fill: normal, then amber/red approaching the rev limiter. */
export function rpmBarColor(fraction: number): string {
  if (fraction > 0.95) return colors.deltaLosing;
  if (fraction > 0.85) return colors.worsening;
  return colors.bestLap;
}
