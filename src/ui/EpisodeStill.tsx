import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AppText from './AppText';
import { useTheme } from './useTheme';
import ImageLoading from '../component/misc/ImageLoading';

export interface EpisodeStillProps {
  artworkUrl?: string | null;
  seed?: string;
  label?: string;
  timestamp?: string;
  vignette?: boolean;
}

const TINTS: [string, string][] = [
  ['rgba(47,107,255,0.20)', 'rgba(5,6,8,0.86)'],
  ['rgba(16,185,129,0.17)', 'rgba(5,6,8,0.86)'],
  ['rgba(245,165,36,0.16)', 'rgba(5,6,8,0.86)'],
  ['rgba(168,85,247,0.18)', 'rgba(5,6,8,0.86)'],
  ['rgba(244,63,94,0.16)', 'rgba(5,6,8,0.86)'],
  ['rgba(14,165,233,0.18)', 'rgba(5,6,8,0.86)'],
];

export function episodeSeedHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

/**
 * Still episode: pakai artwork seri dengan crop/zoom/tint yang benar-benar berbeda
 * tiap episode (deterministik dari seed). Tidak menambah request gambar baru.
 */
function EpisodeStill({
  artworkUrl,
  seed = '',
  label,
  timestamp,
  vignette = true,
}: EpisodeStillProps) {
  const { colors } = useTheme();
  const h = episodeSeedHash(seed || label || 'episode');
  const scale = 1.78 + (h % 5) * 0.16;
  const shiftX = (((h >> 4) % 7) - 3) * 11;
  const shiftY = (((h >> 7) % 5) - 2) * 6;
  const flip = (h & 1) === 1 ? -1 : 1;
  const [tintTop, tintBottom] = TINTS[h % TINTS.length];

  if (!artworkUrl) {
    return (
      <LinearGradient
        colors={['#141821', '#1F2430']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}>
        <View style={styles.center}>
          {label ? (
            <AppText style={styles.fallbackLabel} numberOfLines={1}>
              {label}
            </AppText>
          ) : null}
        </View>
      </LinearGradient>
    );
  }

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface2 }]}>
      <ImageLoading
        source={{ uri: artworkUrl }}
        fallbackSearchTitle=""
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              { scale },
              { scaleX: flip },
              { translateX: shiftX },
              { translateY: shiftY },
            ],
          },
        ]}
        resizeMode="cover"
        displayLoading={false}
      />
      <LinearGradient
        colors={[tintTop, 'rgba(5,6,8,0.10)', tintBottom]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {vignette ? <View style={styles.vignette} pointerEvents="none" /> : null}
      {timestamp ? (
        <View style={styles.timestampBadge}>
          <AppText style={styles.timestampText}>{timestamp}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
  },
  vignette: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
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
});

export default memo(EpisodeStill);
