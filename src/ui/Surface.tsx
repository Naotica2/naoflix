import React, { memo, ReactNode } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';

export interface SurfaceProps {
  children?: ReactNode;
  level?: 0 | 1 | 2 | 3;
  radius?: keyof typeof R;
  bordered?: boolean;
  style?: ViewStyle | ViewStyle[];
}

function Surface({ children, level = 1, radius = 'md', bordered = true, style }: SurfaceProps) {
  const { colors } = useTheme();
  const bg =
    level === 0
      ? colors.canvas
      : level === 1
        ? colors.surface1
        : level === 2
          ? colors.surface2
          : colors.surface3;
  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: bg,
          borderRadius: R[radius],
          borderColor: bordered ? colors.hairline : 'transparent',
        },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: StyleSheet.hairlineWidth },
});

export default memo(Surface);
