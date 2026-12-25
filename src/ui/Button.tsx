import React, { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
}

function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading,
  disabled,
  fullWidth,
  style,
}: ButtonProps) {
  const { colors, type } = useTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === 'primary'
      ? colors.accent
      : variant === 'secondary'
        ? colors.surface2
        : variant === 'danger'
          ? colors.dangerSoft
          : 'transparent';
  const fg =
    variant === 'primary'
      ? colors.onAccent
      : variant === 'danger'
        ? colors.danger
        : colors.textPrimary;
  const border =
    variant === 'ghost' ? colors.hairline : variant === 'danger' ? 'transparent' : 'transparent';

  const textStyle: TextStyle = {
    fontSize: size === 'sm' ? 12.5 : type.label.fontSize,
    lineHeight: size === 'sm' ? 17 : type.label.lineHeight,
    fontWeight: '600',
    color: fg,
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled }}
      onPress={isDisabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' && styles.sm,
        {
          backgroundColor: bg,
          borderColor: border,
          borderRadius: R.pill,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon ? (
            <MDIcon
              name={icon as any}
              size={size === 'sm' ? 16 : 18}
              color={fg}
              style={{ marginRight: title ? 6 : 0 }}
            />
          ) : null}
          <AppText style={textStyle} numberOfLines={1}>
            {title}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 18,
    borderWidth: 1,
  },
  sm: { minHeight: 36, paddingHorizontal: 14 },
});

export default memo(Button);
