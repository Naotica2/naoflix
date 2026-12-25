import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import AppText from './AppText';

export interface ChapterRowProps {
  index: number;
  title: string;
  meta?: string;
  read?: boolean;
  isLastRead?: boolean;
  onPress?: () => void;
  showDivider?: boolean;
}

function ChapterRow({
  index,
  title,
  meta,
  read,
  isLastRead,
  onPress,
  showDivider = true,
}: ChapterRowProps) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          paddingHorizontal: spacing.lg,
          paddingVertical: 13,
          borderBottomWidth: showDivider ? StyleSheet.hairlineWidth : 0,
          borderBottomColor: colors.hairline,
          opacity: pressed ? 0.75 : read ? 0.6 : 1,
        },
      ]}>
      <AppText variant="meta" color="muted" style={styles.index}>
        {index}
      </AppText>
      <View style={styles.info}>
        <AppText variant="bodyMedium" numberOfLines={1}>
          {title}
        </AppText>
        {meta ? (
          <AppText variant="meta" color="muted" numberOfLines={1} style={{ marginTop: 2 }}>
            {meta}
          </AppText>
        ) : null}
      </View>
      {isLastRead ? (
        <View style={styles.badge}>
          <MDIcon name="book-open-page-variant" size={14} color={colors.accentText} />
          <AppText variant="caption" color="accentText" style={{ marginLeft: 4 }}>
            Terakhir
          </AppText>
        </View>
      ) : read ? (
        <MDIcon name="check" size={18} color={colors.textMuted} />
      ) : null}
      <MDIcon name="chevron-right" size={20} color={colors.textMuted} style={{ marginLeft: 4 }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  index: { width: 30, fontWeight: '600' },
  info: { flex: 1, minWidth: 0 },
  badge: { flexDirection: 'row', alignItems: 'center', marginRight: 4 },
});

export default memo(ChapterRow);
