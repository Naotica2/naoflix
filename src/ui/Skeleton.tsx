import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, ViewStyle } from 'react-native';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';

export interface SkeletonProps {
  width?: number | string;
  height?: number;
  radius?: keyof typeof R;
  style?: ViewStyle;
}

function Skeleton({ width = '100%', height = 16, radius = 'xs', style }: SkeletonProps) {
  const { colors } = useTheme();
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        styles.block,
        {
          width: width as any,
          height,
          borderRadius: R[radius],
          backgroundColor: colors.surface2,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ block: { overflow: 'hidden' } });

export default memo(Skeleton);
