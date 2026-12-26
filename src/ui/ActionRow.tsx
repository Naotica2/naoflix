import React, { memo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { radius as R, spacing } from './tokens';
import AppText from './AppText';

export interface ActionItem {
  key: string;
  icon: string;
  label?: string;
  count?: number | string;
  active?: boolean;
  primary?: boolean;
  loading?: boolean;
  onPress?: () => void;
}

export interface ActionRowProps {
  actions: ActionItem[];
  style?: ViewStyle;
}

/** Baris aksi pill; aksi utama solid biru, aksi lain surface netral / tint saat aktif. */
function ActionRow({ actions, style }: ActionRowProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  return (
    <View style={[styles.row, { paddingHorizontal: spacing.lg }, style]}>
      {actions.map(a => {
        const fg = a.primary ? colors.onAccent : a.active ? colors.accentText : colors.textPrimary;
        return (
          <Pressable
            key={a.key}
            accessibilityRole="button"
            accessibilityState={{ selected: !!a.active }}
            onPress={a.onPress}
            style={({ pressed }) => [
              styles.pill,
              {
                backgroundColor: a.primary
                  ? colors.accent
                  : a.active
                    ? colors.accentSoft
                    : colors.surface2,
                borderRadius: R.pill,
                paddingHorizontal: compact ? 12 : 16,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            {a.loading ? (
              <ActivityIndicator size="small" color={fg} />
            ) : (
              <MDIcon name={a.icon as any} size={19} color={fg} />
            )}
            {a.label || a.count != null ? (
              <AppText
                numberOfLines={1}
                style={{
                  fontSize: compact ? 12 : 13,
                  lineHeight: compact ? 16 : 18,
                  fontWeight: '600',
                  color: fg,
                  marginLeft: a.label || a.count != null ? (compact ? 5 : 7) : 0,
                }}>
                {a.label ?? a.count}
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 10,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
    paddingHorizontal: 16,
  },
});

export default memo(ActionRow);
