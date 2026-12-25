import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';
import ProgressBar from './ProgressBar';
import EpisodeStill from './EpisodeStill';
import ImageLoading from '../component/misc/ImageLoading';

export interface EpisodeRowProps {
  title: string;
  meta?: string;
  numberLabel?: string;
  thumbnailUrl?: string | null;
  progress?: number;
  watched?: boolean;
  trailingIcon?: string;
  trailingColor?: string;
  onPress?: () => void;
  showDivider?: boolean;
  /** seed unik per episode untuk variasi still */
  seed?: string;
  placeholderLabel?: string;
  /** artwork seri untuk cuplikan episode saat thumbnailUrl tidak tersedia */
  artworkUrl?: string | null;
}

function EpisodeRow({
  title,
  meta,
  numberLabel,
  thumbnailUrl,
  progress,
  watched,
  trailingIcon,
  trailingColor,
  onPress,
  showDivider = true,
  seed,
  placeholderLabel,
  artworkUrl,
}: EpisodeRowProps) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          paddingHorizontal: spacing.lg,
          paddingVertical: 10,
          borderBottomWidth: showDivider ? StyleSheet.hairlineWidth : 0,
          borderBottomColor: colors.hairline,
          opacity: pressed ? 0.75 : watched ? 0.55 : 1,
        },
      ]}>
      <View style={[styles.thumb, { borderRadius: R.sm, backgroundColor: colors.surface2 }]}>
        {thumbnailUrl ? (
          <ImageLoading
            source={{ uri: thumbnailUrl }}
            fallbackSearchTitle={title}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            displayLoading={false}
          />
        ) : (
          <EpisodeStill
            artworkUrl={artworkUrl}
            seed={seed || `${title}-${numberLabel || ''}`}
            label={placeholderLabel || numberLabel}
          />
        )}
        {numberLabel ? (
          <View style={styles.numBadge}>
            <AppText style={styles.numText}>{numberLabel}</AppText>
          </View>
        ) : null}
        {progress != null && progress > 0 ? (
          <ProgressBar value={progress} height={3} style={styles.progress} />
        ) : null}
      </View>
      <View style={styles.info}>
        <AppText variant="bodyMedium" numberOfLines={1}>
          {title}
        </AppText>
        {meta ? (
          <AppText variant="meta" color="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
            {meta}
          </AppText>
        ) : null}
      </View>
      {trailingIcon ? (
        <MDIcon
          name={trailingIcon as any}
          size={20}
          color={trailingColor || (watched ? colors.accentText : colors.textMuted)}
          style={{ marginLeft: spacing.sm }}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 112, height: 63, overflow: 'hidden', position: 'relative' },
  numBadge: {
    position: 'absolute',
    left: 5,
    bottom: 5,
    backgroundColor: 'rgba(0,0,0,0.76)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  numText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '700' },
  progress: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 },
  info: { flex: 1, marginLeft: 12, minWidth: 0 },
});

export default memo(EpisodeRow);
