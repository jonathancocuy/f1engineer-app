/** The floating tab bar's own height and the gap it keeps from every edge. */
export const FLOATING_TAB_BAR_HEIGHT = 64;
export const FLOATING_TAB_BAR_MARGIN = 10;

/** Bottom padding a scrollable screen needs so its content isn't hidden behind the floating tab bar. */
export function floatingTabBarClearance(bottomInset: number): number {
  return bottomInset + FLOATING_TAB_BAR_MARGIN * 2 + FLOATING_TAB_BAR_HEIGHT;
}
