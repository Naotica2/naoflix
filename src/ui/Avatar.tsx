import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from './useTheme';
import AppText from './AppText';

export interface AvatarProps {
  name?: string | null;
  uri?: string | null;
  size?: number;
}

function Avatar({ name, uri, size = 36 }: AvatarProps) {
  const { colors } = useTheme();
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.surface3,
        },
      ]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={uri}
          transition={120}
        />
      ) : (
        <AppText
          style={{
            fontSize: Math.round(size * 0.42),
            lineHeight: Math.round(size * 0.52),
            fontWeight: '600',
            color: colors.textSecondary,
          }}>
          {initial}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});

export default memo(Avatar);
