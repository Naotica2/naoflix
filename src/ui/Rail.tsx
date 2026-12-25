import React, { memo } from 'react';
import { FlatList, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from './useTheme';
import SectionHeader from './SectionHeader';
import Skeleton from './Skeleton';
import AppText from './AppText';

export interface RailProps<T> {
  title: string;
  data?: T[] | null;
  renderItem: (item: T, index: number) => React.ReactElement;
  keyExtractor?: (item: T, index: number) => string;
  loading?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  emptyText?: string;
  skeletonCount?: number;
  style?: ViewStyle;
  itemSeparator?: number;
}

function Rail<T>({
  title,
  data,
  renderItem,
  keyExtractor,
  loading,
  actionLabel,
  onAction,
  emptyText = 'Belum ada konten.',
  skeletonCount = 3,
  style,
  itemSeparator = 12,
}: RailProps<T>) {
  const { spacing } = useTheme();
  const showSkeleton = loading || data == null;
  const items = data || [];
  return (
    <View style={style}>
      <SectionHeader title={title} actionLabel={actionLabel} onAction={onAction} />
      {showSkeleton ? (
        <View style={[styles.skeletonRow, { paddingHorizontal: spacing.lg }]}>
          {Array.from({ length: skeletonCount }).map((_, i) => (
            <View key={i} style={{ marginRight: itemSeparator }}>
              <Skeleton width={104} height={148} radius="md" />
              <Skeleton width={84} height={12} style={{ marginTop: 8 }} />
            </View>
          ))}
        </View>
      ) : items.length === 0 ? (
        <AppText color="muted" style={{ paddingHorizontal: spacing.lg, paddingVertical: 10 }}>
          {emptyText}
        </AppText>
      ) : (
        <FlatList
          horizontal
          data={items}
          renderItem={({ item, index }) => renderItem(item, index)}
          keyExtractor={(item, index) =>
            keyExtractor ? keyExtractor(item, index) : String((item as any)?.id ?? index)
          }
          showsHorizontalScrollIndicator={false}
          removeClippedSubviews
          initialNumToRender={4}
          windowSize={5}
          contentContainerStyle={{ paddingHorizontal: spacing.lg }}
          ItemSeparatorComponent={() => <View style={{ width: itemSeparator }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonRow: { flexDirection: 'row', overflow: 'hidden' },
});

export default memo(Rail) as typeof Rail;
