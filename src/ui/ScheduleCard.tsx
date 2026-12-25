import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';
import ImageLoading from '../component/misc/ImageLoading';

export interface ScheduleCardProps {
  title: string;
  imageUrl?: string | null;
  episodeLabel?: string;
  timeLabel?: string;
  onPress?: () => void;
  width?: number;
}

function ScheduleCard({
  title,
  imageUrl,
  episodeLabel,
  timeLabel,
  onPress,
  width = 108,
}: ScheduleCardProps) {
  const { colors } = useTheme();
  const h = Math.round(width * 1.42);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.85 : 1 }]}>
      <View
        style={[
          styles.poster,
          { width, height: h, borderRadius: R.md, backgroundColor: colors.surface2 },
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
        <LinearGradient
          colors={['transparent', 'rgba(4,8,15,0.82)']}
          style={styles.scrim}
          pointerEvents="none"
        />
        <View style={styles.badges}>
          {episodeLabel ? (
            <View style={[styles.epBadge, { backgroundColor: colors.accent }]}>
              <AppText numberOfLines={1} style={styles.badgeText}>
                {episodeLabel}
              </AppText>
            </View>
          ) : null}
          {timeLabel ? (
            <View style={styles.timeBadge}>
              <AppText numberOfLines={1} style={styles.badgeText}>
                {timeLabel}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
      <AppText numberOfLines={2} style={styles.title}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  poster: { overflow: 'hidden', position: 'relative' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '48%' },
  badges: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  epBadge: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, flexShrink: 1 },
  timeBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(4,8,15,0.78)',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '600' },
  title: { fontSize: 12, lineHeight: 16, fontWeight: '600', marginTop: 6 },
});

export default memo(ScheduleCard);
