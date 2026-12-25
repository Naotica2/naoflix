import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from './useTheme';
import AppText from './AppText';

export interface SegmentItem {
  key: string;
  label: string;
}

export interface SegmentedControlProps {
  items: SegmentItem[];
  value: string;
  onChange: (key: string) => void;
  scrollable?: boolean;
  style?: object;
}

/** Underline tabs ala streaming app (bukan pill kotak Material). */
function SegmentedControl({
  items,
  value,
  onChange,
  scrollable = true,
  style,
}: SegmentedControlProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {items.map(item => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
            style={styles.tab}>
            <AppText
              numberOfLines={1}
              style={{
                fontSize: 14,
                lineHeight: 20,
                fontWeight: active ? '700' : '500',
                color: active ? colors.textPrimary : colors.textSecondary,
              }}>
              {item.label}
            </AppText>
            {active ? (
              <View style={[styles.indicator, { backgroundColor: colors.accent }]} />
            ) : null}
          </Pressable>
        );
      })}
    </>
  );

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={style}>
        {content}
      </ScrollView>
    );
  }
  return <View style={[styles.row, style]}>{content}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  tab: {
    paddingHorizontal: 14,
    paddingTop: 9,
    paddingBottom: 11,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
    height: 2.5,
    borderRadius: 2,
  },
});

export default memo(SegmentedControl);
