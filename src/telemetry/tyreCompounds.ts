import type { TFunction } from 'i18next';

/**
 * Visual tyre compound IDs come from the public F1 UDP telemetry spec
 * (CarStatusData's m_visualTyreCompound) — the same well-known values stable
 * across F1 20-25 (16 soft, 17 medium, 18 hard, 7 intermediate, 8 wet), but not
 * independently confirmed against this project's real game capture yet.
 */
export function getTyreCompoundName(t: TFunction, compoundId: number): string {
  return t(`tyres.compound.${compoundId}`, { defaultValue: t('tyres.compound.unknown', { compound: compoundId }) });
}
