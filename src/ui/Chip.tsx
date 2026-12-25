import React, { memo } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';

export interface ChipProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: string;
  activeStyle?: 'soft' | 'solid';
  style?: ViewStyle;
}

/** Chip filter: aktif putih/teks hitam di dark (kontras tinggi ala streaming app). */
function Chip({ label, active, onPress, icon, activeStyle = 'soft', style }: ChipProps) {
  const { colors, isDark } = useTheme();
  const solid = active && activeStyle === 'solid';
  const bg = solid ? colors.accent : active ? (isDark ? '#F5F7FA' : '#08090C') : colors.surface2;
  const fg = solid
    ? colors.onAccent
    : active
      ? isDark
        ? '#08090C'
        : '#FFFFFF'
      : colors.textSecondary;
  const content = (
    <>
      {icon ? <MDIcon name={icon as any} size={15} color={fg} style={{ marginRight: 5 }} /> : null}
      <AppText
        numberOfLines={1}
        style={{
          fontSize: 12.5,
          lineHeight: 17,
          fontWeight: active ? '600' : '500',
          color: fg,
        }}>
        {label}
      </AppText>
    </>
  );
  const base = [styles.chip, { backgroundColor: bg, borderRadius: R.pill }, style];
  if (!onPress) {
    return <View style={base}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={({ pressed }) => [...base, { opacity: pressed ? 0.8 : 1 }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    paddingHorizontal: 13,
  },
});

export default memo(Chip);
