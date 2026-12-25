import React, { memo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';
import ProgressBar from './ProgressBar';
import ImageLoading from '../component/misc/ImageLoading';

export interface PosterCardProps {
  title: string;
  imageUrl?: string | null;
  badge?: string;
  meta?: string;
  progress?: number;
  width?: number;
  onPress?: () => void;
}

function PosterCard({ title, imageUrl, badge, meta, progress, width, onPress }: PosterCardProps) {
  const { colors } = useTheme();
  const { width: sw } = useWindowDimensions();
  const w = width ?? Math.max(112, Math.min(140, Math.round((sw - 32 - 16) / 2.8)));
  const h = Math.round(w * 1.45);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [{ width: w, opacity: pressed ? 0.85 : 1 }]}>
      <View
        style={[
          styles.cover,
          { width: w, height: h, borderRadius: R.sm, backgroundColor: colors.surface2 },
        ]}>
        {imageUrl ? (
          <ImageLoading
            source={{ uri: imageUrl }}
            fallbackSearchTitle={title}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            displayLoading={false}
          />
        ) : null}
        {badge ? (
          <View style={styles.badge}>
            <AppText style={styles.badgeText} numberOfLines={1}>
              {badge}
            </AppText>
          </View>
        ) : null}
        {progress != null && progress > 0 ? (
          <ProgressBar value={progress} height={3} style={styles.progress} />
        ) : null}
      </View>
      <AppText numberOfLines={2} style={[styles.title, { color: colors.textPrimary }]}>
        {title}
      </AppText>
      {meta ? (
        <AppText numberOfLines={1} color="secondary" style={styles.meta}>
          {meta}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cover: { overflow: 'hidden', position: 'relative' },
  badge: {
    position: 'absolute',
    top: 6,
    left: 6,
    maxWidth: '86%',
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, lineHeight: 13, fontWeight: '600' },
  progress: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 },
  title: { fontSize: 12.5, lineHeight: 17, fontWeight: '600', marginTop: 6 },
  meta: { fontSize: 11.5, lineHeight: 15, marginTop: 1 },
});

export default memo(PosterCard);
