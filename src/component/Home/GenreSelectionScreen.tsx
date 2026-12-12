import MaterialIcon from '@react-native-vector-icons/material-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../../misc/LanguageContext';
import { RootStackNavigator } from '../../types/navigation';
import AnimeAPI from '../../utils/AnimeAPI';
import { GenreBucket, getGenreVisualMeta } from '../../utils/genreVisuals';
import { OTAKUDESU_GENRES } from '../../utils/scrapers/animeindo';
import { COMICS_GENRES, getActiveComicSource, getComicsGenres } from '../../utils/scrapers/comicsv2';
import {
  ANIME_SOURCE_LABELS,
  AnimeSourceId,
  COMIC_SOURCE_LABELS,
  ComicSourceId,
  getActiveAnimeSource,
  getSourceVersion,
} from '../../utils/sourcePreferences';
import GenreBentoCard, { GenreOptionItem } from '../misc/GenreBentoCard';

const GENRE_BUCKETS: { key: GenreBucket; labelKey: string }[] = [
  { key: 'all', labelKey: 'browse.genreGroupAll' },
  { key: 'popular', labelKey: 'browse.genreGroupPopular' },
  { key: 'action', labelKey: 'browse.genreGroupAction' },
  { key: 'story', labelKey: 'browse.genreGroupLife' },
  { key: 'other', labelKey: 'browse.genreGroupOther' },
];

type Props = NativeStackScreenProps<RootStackNavigator, 'GenreSelectionScreen'>;

export default function GenreSelectionScreen({ navigation, route }: Props) {
  const { type } = route.params;
  const isDark = useColorScheme() === 'dark';
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const [searchQuery, setSearchQuery] = useState('');
  const [bucket, setBucket] = useState<GenreBucket>('all');
  const [genres, setGenres] = useState<GenreOptionItem[]>(
    type === 'anime' ? OTAKUDESU_GENRES : COMICS_GENRES,
  );
  const [activeAnimeSource, setActiveAnimeSource] = useState<AnimeSourceId>('otakudesu');
  const [activeComicSource, setActiveComicSource] = useState<ComicSourceId>('komiku');
  const [loading, setLoading] = useState(false);
  const loadedVersionRef = useRef(-1);

  const maxContentWidth = Math.min(windowWidth - insets.left - insets.right, 1040);
  const horizontalPad = windowWidth >= 600 ? 20 : 14;
  const usableWidth = Math.max(240, maxContentWidth - horizontalPad * 2);
  const cols = windowWidth >= 840 ? 4 : windowWidth >= 540 ? 3 : 2;
  const gap = 10;
  const cardWidth = Math.floor((usableWidth - gap * (cols - 1)) / cols);

  useFocusEffect(
    useCallback(() => {
      const currentVersion = getSourceVersion();
      if (loadedVersionRef.current === currentVersion) {
        return;
      }

      const controller = new AbortController();
      let isMounted = true;
      setLoading(true);

      if (type === 'anime') {
        Promise.all([
          getActiveAnimeSource(),
          AnimeAPI.getAllGenres(controller.signal).catch(() => OTAKUDESU_GENRES),
        ])
          .then(([src, fetched]) => {
            if (!isMounted) return;
            loadedVersionRef.current = currentVersion;
            setActiveAnimeSource(src);
            if (Array.isArray(fetched) && fetched.length > 0) {
              setGenres(fetched);
            }
          })
          .finally(() => {
            if (isMounted) setLoading(false);
          });
      } else {
        Promise.all([
          getActiveComicSource(),
          getComicsGenres(controller.signal).catch(() => COMICS_GENRES),
        ])
          .then(([src, fetched]) => {
            if (!isMounted) return;
            loadedVersionRef.current = currentVersion;
            setActiveComicSource(src);
            if (Array.isArray(fetched) && fetched.length > 0) {
              setGenres(fetched);
            }
          })
          .finally(() => {
            if (isMounted) setLoading(false);
          });
      }

      return () => {
        isMounted = false;
        controller.abort();
      };
    }, [type]),
  );

  const title = type === 'anime' ? t('browse.genreAnimeTitle') : t('browse.genreComicsTitle');
  const sourceLabel =
    type === 'anime'
      ? ANIME_SOURCE_LABELS[activeAnimeSource]
      : COMIC_SOURCE_LABELS[activeComicSource];

  const filteredGenres = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return genres.filter(g => {
      if (q && !g.name.toLowerCase().includes(q)) return false;
      if (bucket !== 'all') {
        const meta = getGenreVisualMeta(g.name, g.slug);
        if (meta.bucket !== bucket) return false;
      }
      return true;
    });
  }, [bucket, genres, searchQuery]);

  const handleSelectGenre = useCallback(
    (genre: GenreOptionItem) => {
      navigation.navigate('SeeMore', {
        type: type === 'anime' ? 'AnimeGenre' : 'ComicsGenre',
        genre: genre.slug,
        genreName: genre.name,
      });
    },
    [navigation, type],
  );

  const subtitleLabel = useMemo(() => t('browse.tapToExploreGenre'), [t]);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.container, { backgroundColor: isDark ? '#09090d' : '#f8fafc' }]}>
      <View style={[styles.shell, { maxWidth: maxContentWidth }]}>
        {/* Header Bar */}
        <View style={[styles.headerBar, { paddingHorizontal: horizontalPad }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={8}
            style={[
              styles.backBtn,
              {
                backgroundColor: isDark ? '#141418' : '#ffffff',
                borderColor: isDark ? '#24242b' : '#e2e8f0',
              },
            ]}>
            <MaterialIcon name="arrow-back" size={20} color={isDark ? '#f4f4f6' : '#0f172a'} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text
              style={[styles.headerTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}
              numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.headerSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              {t('browse.genreCatalogSource', { source: sourceLabel })} •{' '}
              {t('browse.genresCount', { count: filteredGenres.length })}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate('Utils', { screen: 'ExtensionManager' })}
            activeOpacity={0.78}
            style={[
              styles.sourceBtn,
              {
                backgroundColor: isDark ? '#141418' : '#ffffff',
                borderColor: isDark ? '#24242b' : '#e2e8f0',
              },
            ]}>
            {loading ? (
              <ActivityIndicator size="small" color="#3b82f6" />
            ) : (
              <MaterialIcon name="swap-horiz" size={18} color="#3b82f6" />
            )}
          </TouchableOpacity>
        </View>

        {/* Search Input + Mood Buckets */}
        <View style={{ paddingHorizontal: horizontalPad }}>
          <View
            style={[
              styles.searchWrap,
              {
                backgroundColor: isDark ? '#141418' : '#ffffff',
                borderColor: isDark ? '#24242b' : '#e2e8f0',
              },
            ]}>
            <MaterialIcon name="search" size={19} color={isDark ? '#71717a' : '#64748b'} />
            <TextInput
              style={[styles.searchInput, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
              placeholder={t('browse.searchGenrePlaceholder')}
              placeholderTextColor={isDark ? '#71717a' : '#94a3b8'}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={6}>
                <MaterialIcon name="close" size={17} color={isDark ? '#a1a1aa' : '#64748b'} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.bucketRow}>
            {GENRE_BUCKETS.map(b => {
              const active = bucket === b.key;
              return (
                <TouchableOpacity
                  key={b.key}
                  activeOpacity={0.75}
                  onPress={() => setBucket(b.key)}
                  style={[
                    styles.bucketChip,
                    {
                      backgroundColor: active
                        ? '#2563eb'
                        : isDark
                        ? '#141418'
                        : '#ffffff',
                      borderColor: active
                        ? '#2563eb'
                        : isDark
                        ? '#27272a'
                        : '#e2e8f0',
                    },
                  ]}>
                  <Text
                    style={[
                      styles.bucketText,
                      { color: active ? '#ffffff' : isDark ? '#cbd5e1' : '#475569' },
                    ]}>
                    {t(b.labelKey as any)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: horizontalPad,
            paddingTop: 4,
            paddingBottom: 32,
          }}>
          {filteredGenres.length > 0 ? (
            <View style={[styles.grid, { gap }]}>
              {filteredGenres.map(g => (
                <GenreBentoCard
                  key={`${g.slug}-${g.name}`}
                  genre={g}
                  width={cardWidth}
                  isDark={isDark}
                  subtitleText={subtitleLabel}
                  onPress={handleSelectGenre}
                />
              ))}
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <MaterialIcon name="search-off" size={32} color={isDark ? '#52525b' : '#94a3b8'} />
              <Text style={[styles.emptyText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                {t('browse.genreNotFound')}
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  shell: { flex: 1, width: '100%', alignSelf: 'center' },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    paddingBottom: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  sourceBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  bucketRow: {
    flexDirection: 'row',
    gap: 7,
    paddingBottom: 12,
  },
  bucketChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  bucketText: {
    fontSize: 12,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emptyBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
