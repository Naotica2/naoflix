import React, { memo } from 'react';
import { Text, TextProps, TextStyle } from 'react-native';
import { useTheme } from './useTheme';
import { TypeVariant } from './tokens';

export type TextColorRole =
  | 'primary'
  | 'secondary'
  | 'muted'
  | 'accent'
  | 'accentText'
  | 'onAccent'
  | 'success'
  | 'warning'
  | 'danger';

export interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  color?: TextColorRole | string;
  style?: TextStyle | TextStyle[];
}

function resolveColor(role: TextColorRole | string, colors: ReturnType<typeof useTheme>['colors']) {
  switch (role) {
    case 'primary':
      return colors.textPrimary;
    case 'secondary':
      return colors.textSecondary;
    case 'muted':
      return colors.textMuted;
    case 'accent':
      return colors.accent;
    case 'accentText':
      return colors.accentText;
    case 'onAccent':
      return colors.onAccent;
    case 'success':
      return colors.success;
    case 'warning':
      return colors.warning;
    case 'danger':
      return colors.danger;
    default:
      return role;
  }
}

export const AppText = memo(function AppText({
  variant = 'body',
  color = 'primary',
  style,
  children,
  ...rest
}: AppTextProps) {
  const { colors, type } = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      {...rest}
      style={[type[variant], { color: resolveColor(color, colors) }, style]}>
      {children}
    </Text>
  );
});

export default AppText;
