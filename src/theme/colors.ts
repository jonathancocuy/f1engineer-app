// Dark theme per the design spec: near-black blue background, slightly lighter cards.
export const colors = {
  background: '#0a0d14',
  card: '#13171f',
  text: '#eef1f6',
  textMuted: '#8d95a5',
  throttle: '#34d17a', // green
  brake: '#ef4444', // red
  bestLap: '#a855f7', // purple
  currentLap: '#ffffff', // white
  worsening: '#f5a524', // amber halo
  deltaGaining: '#34d17a', // green
  deltaLosing: '#ef4444', // red
  cold: '#3b82f6', // blue — a tyre/brake not yet up to working temperature
};

/** Color for a 0-100 wear/damage percentage: green while healthy, amber then red as it worsens. */
export function severityColor(percent: number): string {
  if (percent < 33) return colors.deltaGaining;
  if (percent < 66) return colors.worsening;
  return colors.deltaLosing;
}

export const fonts = {
  heading: 'PlusJakartaSans_700Bold',
  numeric: 'PlusJakartaSans_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
};
