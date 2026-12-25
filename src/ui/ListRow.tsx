import React, { memo, ReactNode } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { spacing } from './tokens';
import AppText from './AppText';

export interface ListRowProps {
  title: string;
  description?: string;
  icon?: string;
  iconColor?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  showChevron?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

function ListRow({
  title,
  description,
  icon,
  iconColor,
  trailing,
  onPress,
  destructive,
  showChevron = false,
  style,
  accessibilityLabel,
}: ListRowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {icon ? (
        <View style={[styles.iconTile, { backgroundColor: colors.surface2 }]}>
          <MDIcon
            name={icon as any}
            size={20}
            color={destructive ? colors.danger : iconColor || colors.textSecondary}
          />
        </View>
      ) : null}
      <View style={styles.texts}>
        <AppText variant="bodyMedium" color={destructive ? 'danger' : 'primary'} numberOfLines={1}>
          {title}
        </AppText>
        {description ? (
          <AppText variant="meta" color="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
            {description}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {showChevron ? (
        <MDIcon
          name="chevron-right"
          size={20}
          color={colors.textMuted}
          style={{ marginLeft: spacing.xs }}
        />
      ) : null}
    </>
  );

  const rowStyle = [
    styles.row,
    {
      minHeight: 56,
      paddingHorizontal: spacing.lg,
      paddingVertical: 10,
      borderBottomColor: colors.hairline,
    },
    style,
  ];

  if (!onPress) {
    return <View style={rowStyle}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      onPress={onPress}
      style={({ pressed }) => [...rowStyle, { opacity: pressed ? 0.7 : 1 }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  texts: { flex: 1, minWidth: 0 },
});

export default memo(ListRow);
