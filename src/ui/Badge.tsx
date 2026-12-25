import React, { memo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';

export type BadgeVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  icon?: string;
  style?: ViewStyle;
}

function Badge({ label, variant = 'neutral', icon, style }: BadgeProps) {
  const { colors } = useTheme();
  const bg =
    variant === 'accent'
      ? colors.accentSoft
      : variant === 'success'
        ? colors.successSoft
        : variant === 'warning'
          ? colors.warningSoft
          : variant === 'danger'
            ? colors.dangerSoft
            : colors.surface2;
  const fg =
    variant === 'accent'
      ? colors.accentText
      : variant === 'success'
        ? colors.success
        : variant === 'warning'
          ? colors.warning
          : variant === 'danger'
            ? colors.danger
            : colors.textSecondary;
  return (
    <View style={[styles.badge, { backgroundColor: bg, borderRadius: R.xs }, style]}>
      {icon ? <MDIcon name={icon as any} size={12} color={fg} style={{ marginRight: 4 }} /> : null}
      <AppText
        numberOfLines={1}
        style={{ fontSize: 11, lineHeight: 14, fontWeight: '600', color: fg }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
});

export default memo(Badge);
