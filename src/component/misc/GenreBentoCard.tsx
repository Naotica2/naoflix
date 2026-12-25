import MaterialIcon from '@react-native-vector-icons/material-icons';
import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { getGenreVisualMeta } from '../../utils/genreVisuals';
import { AppText, radius as R, useTheme } from '../../ui';

export interface GenreOptionItem {
  name: string;
  slug: string;
}

const GenreBentoCard = memo(function GenreBentoCard({
  genre,
  width,
  subtitleText,
  onPress,
}: {
  genre: GenreOptionItem;
  width: number;
  isDark?: boolean;
  subtitleText: string;
  onPress: (g: GenreOptionItem) => void;
}) {
  const { colors } = useTheme();
  const meta = useMemo(() => getGenreVisualMeta(genre.name, genre.slug), [genre.name, genre.slug]);

  const handlePress = useCallback(() => {
    onPress(genre);
  }, [genre, onPress]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={genre.name}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        {
          width,
          backgroundColor: colors.surface1,
          borderColor: colors.hairline,
          borderRadius: R.md,
          opacity: pressed ? 0.78 : 1,
        },
      ]}>
      <View style={[styles.iconBadge, { backgroundColor: colors.accentSoft, borderRadius: R.sm }]}>
        <MaterialIcon name={meta.icon as any} size={19} color={colors.accentText} />
      </View>
      <View style={styles.textWrap}>
        <AppText numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, fontWeight: '600' }}>
          {genre.name}
        </AppText>
        <AppText variant="caption" color="muted" numberOfLines={1} style={{ marginTop: 1 }}>
          {subtitleText}
        </AppText>
      </View>
      <MaterialIcon name="chevron-right" size={16} color={colors.textMuted} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  textWrap: { flex: 1, minWidth: 0 },
  iconBadge: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default GenreBentoCard;
