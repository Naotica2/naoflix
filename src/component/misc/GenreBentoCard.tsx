import MaterialIcon from '@react-native-vector-icons/material-icons';
import React, { memo, useCallback, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getGenreVisualMeta } from '../../utils/genreVisuals';

export interface GenreOptionItem {
  name: string;
  slug: string;
}

const GenreBentoCard = memo(function GenreBentoCard({
  genre,
  width,
  isDark,
  subtitleText,
  onPress,
}: {
  genre: GenreOptionItem;
  width: number;
  isDark: boolean;
  subtitleText: string;
  onPress: (g: GenreOptionItem) => void;
}) {
  const meta = useMemo(
    () => getGenreVisualMeta(genre.name, genre.slug),
    [genre.name, genre.slug],
  );

  const handlePress = useCallback(() => {
    onPress(genre);
  }, [genre, onPress]);

  return (
    <TouchableOpacity
      activeOpacity={0.76}
      onPress={handlePress}
      style={[
        styles.card,
        {
          width,
          backgroundColor: isDark ? '#141418' : '#ffffff',
          borderColor: isDark ? '#24242b' : '#e2e8f0',
        },
      ]}>
      <View
        style={[
          styles.iconBadge,
          { backgroundColor: isDark ? meta.tintDark : meta.tintLight },
        ]}>
        <MaterialIcon name={meta.icon as any} size={19} color={meta.accent} />
      </View>
      <View style={styles.textWrap}>
        <Text
          style={[styles.title, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
          numberOfLines={1}>
          {genre.name}
        </Text>
        <Text
          style={[styles.subtitle, { color: isDark ? '#71717a' : '#64748b' }]}
          numberOfLines={1}>
          {subtitleText}
        </Text>
      </View>
      <MaterialIcon name="chevron-right" size={16} color={isDark ? '#52525b' : '#cbd5e1'} />
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 10.5,
    marginTop: 1,
  },
});

export default GenreBentoCard;
