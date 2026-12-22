import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme/colors';
import { FLOATING_TAB_BAR_HEIGHT, FLOATING_TAB_BAR_MARGIN } from '../theme/layout';

interface FloatingTabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  descriptors: Record<
    string,
    { options: { title?: string; tabBarIcon?: (props: { focused: boolean; color: string; size: number }) => ReactNode } }
  >;
  navigateToTab: (routeKey: string) => void;
  insets: { bottom: number };
}

/**
 * A fully custom tab bar, instead of configuring the default one via
 * `tabBarStyle`/`tabBarItemStyle`: the default bar's item layout pins icon+label
 * to the top of whatever height is set (`justifyContent: 'flex-start'`, not
 * reachable through options), which left visible empty space under the content
 * once this bar got taller than its natural height for the floating look.
 */
export function FloatingTabBar({ state, descriptors, navigateToTab, insets }: FloatingTabBarProps) {
  // The live screen goes full-screen (no floating bar) to reclaim that space
  // for telemetry; Android's back gesture still returns to the previous tab.
  if (state.routes[state.index].name === 'live') return null;

  return (
    <View style={[styles.container, { bottom: insets.bottom + FLOATING_TAB_BAR_MARGIN }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const color = focused ? colors.throttle : colors.textMuted;
        const label = typeof options.title === 'string' ? options.title : route.name;

        return (
          <Pressable key={route.key} style={styles.item} onPress={() => navigateToTab(route.key)}>
            {options.tabBarIcon?.({ focused, color, size: 22 })}
            <Text style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: FLOATING_TAB_BAR_MARGIN,
    right: FLOATING_TAB_BAR_MARGIN,
    height: FLOATING_TAB_BAR_HEIGHT,
    flexDirection: 'row',
    borderRadius: 24,
    backgroundColor: colors.card,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 11,
  },
});
