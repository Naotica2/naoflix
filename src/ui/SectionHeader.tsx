import React, { memo } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { layout } from './tokens';
import AppText from './AppText';

export interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}

function SectionHeader({ title, actionLabel, onAction, style }: SectionHeaderProps) {
  return (
    <View style={[styles.row, { paddingHorizontal: layout.screenPadding }, style]}>
      <AppText variant="section" numberOfLines={1} style={{ flex: 1 }}>
        {title}
      </AppText>
      {onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          hitSlop={10}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
          <AppText variant="meta" color="accentText" style={{ fontWeight: '500' }}>
            {actionLabel || 'Semua'}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: layout.sectionGap,
    marginBottom: 10,
  },
});

export default memo(SectionHeader);
