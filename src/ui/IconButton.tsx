import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import AppText from './AppText';

export interface IconButtonProps {
  icon: string;
  onPress?: () => void;
  size?: number;
  iconSize?: number;
  color?: string;
  variant?: 'plain' | 'surface' | 'soft';
  badge?: number | boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: object;
}

function IconButton({
  icon,
  onPress,
  size = 44,
  iconSize = 22,
  color,
  variant = 'plain',
  badge,
  disabled,
  accessibilityLabel,
  style,
}: IconButtonProps) {
  const { colors } = useTheme();
  const bg =
    variant === 'surface'
      ? colors.surface2
      : variant === 'soft'
        ? colors.accentSoft
        : 'transparent';
  const fg = color || (variant === 'soft' ? colors.accentText : colors.textPrimary);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      onPress={disabled ? undefined : onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.btn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        },
        style,
      ]}>
      <MDIcon name={icon as any} size={iconSize} color={fg} />
      {badge ? (
        <View
          style={[styles.badge, { backgroundColor: colors.accent, borderColor: colors.canvas }]}>
          <AppText variant="caption" color="onAccent" style={{ fontSize: 9, lineHeight: 11 }}>
            {typeof badge === 'number' ? (badge > 99 ? '99+' : String(badge)) : ''}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
});

export default memo(IconButton);
