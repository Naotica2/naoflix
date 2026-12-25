import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../../misc/LanguageContext';
import { RootStackNavigator } from '../../types/navigation';
import AnimeAPI from '../../utils/AnimeAPI';
import { GenreBucket, getGenreVisualMeta } from '../../utils/genreVisuals';
import { OTAKUDESU_GENRES } from '../../utils/scrapers/animeindo';
import {
  COMICS_GENRES,
  getActiveComicSource,
  getComicsGenres,
} from '../../utils/scrapers/comicsv2';
import {
  ANIME_SOURCE_LABELS,
  AnimeSourceId,
  COMIC_SOURCE_LABELS,
  ComicSourceId,
  getActiveAnimeSource,
  getSourceVersion,
} from '../../utils/sourcePreferences';
import GenreBentoCard, { GenreOptionItem } from '../misc/GenreBentoCard';
import { AppBar, AppText, Chip, EmptyState, IconButton, SearchField, useTheme } from '../../ui';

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
  const { colors, isDark } = useTheme();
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
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View style={[styles.shell, { maxWidth: maxContentWidth }]}>
        <AppBar
          title={title}
          showBack
          onBack={() => navigation.goBack()}
          right={
            <IconButton
              icon="swap-horizontal"
              variant="surface"
              onPress={() => navigation.navigate('Utils', { screen: 'ExtensionManager' })}
              accessibilityLabel={t('browse.switchSource')}
            />
          }
        />

        <View style={{ paddingHorizontal: horizontalPad, paddingTop: 2 }}>
          <AppText variant="meta" color="secondary">
            {t('browse.genreCatalogSource', { source: sourceLabel })} •{' '}
            {t('browse.genresCount', { count: filteredGenres.length })}
          </AppText>
          <View style={{ marginTop: 10, marginBottom: 10 }}>
            <SearchField
              value={searchQuery}
              onChangeText={setSearchQuery}
              onClear={() => setSearchQuery('')}
              placeholder={t('browse.searchGenrePlaceholder')}
            />
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
            {GENRE_BUCKETS.map(b => (
              <Chip
                key={b.key}
                label={t(b.labelKey as any)}
                active={bucket === b.key}
                onPress={() => setBucket(b.key)}
              />
            ))}
          </ScrollView>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: horizontalPad,
            paddingTop: 4,
            paddingBottom: 32,
          }}>
          {loading && filteredGenres.length === 0 ? (
            <View style={{ paddingVertical: 48, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : filteredGenres.length > 0 ? (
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
            <EmptyState icon="tag-off-outline" title={t('browse.genreNotFound')} />
          )}
        </ScrollView>
      </View>
    </View>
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
    fontWeight: '600',
    letterSpacing: 0,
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
    fontWeight: '600',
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
