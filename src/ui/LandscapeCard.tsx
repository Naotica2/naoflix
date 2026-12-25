import React, { memo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';
import ProgressBar from './ProgressBar';
import ImageLoading from '../component/misc/ImageLoading';
import EpisodeStill from './EpisodeStill';

export interface LandscapeCardProps {
  title: string;
  imageUrl?: string | null;
  badge?: string;
  meta?: string;
  progress?: number;
  width?: number;
  onPress?: () => void;
  /** Tampilkan still episode (crop artwork unik) bukan cover biasa */
  stillArtworkUrl?: string | null;
  stillSeed?: string;
  /** URL screenshot episode asli (ani.zip) */
  stillUrl?: string | null;
  timestampLabel?: string;
  /** Film/series tanpa still episode: tampilkan poster utuh di atas backdrop gelap */
  posterFallback?: boolean;
}

function LandscapeCard({
  title,
  imageUrl,
  badge,
  meta,
  progress,
  width,
  onPress,
  stillArtworkUrl,
  stillSeed,
  stillUrl,
  timestampLabel,
  posterFallback,
}: LandscapeCardProps) {
  const { colors } = useTheme();
  const { width: sw } = useWindowDimensions();
  const w = width ?? Math.max(216, Math.min(292, Math.round(sw * 0.66)));
  const h = Math.round((w * 9) / 16);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [{ width: w, opacity: pressed ? 0.85 : 1 }]}>
      <View
        style={[
          styles.thumb,
          { width: w, height: h, borderRadius: R.md, backgroundColor: colors.surface2 },
        ]}>
        {stillUrl ? (
          <>
            <ImageLoading
              source={{ uri: stillUrl }}
              fallbackSearchTitle={title}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              displayLoading={false}
            />
            {timestampLabel ? (
              <View style={styles.timestampBadge}>
                <AppText style={styles.timestampText}>{timestampLabel}</AppText>
              </View>
            ) : null}
          </>
        ) : posterFallback && imageUrl ? (
          <>
            <ImageLoading
              source={{ uri: imageUrl }}
              fallbackSearchTitle={title}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              displayLoading={false}
            />
            <View style={styles.posterBackdropScrim} pointerEvents="none" />
            <ImageLoading
              source={{ uri: imageUrl }}
              fallbackSearchTitle={title}
              style={styles.posterContain}
              resizeMode="contain"
              displayLoading={false}
            />
            {timestampLabel ? (
              <View style={styles.timestampBadge}>
                <AppText style={styles.timestampText}>{timestampLabel}</AppText>
              </View>
            ) : null}
          </>
        ) : stillSeed || stillArtworkUrl ? (
          <EpisodeStill
            artworkUrl={stillArtworkUrl || imageUrl}
            seed={stillSeed || title}
            label={badge}
            timestamp={timestampLabel}
          />
        ) : imageUrl ? (
          <ImageLoading
            source={{ uri: imageUrl }}
            fallbackSearchTitle={title}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            displayLoading={false}
          />
        ) : null}
        {badge ? (
          <View style={[styles.badge, timestampLabel && styles.badgeTopLeft]}>
            <AppText numberOfLines={1} style={styles.badgeText}>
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
  thumb: { overflow: 'hidden', position: 'relative' },
  badge: {
    position: 'absolute',
    right: 7,
    bottom: 8,
    backgroundColor: 'rgba(0,0,0,0.78)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
  },
  badgeTopLeft: {
    right: undefined,
    bottom: undefined,
    top: 7,
    left: 7,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, lineHeight: 13, fontWeight: '600' },
  posterBackdropScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5,6,8,0.80)',
  },
  posterContain: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 0,
    right: 0,
  },
  timestampBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    backgroundColor: 'rgba(5,6,8,0.82)',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  timestampText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progress: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 },
  title: { fontSize: 13.5, lineHeight: 19, fontWeight: '600', marginTop: 6 },
  meta: { fontSize: 11.5, lineHeight: 15, marginTop: 1 },
});

export default memo(LandscapeCard);
