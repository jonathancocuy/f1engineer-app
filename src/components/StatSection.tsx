import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme/colors';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export function StatSection({
  title,
  icon,
  accentColor = colors.throttle,
  children,
}: {
  title: string;
  icon?: IoniconName;
  accentColor?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        {icon ? (
          <View style={[styles.iconBadge, { backgroundColor: `${accentColor}22` }]}>
            <Ionicons name={icon} size={14} color={accentColor} />
          </View>
        ) : null}
        <Text style={styles.sectionLabel}>{title}</Text>
      </View>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

export function StatRow({
  label,
  value,
  valueColor,
  last,
}: {
  label: string;
  value: string;
  valueColor?: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <View style={styles.labelGroup}>
        {valueColor ? <View style={[styles.dot, { backgroundColor: valueColor }]} /> : null}
        <Text style={styles.rowLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={[styles.rowValue, valueColor ? { color: valueColor } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  iconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  group: {
    backgroundColor: colors.card,
    borderRadius: 16,
    overflow: 'hidden',
    marginHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(238, 241, 246, 0.06)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  labelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  rowLabel: {
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.textMuted,
    flexShrink: 1,
  },
  rowValue: {
    fontFamily: fonts.numeric,
    fontSize: 19,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});
