import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './useTheme';
import { layout } from './tokens';
import AppText from './AppText';

export interface NavItem {
  key: string;
  label: string;
  icon: string;
  iconOutline?: string;
  badge?: number;
}

export interface BottomNavProps {
  items: NavItem[];
  activeKey: string;
  onSelect: (key: string) => void;
}

/** Bottom navigation minimal ala streaming app: tanpa pill, aktif putih, non-aktif muted. */
function BottomNav({ items, activeKey, onSelect }: BottomNavProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: colors.canvas,
          borderTopColor: colors.hairline,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}>
      <View style={styles.row}>
        {items.map(item => {
          const active = item.key === activeKey;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
              onPress={() => onSelect(item.key)}
              style={styles.item}>
              <View style={styles.iconWrap}>
                <MDIcon
                  name={(active ? item.icon : item.iconOutline || item.icon) as any}
                  size={24}
                  color={active ? colors.textPrimary : colors.textMuted}
                />
                {item.badge ? (
                  <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                    <AppText
                      color="onAccent"
                      style={{ fontSize: 9, lineHeight: 11, fontWeight: '700' }}>
                      {item.badge > 99 ? '99+' : item.badge}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={{
                  fontSize: 10.5,
                  lineHeight: 13,
                  marginTop: 3,
                  letterSpacing: 0.1,
                  fontWeight: active ? '700' : '500',
                  color: active ? colors.textPrimary : colors.textMuted,
                }}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 9 },
  row: { flexDirection: 'row', alignItems: 'center', height: layout.bottomNavHeight - 14 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  iconWrap: { width: 30, height: 26, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    right: -8,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default memo(BottomNav);
