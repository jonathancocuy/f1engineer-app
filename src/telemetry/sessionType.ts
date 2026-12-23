import type { TFunction } from 'i18next';

export type SessionCategory = 'practice' | 'qualifying' | 'sprint' | 'race' | 'timeTrial' | 'unknown';

/**
 * Groups the F1 UDP Session packet's m_sessionType (see packets.ts's header
 * comment for the f1-packets 2026.1.0 reference) into the categories this app
 * surfaces. Per that reference's SessionType enum: 1-4 practice, 5-9
 * qualifying, 10-14 "Sprint Shootout" (the sprint weekend's own qualifying
 * format) plus 16 "Race 2" (the game reuses this code for the sprint race
 * itself) as sprint, 15/17 ("Race"/"Race 3") as race, 18 time trial. Not yet
 * confirmed against a real game capture.
 */
export function getSessionCategory(sessionType: number): SessionCategory {
  if (sessionType >= 1 && sessionType <= 4) return 'practice';
  if (sessionType >= 5 && sessionType <= 9) return 'qualifying';
  if ((sessionType >= 10 && sessionType <= 14) || sessionType === 16) return 'sprint';
  if (sessionType === 15 || sessionType === 17) return 'race';
  if (sessionType === 18) return 'timeTrial';
  return 'unknown';
}

export function getSessionCategoryLabel(t: TFunction, sessionType: number): string {
  return t(`live.sessionType.${getSessionCategory(sessionType)}`);
}

const SESSION_CATEGORY_ICON: Record<SessionCategory, string> = {
  practice: 'build-outline',
  qualifying: 'stopwatch-outline',
  sprint: 'flash-outline',
  race: 'flag-outline',
  timeTrial: 'speedometer-outline',
  unknown: 'help-circle-outline',
};

/** An Ionicons name fitting the session's category (practice/qualifying/sprint/race/time trial). */
export function getSessionCategoryIcon(sessionType: number): string {
  return SESSION_CATEGORY_ICON[getSessionCategory(sessionType)];
}
