import React, { memo, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './useTheme';
import { layout } from './tokens';
import IconButton from './IconButton';
import AppText from './AppText';

export interface AppBarProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  left?: ReactNode;
  right?: ReactNode;
  transparent?: boolean;
}

function AppBar({ title, subtitle, showBack, onBack, left, right, transparent }: AppBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const leftNode = showBack ? (
    <IconButton icon="arrow-left" onPress={onBack} accessibilityLabel="Kembali" size={44} />
  ) : (
    left
  );
  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: transparent ? 'transparent' : colors.canvas,
      }}>
      <View style={styles.row}>
        {leftNode}
        {title ? (
          <View style={styles.title}>
            <AppText variant="title2" numberOfLines={1}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" color="secondary" numberOfLines={1}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={styles.right}>{right}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: layout.topBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  title: { flex: 1, minWidth: 0, marginLeft: 4, justifyContent: 'center' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0, maxWidth: '48%' },
});

export default memo(AppBar);
