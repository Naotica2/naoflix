import React, { memo } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';

export interface GenreTileProps {
  label: string;
  icon?: string;
  selected?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}

function GenreTile({ label, icon = 'tag-outline', selected, onPress, style }: GenreTileProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface2,
          borderColor: selected ? 'rgba(47,107,255,0.35)' : 'transparent',
          borderRadius: R.md,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}>
      <View
        style={[
          styles.iconWrap,
          { backgroundColor: selected ? colors.surface1 : colors.surface3, borderRadius: R.sm },
        ]}>
        <MDIcon name={icon as any} size={18} color={colors.accentText} />
      </View>
      <AppText
        numberOfLines={2}
        style={{ fontSize: 13, lineHeight: 18, fontWeight: '500', flex: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderWidth: 1,
    minHeight: 54,
  },
  iconWrap: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});

export default memo(GenreTile);
