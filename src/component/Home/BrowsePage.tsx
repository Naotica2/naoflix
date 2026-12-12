import MaterialIcon from '@react-native-vector-icons/material-icons';
import { StackActions, useFocusEffect, useRoute } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  InteractionManager,
  Keyboard,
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
import { supabase } from '../../config/supabaseClient';
import { useLanguage } from '../../misc/LanguageContext';
import { NewAnimeList, SearchAnimeList } from '../../types/anime';
import { FilmSearchItem } from '../../types/film';
import AnimeAPI from '../../utils/AnimeAPI';
import { DatabaseManager } from '../../utils/DatabaseManager';
import { FilmAPI } from '../../utils/FilmAPI';
import { GenreBucket, getGenreVisualMeta } from '../../utils/genreVisuals';
import { getLevelColor } from '../../utils/LevelSystem';
import { OTAKUDESU_GENRES } from '../../utils/scrapers/animeindo';
import {
  COMICS_GENRES,
  ComicsSearch,
  comicsSearch,
  getActiveComicSource,
  getComicsByGenre,
  getComicsGenres,
  LatestComicsRelease,
} from '../../utils/scrapers/comicsv2';
import {
  browseGenreCache,
  browseSearchCache,
  getCachedTrendingFilms,
  setCachedTrendingFilms,
} from '../../utils/searchSessionCache';
import {
  ANIME_SOURCE_LABELS,
  AnimeSourceId,
  COMIC_SOURCE_LABELS,
  ComicSourceId,
  getActiveAnimeSource,
  getSourceVersion,
} from '../../utils/sourcePreferences';
import ForumImage from '../Forum/ForumImage';
import GenreBentoCard, { GenreOptionItem } from '../misc/GenreBentoCard';
import ImageLoading from '../misc/ImageLoading';

type ContentType = 'anime' | 'film' | 'manga' | 'akun';

type GenreItem = GenreOptionItem;

interface SelectedGenreState {
  tab: 'anime' | 'manga';
  genre: GenreItem;
}

const ANIME_QUICK_SEARCHES = ['One Piece', 'Naruto', 'Frieren', 'Solo Leveling', 'Jujutsu Kaisen'];
const FILM_QUICK_DISCOVER: { label: string; icon: string; query: string }[] = [
  { label: 'Box Office', icon: 'star', query: 'Box Office' },
  { label: 'TV Series', icon: 'live-tv', query: 'TV Series' },
  { label: 'Action', icon: 'local-fire-department', query: 'Action' },
  { label: 'Horror', icon: 'dark-mode', query: 'Horror' },
  { label: 'Drama', icon: 'theater-comedy', query: 'Drama' },
  { label: 'Sci-Fi', icon: 'rocket-launch', query: 'Sci-Fi' },
  { label: 'Thriller', icon: 'warning', query: 'Thriller' },
];
const COMIC_QUICK_SEARCHES = ['Solo Leveling', 'Lookism', 'Omniscient Reader', 'Magic Emperor'];

const GENRE_BUCKETS: { key: GenreBucket; labelKey: string }[] = [
  { key: 'all', labelKey: 'browse.genreGroupAll' },
  { key: 'popular', labelKey: 'browse.genreGroupPopular' },
  { key: 'action', labelKey: 'browse.genreGroupAction' },
  { key: 'story', labelKey: 'browse.genreGroupLife' },
  { key: 'other', labelKey: 'browse.genreGroupOther' },
];

const SKELETON_PLACEHOLDERS = [0, 1, 2, 3, 4];

function loadRecentSearches(): string[] {
  try {
    const raw = DatabaseManager.getSync('searchHistory');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistRecentSearches(list: string[]) {
  try {
    DatabaseManager.set('searchHistory', JSON.stringify(list.slice(0, 8)));
  } catch {}
}

// ============================================================================
// Memoized Result Cards
// ============================================================================

const BrowseAnimeCard = memo(function BrowseAnimeCard({
  item,
  isDark,
  navigation,
  isGridItem,
}: {
  item: SearchAnimeList;
  isDark: boolean;
  navigation: any;
  isGridItem?: boolean;
}) {
  const { t } = useLanguage();
  const statusLower = (item.status || '').toLowerCase();
  const isCompleted = statusLower.includes('complete') || statusLower.includes('tamat');

  const onPress = useCallback(() => {
    navigation.dispatch(
      StackActions.push('FromUrl', {
        title: item.title,
        link: item.animeUrl,
        type: 'anime',
        thumbnailUrl: item.thumbnailUrl,
      }),
    );
  }, [item.animeUrl, item.thumbnailUrl, item.title, navigation]);

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      style={[
        styles.resultCard,
        isGridItem && styles.resultCardGrid,
        {
          backgroundColor: isDark ? '#141418' : '#ffffff',
          borderColor: isDark ? '#24242b' : '#e2e8f0',
        },
      ]}
      onPress={onPress}>
      <ImageLoading
        source={{ uri: item.thumbnailUrl }}
        fallbackSearchTitle={item.title}
        style={styles.cardImage}
        resizeMode="cover"
      />
      <View style={styles.cardContent}>
        <Text
          style={[styles.cardTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
          numberOfLines={2}>
          {item.title}
        </Text>
        <View style={styles.badgeRow}>
          {item.status ? (
            <View
              style={[
                styles.tagBadge,
                {
                  backgroundColor: isCompleted
                    ? isDark
                      ? '#132a21'
                      : '#dcfce7'
                    : isDark
                    ? '#172554'
                    : '#dbeafe',
                },
              ]}>
              <Text
                style={[
                  styles.tagBadgeText,
                  {
                    color: isCompleted
                      ? isDark
                        ? '#34d399'
                        : '#166534'
                      : isDark
                      ? '#60a5fa'
                      : '#1d4ed8',
                  },
                ]}>
                {item.status}
              </Text>
            </View>
          ) : null}
          {item.rating && item.rating !== 'N/A' ? (
            <View style={[styles.tagBadge, { backgroundColor: isDark ? '#2a2211' : '#fef3c7' }]}>
              <Text style={[styles.tagBadgeText, { color: isDark ? '#fbbf24' : '#b45309' }]}>
                {t('browse.scoreBadge', { score: item.rating })}
              </Text>
            </View>
          ) : null}
        </View>
        {item.genres && item.genres.length > 0 ? (
          <Text
            style={[styles.cardSub, { color: isDark ? '#94a3b8' : '#64748b' }]}
            numberOfLines={1}>
            {item.genres.slice(0, 3).join(' • ')}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
});

const BrowseGenreMediaCard = memo(function BrowseGenreMediaCard({
  item,
  type,
  isDark,
  navigation,
  isGridItem,
}: {
  item: NewAnimeList | LatestComicsRelease;
  type: 'anime' | 'comics';
  isDark: boolean;
  navigation: any;
  isGridItem?: boolean;
}) {
  const isAnime = type === 'anime';
  const animeItem = item as NewAnimeList;
  const comicItem = item as LatestComicsRelease;
  const targetLink = isAnime ? animeItem.streamingLink : comicItem.detailUrl;
  const badgeText = isAnime ? animeItem.episode : comicItem.latestChapter || comicItem.type;
  const metaRight = isAnime ? animeItem.releaseDate : comicItem.type;

  const onPress = useCallback(() => {
    navigation.dispatch(
      StackActions.push('FromUrl', {
        title: item.title,
        link: targetLink,
        type,
        thumbnailUrl: item.thumbnailUrl,
      }),
    );
  }, [item.thumbnailUrl, item.title, navigation, targetLink, type]);

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      style={[
        styles.resultCard,
        isGridItem && styles.resultCardGrid,
        {
          backgroundColor: isDark ? '#141418' : '#ffffff',
          borderColor: isDark ? '#24242b' : '#e2e8f0',
        },
      ]}
      onPress={onPress}>
      <ImageLoading
        source={{ uri: item.thumbnailUrl }}
        fallbackSearchTitle={item.title}
        style={styles.cardImage}
        resizeMode="cover"
      />
      <View style={styles.cardContent}>
        <Text
          style={[styles.cardTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
          numberOfLines={2}>
          {item.title}
        </Text>
        <View style={styles.badgeRow}>
          {badgeText ? (
            <View
              style={[
                styles.tagBadge,
                { backgroundColor: isDark ? '#172554' : '#dbeafe' },
              ]}>
              <Text style={[styles.tagBadgeText, { color: isDark ? '#60a5fa' : '#1d4ed8' }]}>
                {badgeText}
              </Text>
            </View>
          ) : null}
          {metaRight ? (
            <Text style={[styles.metaText, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
              {metaRight}
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
});

const BrowseFilmCard = memo(function BrowseFilmCard({
  item,
  isDark,
  navigation,
  styleOverride,
}: {
  item: FilmSearchItem;
  isDark: boolean;
  navigation: any;
  styleOverride?: any;
}) {
  const { t } = useLanguage();
  const isTV = item.subjectType === 2 || item.type === 'TV';
  const posterUrl = item.poster || (item.cover as any)?.url;

  const onPress = useCallback(() => {
    navigation.dispatch(StackActions.push('FilmDetail', { data: item }));
  }, [item, navigation]);

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      style={[
        styles.resultCard,
        {
          backgroundColor: isDark ? '#141418' : '#ffffff',
          borderColor: isDark ? '#24242b' : '#e2e8f0',
        },
        styleOverride,
      ]}
      onPress={onPress}>
      <ImageLoading source={{ uri: posterUrl }} style={styles.cardImage} resizeMode="cover" />
      <View style={styles.cardContent}>
        <Text
          style={[styles.cardTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
          numberOfLines={2}>
          {item.title}
        </Text>
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.tagBadge,
              {
                backgroundColor: isTV
                  ? isDark
                    ? '#2e1c0c'
                    : '#ffedd5'
                  : isDark
                  ? '#142036'
                  : '#dbeafe',
              },
            ]}>
            <Text
              style={[
                styles.tagBadgeText,
                {
                  color: isTV
                    ? isDark
                      ? '#fb923c'
                      : '#c2410c'
                    : isDark
                    ? '#60a5fa'
                    : '#1d4ed8',
                },
              ]}>
              {isTV ? t('browse.tvSeriesTag') : t('browse.filmTag')}
            </Text>
          </View>
          {item.quality ? (
            <View style={[styles.tagBadge, { backgroundColor: isDark ? '#1f1f26' : '#f1f5f9' }]}>
              <Text style={[styles.tagBadgeText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                {item.quality}
              </Text>
            </View>
          ) : null}
          {item.imdbRatingValue || item.rating ? (
            <View style={[styles.tagBadge, { backgroundColor: isDark ? '#2a2211' : '#fef3c7' }]}>
              <Text style={[styles.tagBadgeText, { color: isDark ? '#fbbf24' : '#b45309' }]}>
                ★ {item.imdbRatingValue || item.rating}
              </Text>
            </View>
          ) : null}
          {item.year || item.releaseDate ? (
            <Text style={[styles.metaText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              {item.year || item.releaseDate}
            </Text>
          ) : null}
        </View>
        {item.description ? (
          <Text
            style={[styles.cardSub, { color: isDark ? '#94a3b8' : '#64748b', marginTop: 4 }]}
            numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
});

const BrowseMangaCard = memo(function BrowseMangaCard({
  item,
  isDark,
  navigation,
  isGridItem,
}: {
  item: ComicsSearch;
  isDark: boolean;
  navigation: any;
  isGridItem?: boolean;
}) {
  const { t } = useLanguage();
  const onPress = useCallback(() => {
    navigation.dispatch(
      StackActions.push('FromUrl', {
        title: item.title,
        link: item.detailUrl,
        type: 'comics',
        thumbnailUrl: item.thumbnailUrl,
      }),
    );
  }, [item.detailUrl, item.thumbnailUrl, item.title, navigation]);

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      style={[
        styles.resultCard,
        isGridItem && styles.resultCardGrid,
        {
          backgroundColor: isDark ? '#141418' : '#ffffff',
          borderColor: isDark ? '#24242b' : '#e2e8f0',
        },
      ]}
      onPress={onPress}>
      <ImageLoading source={{ uri: item.thumbnailUrl }} style={styles.cardImage} resizeMode="cover" />
      <View style={styles.cardContent}>
        <Text
          style={[styles.cardTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
          numberOfLines={2}>
          {item.title}
        </Text>
        <View style={styles.badgeRow}>
          {item.type ? (
            <View style={[styles.tagBadge, { backgroundColor: isDark ? '#1e1b33' : '#ede9fe' }]}>
              <Text style={[styles.tagBadgeText, { color: isDark ? '#a78bfa' : '#6d28d9' }]}>
                {item.type}
              </Text>
            </View>
          ) : null}
          {item.latestChapter ? (
            <View style={[styles.tagBadge, { backgroundColor: isDark ? '#132a21' : '#dcfce7' }]}>
              <Text style={[styles.tagBadgeText, { color: isDark ? '#34d399' : '#15803d' }]}>
                {item.latestChapter}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[styles.cardSub, { color: isDark ? '#94a3b8' : '#64748b', marginTop: 4 }]}
          numberOfLines={1}>
          {t('browse.sourceLabel', { source: item.source || t('lists.comicTag') })}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

const BrowseAccountCard = memo(function BrowseAccountCard({
  item,
  isDark,
  navigation,
  isGridItem,
}: {
  item: any;
  isDark: boolean;
  navigation: any;
  isGridItem?: boolean;
}) {
  const onPress = useCallback(() => {
    navigation.dispatch(StackActions.push('UserProfile', { userId: item.id }));
  }, [item.id, navigation]);

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      style={[
        styles.accountCard,
        isGridItem && styles.resultCardGrid,
        {
          backgroundColor: isDark ? '#141418' : '#ffffff',
          borderColor: isDark ? '#24242b' : '#e2e8f0',
        },
      ]}
      onPress={onPress}>
      <View
        style={[
          styles.accountAvatar,
          { backgroundColor: isDark ? '#22222a' : '#e2e8f0' },
        ]}>
        {item.avatar_url ? (
          <ForumImage
            uri={item.avatar_url}
            recyclingKey={item.avatar_url}
            style={styles.accountAvatarImg}
          />
        ) : (
          <Text style={{ fontSize: 18, fontWeight: '700', color: isDark ? '#f4f4f6' : '#18181b' }}>
            {(item.display_name || item.username || '?').charAt(0).toUpperCase()}
          </Text>
        )}
      </View>
      <View style={styles.accountInfo}>
        <Text
          style={[styles.accountName, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
          numberOfLines={1}>
          {item.display_name || item.username}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
          <Text style={{ color: isDark ? '#94a3b8' : '#64748b', fontSize: 12.5 }}>
            @{item.username}
          </Text>
          <View
            style={[
              styles.tagBadge,
              { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.14)' : '#eff6ff' },
            ]}>
            <Text style={{ color: getLevelColor(item.level), fontSize: 10.5, fontWeight: '700' }}>
              Lv. {item.level || 1}
            </Text>
          </View>
        </View>
      </View>
      <MaterialIcon name="chevron-right" size={20} color={isDark ? '#52525b' : '#94a3b8'} />
    </TouchableOpacity>
  );
});

const LightweightSkeletonList = memo(function LightweightSkeletonList({
  isDark,
  numColumns,
}: {
  isDark: boolean;
  numColumns: number;
}) {
  const bgCard = isDark ? '#141418' : '#ffffff';
  const borderCard = isDark ? '#24242b' : '#e2e8f0';
  const blockColor = isDark ? '#23232c' : '#e2e8f0';

  return (
    <View style={[styles.skeletonWrap, numColumns > 1 && styles.skeletonGridWrap]}>
      {SKELETON_PLACEHOLDERS.map(idx => (
        <View
          key={idx}
          style={[
            styles.resultCard,
            numColumns > 1 && { width: '48.8%' },
            { backgroundColor: bgCard, borderColor: borderCard },
          ]}>
          <View style={[styles.cardImage, { backgroundColor: blockColor }]} />
          <View style={[styles.cardContent, { gap: 8 }]}>
            <View style={{ height: 14, width: '85%', borderRadius: 6, backgroundColor: blockColor }} />
            <View style={{ height: 14, width: '55%', borderRadius: 6, backgroundColor: blockColor }} />
            <View style={{ height: 18, width: '42%', borderRadius: 5, backgroundColor: blockColor }} />
          </View>
        </View>
      ))}
    </View>
  );
});

// ============================================================================
// Main Screen
// ============================================================================

function BrowsePage({ navigation }: { navigation: any }) {
  const isDark = useColorScheme() === 'dark';
  const route = useRoute<any>();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const [searchText, setSearchText] = useState('');
  const [activeTab, setActiveTab] = useState<ContentType>('anime');
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);

  const [activeAnimeSource, setActiveAnimeSource] = useState<AnimeSourceId>('otakudesu');
  const [activeComicSource, setActiveComicSource] = useState<ComicSourceId>('komiku');

  const [animeGenres, setAnimeGenres] = useState<GenreItem[]>(OTAKUDESU_GENRES);
  const [comicsGenres, setComicsGenres] = useState<GenreItem[]>(COMICS_GENRES);
  const [genreFilterText, setGenreFilterText] = useState('');
  const [genreBucket, setGenreBucket] = useState<GenreBucket>('all');

  const [trendingFilms, setTrendingFilms] = useState<FilmSearchItem[]>(
    () => getCachedTrendingFilms() || [],
  );
  const [trendingFilmsLoading, setTrendingFilmsLoading] = useState(false);

  const [animeResults, setAnimeResults] = useState<SearchAnimeList[]>([]);
  const [filmResults, setFilmResults] = useState<FilmSearchItem[]>([]);
  const [mangaResults, setMangaResults] = useState<ComicsSearch[]>([]);
  const [accountResults, setAccountResults] = useState<any[]>([]);

  // Inline Search-by-Genre state
  const [selectedGenre, setSelectedGenre] = useState<SelectedGenreState | null>(null);
  const [genreItems, setGenreItems] = useState<(NewAnimeList | LatestComicsRelease)[]>([]);
  const [genrePage, setGenrePage] = useState(1);
  const [genreHasMore, setGenreHasMore] = useState(false);
  const [genreLoadingMore, setGenreLoadingMore] = useState(false);

  const abortController = useRef<AbortController | null>(null);
  const lastSourceVersionRef = useRef(getSourceVersion());

  // Responsive metrics
  const contentMaxWidth = Math.min(windowWidth - insets.left - insets.right, 1080);
  const horizontalPad = windowWidth >= 600 ? 20 : 14;
  const usableWidth = Math.max(240, contentMaxWidth - horizontalPad * 2);
  const genreCols = windowWidth >= 840 ? 4 : windowWidth >= 540 ? 3 : 2;
  const genreGap = 10;
  const genreCardWidth = Math.floor((usableWidth - genreGap * (genreCols - 1)) / genreCols);
  const resultCols = windowWidth >= 640 ? 2 : 1;

  // Initial load of lightweight metadata (no heavy Film scraping unless Film tab visited!)
  useEffect(() => {
    let isMounted = true;
    const task = InteractionManager.runAfterInteractions(() => {
      if (!isMounted) return;
      getActiveAnimeSource().then(src => {
        if (isMounted) setActiveAnimeSource(src);
      });
      getActiveComicSource().then(src => {
        if (isMounted) setActiveComicSource(src);
      });
      AnimeAPI.getAllGenres()
        .then(genres => {
          if (isMounted && genres && genres.length > 0) setAnimeGenres(genres);
        })
        .catch(() => {});
      getComicsGenres()
        .then(genres => {
          if (isMounted && genres && genres.length > 0) setComicsGenres(genres);
        })
        .catch(() => {});
    });

    return () => {
      isMounted = false;
      task.cancel();
    };
  }, []);

  // Lazy-fetch trending films ONLY when user navigates to Film tab (with 10-min session cache)
  useEffect(() => {
    if (activeTab !== 'film') return;
    const cached = getCachedTrendingFilms();
    if (cached && cached.length > 0) {
      setTrendingFilms(cached);
      return;
    }

    const controller = new AbortController();
    let isMounted = true;
    setTrendingFilmsLoading(true);
    FilmAPI.getTrending(1, controller.signal)
      .then(items => {
        if (!isMounted) return;
        const sliced = Array.isArray(items) ? items.slice(0, 12) : [];
        if (sliced.length > 0) {
          setCachedTrendingFilms(sliced);
          setTrendingFilms(sliced);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setTrendingFilmsLoading(false);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [activeTab]);

  const currentSourceId = useMemo(() => {
    if (activeTab === 'anime') return activeAnimeSource;
    if (activeTab === 'manga') return activeComicSource;
    if (activeTab === 'film') return 'lk21';
    return 'supabase';
  }, [activeTab, activeAnimeSource, activeComicSource]);

  const executeSearch = useCallback(
    async (query: string, type: ContentType) => {
      const trimmed = query.trim();
      if (!trimmed) return;

      setSelectedGenre(null);
      setHasSearched(true);

      if (type !== 'akun') {
        setRecentSearches(prev => {
          const next = [
            trimmed,
            ...prev.filter(item => item.toLowerCase() !== trimmed.toLowerCase()),
          ].slice(0, 8);
          persistRecentSearches(next);
          return next;
        });
      }

      const srcKey =
        type === 'anime'
          ? activeAnimeSource
          : type === 'manga'
          ? activeComicSource
          : type === 'film'
          ? 'lk21'
          : 'supabase';
      const cacheKey = `${type}::${srcKey}::${trimmed.toLowerCase()}`;
      const cached = browseSearchCache.get(cacheKey);
      if (cached) {
        if (type === 'anime') setAnimeResults(cached.items);
        else if (type === 'film') setFilmResults(cached.items);
        else if (type === 'manga') setMangaResults(cached.items);
        else setAccountResults(cached.items);
        setLoading(false);
        return;
      }

      abortController.current?.abort();
      abortController.current = new AbortController();
      const signal = abortController.current.signal;
      setLoading(true);

      try {
        if (type === 'anime') {
          const res = await AnimeAPI.search(trimmed, signal);
          const list = res.result || [];
          browseSearchCache.set(cacheKey, { items: list, createdAt: Date.now() });
          setAnimeResults(list);
        } else if (type === 'film') {
          const res = await FilmAPI.search(trimmed, 1, signal);
          const list = res.items || [];
          browseSearchCache.set(cacheKey, { items: list, createdAt: Date.now() });
          setFilmResults(list);
        } else if (type === 'manga') {
          const res = await comicsSearch(trimmed, signal);
          const list = res || [];
          browseSearchCache.set(cacheKey, { items: list, createdAt: Date.now() });
          setMangaResults(list);
        } else if (type === 'akun') {
          if (trimmed.length < 2) {
            setAccountResults([]);
            return;
          }
          const { data } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, level')
            .or(`username.ilike.%${trimmed}%,display_name.ilike.%${trimmed}%`)
            .limit(20);
          const list = data || [];
          browseSearchCache.set(cacheKey, { items: list, createdAt: Date.now() });
          setAccountResults(list);
        }
      } catch (e: any) {
        if (e?.name !== 'AbortError' && e?.message !== 'canceled') {
          console.warn('Search Error:', e);
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [activeAnimeSource, activeComicSource],
  );

  const loadInlineGenre = useCallback(
    async (genre: GenreItem, tab: 'anime' | 'manga', pageToLoad: number = 1) => {
      const srcKey = tab === 'anime' ? activeAnimeSource : activeComicSource;
      const cacheKey = `${tab}::${srcKey}::${genre.slug.toLowerCase()}::${pageToLoad}`;

      if (pageToLoad === 1) {
        setHasSearched(false);
        setSelectedGenre({ tab, genre });
        setGenrePage(1);

        const cached = browseGenreCache.get(cacheKey);
        if (cached) {
          setGenreItems(cached.items);
          setGenreHasMore(cached.hasMore);
          setLoading(false);
          return;
        }

        abortController.current?.abort();
        abortController.current = new AbortController();
        const signal = abortController.current.signal;
        setLoading(true);
        setGenreItems([]);

        try {
          const fetched =
            tab === 'anime'
              ? await AnimeAPI.getAnimeByGenre(genre.slug, 1, signal)
              : await getComicsByGenre(genre.slug, 1, signal);
          const items = Array.isArray(fetched) ? fetched : [];
          const hasMore = items.length >= 12;
          browseGenreCache.set(cacheKey, {
            items,
            page: 1,
            hasMore,
            createdAt: Date.now(),
          });
          setGenreItems(items);
          setGenreHasMore(hasMore);
        } catch (e: any) {
          if (e?.name !== 'AbortError' && e?.message !== 'canceled') {
            setGenreItems([]);
            setGenreHasMore(false);
          }
        } finally {
          if (!signal.aborted) setLoading(false);
        }
      } else {
        setGenreLoadingMore(true);
        const cached = browseGenreCache.get(cacheKey);
        if (cached) {
          setGenreItems(prev => {
            const seen = new Set(prev.map(i => i.title.toLowerCase()));
            return [...prev, ...cached.items.filter(i => !seen.has(i.title.toLowerCase()))];
          });
          setGenrePage(pageToLoad);
          setGenreHasMore(cached.hasMore);
          setGenreLoadingMore(false);
          return;
        }

        abortController.current?.abort();
        abortController.current = new AbortController();
        const signal = abortController.current.signal;

        try {
          const fetched =
            tab === 'anime'
              ? await AnimeAPI.getAnimeByGenre(genre.slug, pageToLoad, signal)
              : await getComicsByGenre(genre.slug, pageToLoad, signal);
          const items = Array.isArray(fetched) ? fetched : [];
          const hasMore = items.length >= 12;
          browseGenreCache.set(cacheKey, {
            items,
            page: pageToLoad,
            hasMore,
            createdAt: Date.now(),
          });
          if (items.length > 0) {
            setGenreItems(prev => {
              const seen = new Set(prev.map(i => i.title.toLowerCase()));
              return [...prev, ...items.filter(i => !seen.has(i.title.toLowerCase()))];
            });
            setGenrePage(pageToLoad);
          }
          setGenreHasMore(hasMore);
        } catch {} finally {
          if (!signal.aborted) setGenreLoadingMore(false);
        }
      }
    },
    [activeAnimeSource, activeComicSource],
  );

  // Sync sources and dynamic genre lists whenever user returns from ExtensionManager
  useFocusEffect(
    useCallback(() => {
      const currentVersion = getSourceVersion();
      if (currentVersion !== lastSourceVersionRef.current) {
        lastSourceVersionRef.current = currentVersion;
        setGenreFilterText('');
        setGenreBucket('all');
        setSelectedGenre(null);
        setGenreItems([]);
        setAnimeResults([]);
        setMangaResults([]);

        getActiveAnimeSource().then(setActiveAnimeSource);
        getActiveComicSource().then(setActiveComicSource);
        AnimeAPI.getAllGenres()
          .then(genres => {
            if (genres && genres.length > 0) setAnimeGenres(genres);
          })
          .catch(() => {});
        getComicsGenres()
          .then(genres => {
            if (genres && genres.length > 0) setComicsGenres(genres);
          })
          .catch(() => {});

        if ((activeTab === 'anime' || activeTab === 'manga') && hasSearched && searchText.trim()) {
          executeSearch(searchText, activeTab);
        }
      }
    }, [activeTab, executeSearch, hasSearched, searchText]),
  );

  useEffect(() => {
    if (route.params?.autoSearch) {
      const q = route.params.autoSearch;
      setSearchText(q);
      const targetType: ContentType =
        route.params.type === 'anime' ||
        route.params.type === 'film' ||
        route.params.type === 'manga'
          ? route.params.type
          : activeTab;
      if (targetType !== activeTab) setActiveTab(targetType);
      executeSearch(q, targetType);
      navigation.setParams({ autoSearch: undefined, type: undefined });
    }
  }, [route.params, activeTab, executeSearch, navigation]);

  useEffect(() => {
    if (activeTab === 'akun') {
      const trimmed = searchText.trim();
      if (trimmed.length >= 2) {
        const timer = setTimeout(() => {
          executeSearch(trimmed, 'akun');
        }, 500);
        return () => clearTimeout(timer);
      } else {
        setAccountResults([]);
        setHasSearched(false);
        setLoading(false);
      }
    }
  }, [searchText, activeTab, executeSearch]);

  const removeRecentSearch = useCallback((itemToRemove: string) => {
    setRecentSearches(prev => {
      const next = prev.filter(item => item !== itemToRemove);
      persistRecentSearches(next);
      return next;
    });
  }, []);

  const clearAllRecentSearches = useCallback(() => {
    setRecentSearches([]);
    persistRecentSearches([]);
  }, []);

  const onSubmit = useCallback(() => {
    if (activeTab !== 'akun') {
      executeSearch(searchText, activeTab);
    } else if (searchText.trim().length >= 2) {
      executeSearch(searchText, 'akun');
    }
    Keyboard.dismiss();
  }, [activeTab, executeSearch, searchText]);

  const clearSearch = useCallback(() => {
    abortController.current?.abort();
    setLoading(false);
    setSearchText('');
    setHasSearched(false);
    setSelectedGenre(null);
    setGenreItems([]);
    setAnimeResults([]);
    setFilmResults([]);
    setMangaResults([]);
    setAccountResults([]);
    Keyboard.dismiss();
  }, []);

  const clearGenreOnly = useCallback(() => {
    abortController.current?.abort();
    setLoading(false);
    setSelectedGenre(null);
    setGenreItems([]);
  }, []);

  const onTabChange = useCallback(
    (tab: ContentType) => {
      setActiveTab(tab);
      setGenreFilterText('');
      setGenreBucket('all');
      setSelectedGenre(null);
      setGenreItems([]);

      const trimmed = searchText.trim();
      if (trimmed) {
        if (tab === 'akun' && trimmed.length < 2) {
          setAccountResults([]);
          setHasSearched(false);
          setLoading(false);
          return;
        }
        executeSearch(trimmed, tab);
      } else {
        setHasSearched(false);
        setLoading(false);
      }
    },
    [executeSearch, searchText],
  );

  const openSourceManager = useCallback(() => {
    navigation.navigate('Utils', { screen: 'ExtensionManager' });
  }, [navigation]);

  const onGenrePress = useCallback(
    (genre: GenreItem) => {
      const tabType = activeTab === 'manga' ? 'manga' : 'anime';
      loadInlineGenre(genre, tabType, 1);
    },
    [activeTab, loadInlineGenre],
  );

  const openGenreFullPage = useCallback(() => {
    if (!selectedGenre) return;
    navigation.dispatch(
      StackActions.push('SeeMore', {
        type: selectedGenre.tab === 'anime' ? 'AnimeGenre' : 'ComicsGenre',
        genre: selectedGenre.genre.slug,
        genreName: selectedGenre.genre.name,
      }),
    );
  }, [navigation, selectedGenre]);

  const activeGenreList = activeTab === 'manga' ? comicsGenres : animeGenres;

  const filteredGenres = useMemo(() => {
    const q = genreFilterText.trim().toLowerCase();
    return activeGenreList.filter(g => {
      if (q && !g.name.toLowerCase().includes(q)) return false;
      if (genreBucket !== 'all') {
        const meta = getGenreVisualMeta(g.name, g.slug);
        if (meta.bucket !== genreBucket) return false;
      }
      return true;
    });
  }, [activeGenreList, genreBucket, genreFilterText]);

  const renderResultItem = useCallback(
    ({ item }: { item: any }) => {
      const isGrid = resultCols > 1;
      if (selectedGenre) {
        return (
          <BrowseGenreMediaCard
            item={item}
            type={selectedGenre.tab === 'manga' ? 'comics' : 'anime'}
            isDark={isDark}
            navigation={navigation}
            isGridItem={isGrid}
          />
        );
      }
      if (activeTab === 'anime') {
        return <BrowseAnimeCard item={item} isDark={isDark} navigation={navigation} isGridItem={isGrid} />;
      }
      if (activeTab === 'film') {
        return (
          <BrowseFilmCard
            item={item}
            isDark={isDark}
            navigation={navigation}
            styleOverride={isGrid ? styles.resultCardGrid : undefined}
          />
        );
      }
      if (activeTab === 'manga') {
        return <BrowseMangaCard item={item} isDark={isDark} navigation={navigation} isGridItem={isGrid} />;
      }
      return <BrowseAccountCard item={item} isDark={isDark} navigation={navigation} isGridItem={isGrid} />;
    },
    [activeTab, isDark, navigation, resultCols, selectedGenre],
  );

  const keyExtractor = useCallback((item: any, index: number) => {
    return (
      item.streamingLink ||
      item.animeUrl ||
      item.detailUrl ||
      item.id ||
      item.username ||
      `${item.title || 'item'}-${index}`
    );
  }, []);

  const isViewingFeed = hasSearched || selectedGenre !== null;
  const activeFeedData = useMemo(() => {
    if (selectedGenre) return genreItems;
    if (activeTab === 'anime') return animeResults;
    if (activeTab === 'film') return filmResults;
    if (activeTab === 'manga') return mangaResults;
    return accountResults;
  }, [accountResults, animeResults, filmResults, genreItems, mangaResults, selectedGenre, activeTab]);

  const tabs = useMemo<{ key: ContentType; label: string; icon: string }[]>(
    () => [
      { key: 'anime', label: t('search.categoryAnime'), icon: 'live-tv' },
      { key: 'film', label: t('search.categoryFilms'), icon: 'movie' },
      { key: 'manga', label: t('search.categoryComics'), icon: 'menu-book' },
      { key: 'akun', label: t('browse.tabAccounts'), icon: 'group' },
    ],
    [t],
  );

  const activeSourceLabel = useMemo(() => {
    if (activeTab === 'anime') return ANIME_SOURCE_LABELS[activeAnimeSource];
    if (activeTab === 'manga') return COMIC_SOURCE_LABELS[activeComicSource];
    if (activeTab === 'film') return 'LK21';
    return null;
  }, [activeAnimeSource, activeComicSource, activeTab]);

  const placeholderText = useMemo(() => {
    switch (activeTab) {
      case 'anime':
        return t('search.placeholderAnime');
      case 'film':
        return t('search.placeholder', { category: t('search.categoryFilms') });
      case 'manga':
        return t('search.placeholderComics');
      case 'akun':
        return t('profile.searchUsersPlaceholder');
      default:
        return t('common.search') + '...';
    }
  }, [activeTab, t]);

  const emptyComponent = useMemo(
    () => (
      <View style={styles.centerContainer}>
        <View
          style={[
            styles.emptyIconCircle,
            { backgroundColor: isDark ? '#18181f' : '#eef2ff' },
          ]}>
          <MaterialIcon name="search-off" size={30} color={isDark ? '#64748b' : '#3b82f6'} />
        </View>
        <Text style={[styles.emptyTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
          {t('search.noResults')}
        </Text>
        <Text style={[styles.emptySubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
          {t('search.noResultsDesc')}
        </Text>
        {activeTab !== 'akun' && (
          <TouchableOpacity
            onPress={openSourceManager}
            activeOpacity={0.78}
            style={[
              styles.emptySwitchBtn,
              {
                backgroundColor: isDark ? '#1e293b' : '#eff6ff',
                borderColor: isDark ? '#334155' : '#bfdbfe',
              },
            ]}>
            <MaterialIcon name="swap-horiz" size={16} color="#3b82f6" />
            <Text style={styles.emptySwitchBtnText}>{t('browse.switchSource')}</Text>
          </TouchableOpacity>
        )}
      </View>
    ),
    [activeTab, isDark, openSourceManager, t],
  );

  const feedHeaderBanner = useMemo(() => {
    if (!isViewingFeed) return null;
    return (
      <View
        style={[
          styles.feedBanner,
          {
            backgroundColor: isDark ? '#141418' : '#ffffff',
            borderColor: isDark ? '#24242b' : '#e2e8f0',
          },
        ]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[styles.feedBannerTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
            numberOfLines={1}>
            {selectedGenre
              ? t('browse.genreResultHeader', { genre: selectedGenre.genre.name })
              : `"${searchText.trim()}"`}
          </Text>
          <Text style={[styles.feedBannerSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            {t('search.resultsForCount', {
              count: activeFeedData.length,
              query: selectedGenre ? selectedGenre.genre.name : searchText.trim(),
            })}
            {activeSourceLabel ? ` • ${activeSourceLabel}` : ''}
          </Text>
        </View>
        <View style={styles.feedBannerActions}>
          {selectedGenre && (
            <TouchableOpacity
              onPress={openGenreFullPage}
              activeOpacity={0.75}
              style={[
                styles.bannerActionPill,
                { backgroundColor: isDark ? '#1e293b' : '#eff6ff' },
              ]}>
              <MaterialIcon name="open-in-new" size={14} color="#3b82f6" />
              <Text style={styles.bannerActionTextBlue}>{t('browse.openFullPage')}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={selectedGenre ? clearGenreOnly : clearSearch}
            activeOpacity={0.75}
            style={[
              styles.bannerActionPill,
              { backgroundColor: isDark ? '#27272a' : '#f1f5f9' },
            ]}>
            <MaterialIcon name="close" size={14} color={isDark ? '#e4e4e7' : '#334155'} />
            <Text style={[styles.bannerActionTextMuted, { color: isDark ? '#e4e4e7' : '#334155' }]}>
              {selectedGenre ? t('browse.clearGenreFilter') : t('common.reset')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }, [
    activeFeedData.length,
    activeSourceLabel,
    clearGenreOnly,
    clearSearch,
    isDark,
    isViewingFeed,
    openGenreFullPage,
    searchText,
    selectedGenre,
    t,
  ]);

  const feedFooterComponent = useMemo(() => {
    if (!selectedGenre || !genreHasMore || activeFeedData.length === 0) return null;
    return (
      <View style={styles.loadMoreWrap}>
        <TouchableOpacity
          activeOpacity={0.78}
          disabled={genreLoadingMore}
          onPress={() => loadInlineGenre(selectedGenre.genre, selectedGenre.tab, genrePage + 1)}
          style={[
            styles.loadMoreBtn,
            {
              backgroundColor: isDark ? '#172554' : '#eff6ff',
              borderColor: isDark ? '#1e3a8a' : '#bfdbfe',
            },
          ]}>
          {genreLoadingMore ? (
            <ActivityIndicator size="small" color="#3b82f6" />
          ) : (
            <Text style={styles.loadMoreBtnText}>{t('browse.loadMoreResults')}</Text>
          )}
        </TouchableOpacity>
      </View>
    );
  }, [
    activeFeedData.length,
    genreHasMore,
    genreLoadingMore,
    genrePage,
    isDark,
    loadInlineGenre,
    selectedGenre,
    t,
  ]);

  const subtitleLabel = useMemo(() => t('browse.tapToExploreGenre'), [t]);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: isDark ? '#09090d' : '#f8fafc' }]}>
      <View style={[styles.centeredShell, { maxWidth: contentMaxWidth }]}>
        {/* Top Title + Active Source Switcher Pill */}
        <View style={[styles.topTitleRow, { paddingHorizontal: horizontalPad }]}>
          <Text style={[styles.pageTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            {t('browse.headerTitle')}
          </Text>
          {activeSourceLabel && (
            <TouchableOpacity
              onPress={openSourceManager}
              activeOpacity={0.75}
              style={[
                styles.sourcePill,
                {
                  backgroundColor: isDark ? '#141418' : '#ffffff',
                  borderColor: isDark ? '#27272a' : '#e2e8f0',
                },
              ]}>
              <View style={styles.sourceDot} />
              <Text
                style={[styles.sourcePillText, { color: isDark ? '#e4e4e7' : '#334155' }]}
                numberOfLines={1}>
                {activeSourceLabel}
              </Text>
              <MaterialIcon name="swap-horiz" size={15} color="#3b82f6" />
            </TouchableOpacity>
          )}
        </View>

        {/* Search Box Pill */}
        <View style={[styles.header, { paddingHorizontal: horizontalPad }]}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: isDark ? '#141418' : '#ffffff',
                borderColor: isDark ? '#27272a' : '#e2e8f0',
              },
            ]}>
            <MaterialIcon
              name="search"
              size={20}
              color={isDark ? '#71717a' : '#64748b'}
              style={{ marginLeft: 13 }}
            />
            <TextInput
              style={[styles.input, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
              placeholder={placeholderText}
              placeholderTextColor={isDark ? '#71717a' : '#94a3b8'}
              value={searchText}
              onChangeText={setSearchText}
              onSubmitEditing={onSubmit}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchText.length > 0 && (
              <>
                <TouchableOpacity onPress={clearSearch} hitSlop={6} style={{ padding: 6 }}>
                  <MaterialIcon name="close" size={18} color={isDark ? '#a1a1aa' : '#64748b'} />
                </TouchableOpacity>
                {activeTab !== 'akun' && (
                  <TouchableOpacity
                    onPress={onSubmit}
                    activeOpacity={0.8}
                    style={styles.searchGoBtn}>
                    <Text style={styles.searchGoBtnText}>{t('browse.searchBtn')}</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
            {searchText.length === 0 && activeTab === 'anime' && (
              <TouchableOpacity
                onPress={() => navigation.navigate('Utils', { screen: 'SearchAnimeByImage' })}
                hitSlop={6}
                style={[
                  styles.visualSearchBtn,
                  { backgroundColor: isDark ? '#1e293b' : '#eff6ff' },
                ]}>
                <MaterialIcon name="photo-camera" size={17} color="#3b82f6" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Segmented Pill Category Bar */}
        <View style={[styles.segmentedOuter, { paddingHorizontal: horizontalPad }]}>
          <View
            style={[
              styles.segmentedTrack,
              {
                backgroundColor: isDark ? '#141418' : '#e2e8f0',
                borderColor: isDark ? '#222229' : '#cbd5e1',
              },
            ]}>
            {tabs.map(tab => {
              const isActive = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => onTabChange(tab.key)}
                  activeOpacity={0.78}
                  style={[
                    styles.segmentPill,
                    isActive && {
                      backgroundColor: isDark ? '#2563eb' : '#ffffff',
                    },
                  ]}>
                  <MaterialIcon
                    name={tab.icon as any}
                    size={15}
                    color={
                      isActive
                        ? isDark
                          ? '#ffffff'
                          : '#2563eb'
                        : isDark
                        ? '#71717a'
                        : '#64748b'
                    }
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.segmentText,
                      {
                        color: isActive
                          ? isDark
                            ? '#ffffff'
                            : '#0f172a'
                          : isDark
                          ? '#a1a1aa'
                          : '#475569',
                        fontWeight: isActive ? '700' : '600',
                      },
                    ]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Content Body */}
        <View style={{ flex: 1 }}>
          {loading ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: horizontalPad, paddingTop: 6 }}>
              {feedHeaderBanner}
              <LightweightSkeletonList isDark={isDark} numColumns={resultCols} />
            </ScrollView>
          ) : isViewingFeed ? (
            <FlashList<any>
              key={`${activeTab}-${selectedGenre ? selectedGenre.genre.slug : 'search'}-${currentSourceId}-${resultCols}`}
              data={activeFeedData}
              numColumns={resultCols}
              drawDistance={350}
              keyExtractor={keyExtractor}
              contentContainerStyle={{ paddingHorizontal: horizontalPad, paddingBottom: 32, paddingTop: 4 }}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={feedHeaderBanner}
              ListEmptyComponent={emptyComponent}
              ListFooterComponent={feedFooterComponent}
              renderItem={renderResultItem}
            />
          ) : (
            <ScrollView
              contentContainerStyle={{
                paddingHorizontal: horizontalPad,
                paddingTop: 6,
                paddingBottom: 36,
              }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {/* Recent Searches */}
              {recentSearches.length > 0 && activeTab !== 'akun' && (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={[styles.sectionTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                      {t('search.recentTitle')}
                    </Text>
                    <TouchableOpacity onPress={clearAllRecentSearches} hitSlop={8}>
                      <Text style={styles.sectionActionBlue}>{t('search.clearRecent')}</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalGapRow}>
                    {recentSearches.map((s, idx) => (
                      <View
                        key={`${s}-${idx}`}
                        style={[
                          styles.recentChip,
                          {
                            backgroundColor: isDark ? '#141418' : '#ffffff',
                            borderColor: isDark ? '#27272a' : '#e2e8f0',
                          },
                        ]}>
                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                          onPress={() => {
                            setSearchText(s);
                            executeSearch(s, activeTab);
                          }}>
                          <MaterialIcon name="history" size={14} color="#3b82f6" />
                          <Text style={[styles.recentText, { color: isDark ? '#e4e4e7' : '#334155' }]}>
                            {s}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => removeRecentSearch(s)}
                          hitSlop={6}
                          style={{ marginLeft: 6 }}>
                          <MaterialIcon
                            name="close"
                            size={13}
                            color={isDark ? '#71717a' : '#94a3b8'}
                          />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* ANIME HUB */}
              {activeTab === 'anime' && (
                <>
                  {/* 3 Utility Shortcut Bento Tiles (0 API calls) */}
                  <View style={styles.toolsRow}>
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.dispatch(StackActions.push('AnimeSchedule'))}
                      style={[
                        styles.toolTile,
                        {
                          backgroundColor: isDark ? '#141418' : '#ffffff',
                          borderColor: isDark ? '#24242b' : '#e2e8f0',
                        },
                      ]}>
                      <View style={[styles.toolIconCircle, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff' }]}>
                        <MaterialIcon name="schedule" size={18} color="#3b82f6" />
                      </View>
                      <Text style={[styles.toolLabel, { color: isDark ? '#e4e4e7' : '#1e293b' }]} numberOfLines={1}>
                        {t('browse.quickToolsSchedule')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.dispatch(StackActions.push('SeeMore', { type: 'MovieList' }))}
                      style={[
                        styles.toolTile,
                        {
                          backgroundColor: isDark ? '#141418' : '#ffffff',
                          borderColor: isDark ? '#24242b' : '#e2e8f0',
                        },
                      ]}>
                      <View style={[styles.toolIconCircle, { backgroundColor: isDark ? 'rgba(139, 92, 246, 0.16)' : '#f5f3ff' }]}>
                        <MaterialIcon name="local-movies" size={18} color="#8b5cf6" />
                      </View>
                      <Text style={[styles.toolLabel, { color: isDark ? '#e4e4e7' : '#1e293b' }]} numberOfLines={1}>
                        {t('browse.quickToolsMovies')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.navigate('Utils', { screen: 'SearchAnimeByImage' })}
                      style={[
                        styles.toolTile,
                        {
                          backgroundColor: isDark ? '#141418' : '#ffffff',
                          borderColor: isDark ? '#24242b' : '#e2e8f0',
                        },
                      ]}>
                      <View style={[styles.toolIconCircle, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ecfdf5' }]}>
                        <MaterialIcon name="photo-camera" size={18} color="#10b981" />
                      </View>
                      <Text style={[styles.toolLabel, { color: isDark ? '#e4e4e7' : '#1e293b' }]} numberOfLines={1}>
                        {t('browse.quickToolsImage')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Popular Quick Search */}
                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={[styles.sectionTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                        {t('search.popularTrending')}
                      </Text>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.horizontalGapRow}>
                      {ANIME_QUICK_SEARCHES.map(title => (
                        <TouchableOpacity
                          key={title}
                          activeOpacity={0.75}
                          onPress={() => {
                            setSearchText(title);
                            executeSearch(title, 'anime');
                          }}
                          style={[
                            styles.trendingQuickChip,
                            {
                              backgroundColor: isDark ? '#1a1510' : '#fffbeb',
                              borderColor: isDark ? '#3a2c16' : '#fde68a',
                            },
                          ]}>
                          <MaterialIcon name="whatshot" size={14} color="#f59e0b" />
                          <Text
                            style={[
                              styles.trendingQuickText,
                              { color: isDark ? '#fde68a' : '#92400e' },
                            ]}>
                            {title}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                </>
              )}

              {/* FILM HUB */}
              {activeTab === 'film' && (
                <>
                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={[styles.sectionTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                        {t('browse.filmQuickExplore')}
                      </Text>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.horizontalGapRow}>
                      {FILM_QUICK_DISCOVER.map(tag => (
                        <TouchableOpacity
                          key={tag.label}
                          activeOpacity={0.75}
                          onPress={() => {
                            setSearchText(tag.query);
                            executeSearch(tag.query, 'film');
                          }}
                          style={[
                            styles.filmCatPill,
                            {
                              backgroundColor: isDark ? '#141418' : '#ffffff',
                              borderColor: isDark ? '#27272a' : '#e2e8f0',
                            },
                          ]}>
                          <MaterialIcon name={tag.icon as any} size={15} color="#3b82f6" />
                          <Text
                            style={[
                              styles.quickTagText,
                              { color: isDark ? '#e4e4e7' : '#1e293b' },
                            ]}>
                            {tag.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>

                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionHeaderRow}>
                      <View>
                        <Text style={[styles.sectionTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                          {t('home.trendingFilms')}
                        </Text>
                        <Text style={[styles.sectionSub, { color: isDark ? '#71717a' : '#64748b' }]}>
                          {t('browse.trendingFilmsDesc')}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          navigation.dispatch(StackActions.push('SeeMore', { type: 'FilmList' }))
                        }
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                        <Text style={styles.sectionActionBlue}>{t('browse.filmSeeAllTrending')}</Text>
                        <MaterialIcon name="chevron-right" size={16} color="#3b82f6" />
                      </TouchableOpacity>
                    </View>

                    {trendingFilmsLoading ? (
                      <LightweightSkeletonList isDark={isDark} numColumns={resultCols} />
                    ) : trendingFilms.length > 0 ? (
                      <View style={resultCols > 1 ? styles.twoColFlexGrid : { gap: 10 }}>
                        {trendingFilms.map(film => (
                          <BrowseFilmCard
                            key={film.id}
                            item={film}
                            isDark={isDark}
                            navigation={navigation}
                            styleOverride={
                              resultCols > 1 ? { width: Math.floor((usableWidth - 10) / 2), marginBottom: 0 } : undefined
                            }
                          />
                        ))}
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.infoBanner,
                          {
                            backgroundColor: isDark ? '#141418' : '#ffffff',
                            borderColor: isDark ? '#24242b' : '#e2e8f0',
                          },
                        ]}>
                        <Text style={[styles.infoBannerTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                          {t('browse.filmSearchBannerTitle')}
                        </Text>
                        <Text style={[styles.infoBannerDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                          {t('browse.filmSearchBannerDesc')}
                        </Text>
                      </View>
                    )}
                  </View>
                </>
              )}

              {/* KOMIK HUB */}
              {activeTab === 'manga' && (
                <>
                  <View style={styles.toolsRow}>
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.dispatch(StackActions.push('SeeMore', { type: 'ComicsList' }))}
                      style={[
                        styles.toolTile,
                        {
                          backgroundColor: isDark ? '#141418' : '#ffffff',
                          borderColor: isDark ? '#24242b' : '#e2e8f0',
                        },
                      ]}>
                      <View style={[styles.toolIconCircle, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff' }]}>
                        <MaterialIcon name="auto-stories" size={18} color="#3b82f6" />
                      </View>
                      <Text style={[styles.toolLabel, { color: isDark ? '#e4e4e7' : '#1e293b' }]} numberOfLines={1}>
                        {t('browse.quickToolsLatest')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.dispatch(StackActions.push('SeeMore', { type: 'ComicsPopular' }))}
                      style={[
                        styles.toolTile,
                        {
                          backgroundColor: isDark ? '#141418' : '#ffffff',
                          borderColor: isDark ? '#24242b' : '#e2e8f0',
                        },
                      ]}>
                      <View style={[styles.toolIconCircle, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fffbeb' }]}>
                        <MaterialIcon name="whatshot" size={18} color="#f59e0b" />
                      </View>
                      <Text style={[styles.toolLabel, { color: isDark ? '#e4e4e7' : '#1e293b' }]} numberOfLines={1}>
                        {t('browse.quickToolsPopular')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => navigation.dispatch(StackActions.push('SeeMore', { type: 'ComicsManhwa' }))}
                      style={[
                        styles.toolTile,
                        {
                          backgroundColor: isDark ? '#141418' : '#ffffff',
                          borderColor: isDark ? '#24242b' : '#e2e8f0',
                        },
                      ]}>
                      <View style={[styles.toolIconCircle, { backgroundColor: isDark ? 'rgba(139, 92, 246, 0.16)' : '#f5f3ff' }]}>
                        <MaterialIcon name="trending-up" size={18} color="#8b5cf6" />
                      </View>
                      <Text style={[styles.toolLabel, { color: isDark ? '#e4e4e7' : '#1e293b' }]} numberOfLines={1}>
                        {t('browse.quickToolsManhwa')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={[styles.sectionTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                        {t('search.popularTrending')}
                      </Text>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.horizontalGapRow}>
                      {COMIC_QUICK_SEARCHES.map(title => (
                        <TouchableOpacity
                          key={title}
                          activeOpacity={0.75}
                          onPress={() => {
                            setSearchText(title);
                            executeSearch(title, 'manga');
                          }}
                          style={[
                            styles.trendingQuickChip,
                            {
                              backgroundColor: isDark ? '#1a1510' : '#fffbeb',
                              borderColor: isDark ? '#3a2c16' : '#fde68a',
                            },
                          ]}>
                          <MaterialIcon name="whatshot" size={14} color="#f59e0b" />
                          <Text
                            style={[
                              styles.trendingQuickText,
                              { color: isDark ? '#fde68a' : '#92400e' },
                            ]}>
                            {title}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                </>
              )}

              {/* SEARCH BY GENRE SECTION (Anime & Komik) */}
              {(activeTab === 'anime' || activeTab === 'manga') && (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sectionTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                        {activeTab === 'anime'
                          ? t('browse.browseAnimeGenres')
                          : t('browse.browseComicGenres')}
                      </Text>
                      <Text style={[styles.sectionSub, { color: isDark ? '#71717a' : '#64748b' }]}>
                        {activeTab === 'anime'
                          ? t('browse.genreCatalogSource', {
                              source: ANIME_SOURCE_LABELS[activeAnimeSource],
                            })
                          : `${t('browse.genreCatalogComicsDesc')} • ${COMIC_SOURCE_LABELS[activeComicSource]}`}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.countBadge,
                        { backgroundColor: isDark ? '#181820' : '#e2e8f0' },
                      ]}>
                      <Text style={[styles.countBadgeText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                        {t('browse.genresCount', { count: filteredGenres.length })}
                      </Text>
                    </View>
                  </View>

                  {/* Client-side Instant Genre Filter & Mood Buckets (0 API requests) */}
                  <View
                    style={[
                      styles.genreFilterInputWrap,
                      {
                        backgroundColor: isDark ? '#141418' : '#ffffff',
                        borderColor: isDark ? '#24242b' : '#e2e8f0',
                      },
                    ]}>
                    <MaterialIcon name="tune" size={16} color={isDark ? '#71717a' : '#64748b'} />
                    <TextInput
                      style={[styles.genreFilterInput, { color: isDark ? '#f4f4f6' : '#0f172a' }]}
                      placeholder={t('browse.searchGenrePlaceholder')}
                      placeholderTextColor={isDark ? '#71717a' : '#94a3b8'}
                      value={genreFilterText}
                      onChangeText={setGenreFilterText}
                      autoCorrect={false}
                    />
                    {genreFilterText.length > 0 && (
                      <TouchableOpacity onPress={() => setGenreFilterText('')} hitSlop={6}>
                        <MaterialIcon name="close" size={16} color={isDark ? '#a1a1aa' : '#64748b'} />
                      </TouchableOpacity>
                    )}
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.bucketRow}>
                    {GENRE_BUCKETS.map(b => {
                      const active = genreBucket === b.key;
                      return (
                        <TouchableOpacity
                          key={b.key}
                          activeOpacity={0.75}
                          onPress={() => setGenreBucket(b.key)}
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
                              styles.bucketChipText,
                              {
                                color: active
                                  ? '#ffffff'
                                  : isDark
                                  ? '#cbd5e1'
                                  : '#475569',
                              },
                            ]}>
                            {t(b.labelKey as any)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {filteredGenres.length > 0 ? (
                    <View style={[styles.genreBentoGrid, { gap: genreGap }]}>
                      {filteredGenres.map(g => (
                        <GenreBentoCard
                          key={`${g.slug}-${g.name}`}
                          genre={g}
                          width={genreCardWidth}
                          isDark={isDark}
                          subtitleText={subtitleLabel}
                          onPress={onGenrePress}
                        />
                      ))}
                    </View>
                  ) : (
                    <View style={styles.genreEmptyBox}>
                      <Text style={{ color: isDark ? '#71717a' : '#64748b', fontSize: 13 }}>
                        {t('browse.genreNotFound')}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* AKUN HUB */}
              {activeTab === 'akun' && (
                <View style={{ gap: 12 }}>
                  <View
                    style={[
                      styles.infoBanner,
                      {
                        backgroundColor: isDark ? '#141418' : '#ffffff',
                        borderColor: isDark ? '#24242b' : '#e2e8f0',
                      },
                    ]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                      <View
                        style={[
                          styles.toolIconCircle,
                          { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff' },
                        ]}>
                        <MaterialIcon name="group" size={18} color="#3b82f6" />
                      </View>
                      <Text style={[styles.infoBannerTitle, { color: isDark ? '#f4f4f6' : '#0f172a', marginBottom: 0 }]}>
                        {t('profile.searchUsersTitle')}
                      </Text>
                    </View>
                    <Text style={[styles.infoBannerDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {searchText.trim().length === 1
                        ? t('profile.searchUsersPrompt')
                        : t('browse.searchUsersBannerDesc')}
                    </Text>
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.78}
                    onPress={() => navigation.navigate('ForumPage')}
                    style={[
                      styles.communityCard,
                      {
                        backgroundColor: isDark ? '#141418' : '#ffffff',
                        borderColor: isDark ? '#24242b' : '#e2e8f0',
                      },
                    ]}>
                    <View
                      style={[
                        styles.genreIconBadge,
                        { backgroundColor: isDark ? 'rgba(139, 92, 246, 0.18)' : '#f5f3ff' },
                      ]}>
                      <MaterialIcon name="forum" size={20} color="#8b5cf6" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.communityCardTitle, { color: isDark ? '#f4f4f6' : '#0f172a' }]}>
                        {t('browse.accountForumTitle')}
                      </Text>
                      <Text style={[styles.communityCardSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        {t('browse.accountForumSub')}
                      </Text>
                    </View>
                    <MaterialIcon name="chevron-right" size={20} color={isDark ? '#52525b' : '#94a3b8'} />
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centeredShell: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
  },
  topTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 6,
    gap: 10,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 185,
  },
  sourceDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  sourcePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  header: { paddingTop: 2, paddingBottom: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    height: 46,
    borderWidth: 1,
  },
  input: { flex: 1, height: '100%', paddingHorizontal: 10, fontSize: 14 },
  searchGoBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
    marginRight: 7,
  },
  searchGoBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  visualSearchBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },
  segmentedOuter: {
    paddingBottom: 10,
  },
  segmentedTrack: {
    flexDirection: 'row',
    borderRadius: 13,
    padding: 3,
    borderWidth: 1,
    gap: 3,
  },
  segmentPill: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
  },
  segmentText: {
    fontSize: 12,
  },
  sectionBlock: { marginBottom: 20 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  sectionSub: { fontSize: 12, marginTop: 2 },
  sectionActionBlue: { fontSize: 12.5, color: '#3b82f6', fontWeight: '700' },
  horizontalGapRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  recentText: { fontSize: 12.5, fontWeight: '600' },
  toolsRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 18,
  },
  toolTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  toolIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolLabel: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  trendingQuickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  trendingQuickText: { fontSize: 12, fontWeight: '700' },
  filmCatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  quickTagText: { fontSize: 12.5, fontWeight: '600' },
  countBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countBadgeText: { fontSize: 11, fontWeight: '700' },
  genreFilterInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 11,
    marginBottom: 10,
  },
  genreFilterInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  bucketRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 12,
    paddingVertical: 1,
  },
  bucketChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  bucketChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  genreBentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  genreIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genreEmptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  feedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    marginBottom: 12,
  },
  feedBannerTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  feedBannerSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  feedBannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bannerActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  bannerActionTextBlue: {
    color: '#3b82f6',
    fontSize: 11.5,
    fontWeight: '700',
  },
  bannerActionTextMuted: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  loadMoreWrap: {
    paddingTop: 6,
    paddingBottom: 16,
    alignItems: 'center',
  },
  loadMoreBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  loadMoreBtnText: {
    color: '#3b82f6',
    fontSize: 13,
    fontWeight: '700',
  },
  skeletonWrap: {
    paddingTop: 4,
  },
  skeletonGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  twoColFlexGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  infoBanner: { padding: 16, borderRadius: 13, borderWidth: 1 },
  infoBannerTitle: { fontSize: 14.5, fontWeight: '700', marginBottom: 6 },
  infoBannerDesc: { fontSize: 13, lineHeight: 19 },
  communityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 13,
    borderWidth: 1,
  },
  communityCardTitle: { fontSize: 14.5, fontWeight: '700' },
  communityCardSub: { fontSize: 12, marginTop: 2 },
  resultCard: {
    flexDirection: 'row',
    padding: 10,
    borderRadius: 13,
    borderWidth: 1,
    marginBottom: 10,
  },
  resultCardGrid: {
    flex: 1,
    marginHorizontal: 4,
  },
  cardImage: { width: 74, height: 104, borderRadius: 8, backgroundColor: '#18181b' },
  cardContent: { flex: 1, paddingLeft: 12, justifyContent: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  tagBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  tagBadgeText: { fontSize: 10.5, fontWeight: '700' },
  metaText: { fontSize: 11.5 },
  cardSub: { fontSize: 12, lineHeight: 16, marginTop: 5 },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    marginBottom: 8,
  },
  accountAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  accountAvatarImg: { width: '100%', height: '100%' },
  accountInfo: { marginLeft: 12, flex: 1 },
  accountName: { fontSize: 14, fontWeight: '700' },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    minHeight: 260,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  emptySubtitle: { fontSize: 13, textAlign: 'center', lineHeight: 19, maxWidth: 280 },
  emptySwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  emptySwitchBtnText: {
    color: '#3b82f6',
    fontSize: 13,
    fontWeight: '700',
  },
});

export default memo(BrowsePage);
