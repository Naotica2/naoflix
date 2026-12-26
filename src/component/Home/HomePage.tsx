import MDIcon from '@react-native-vector-icons/material-design-icons';
import { StackActions, useFocusEffect } from '@react-navigation/native';
import React, { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { RefreshControl } from 'react-native-gesture-handler';
import { EpisodeBaruHomeContext, ComicsListContext } from '../../misc/context';
import { TranslationKey, useLanguage } from '../../misc/LanguageContext';
import { AnimeSchedule, NewAnimeList } from '../../types/anime';
import { HistoryItemKey } from '../../types/databaseTarget';
import { HistoryJSON } from '../../types/historyJSON';
import AnimeAPI from '../../utils/AnimeAPI';
import { fetchLatestAnimeIndoDomain } from '../../utils/scrapers/animeindo';
import { DatabaseManager, useModifiedKeyValueIfFocused } from '../../utils/DatabaseManager';
import { getSourceVersion } from '../../utils/sourcePreferences';
import offlineDownloadManager from '../../utils/offlineDownloadManager';
import { ActiveDownloadItem } from '../../types/offlineAnime';
import {
  LatestComicsRelease,
  getLatestComicsReleases,
  getPopularComicsReleases,
  getManhwaWebtoonReleases,
} from '../../utils/scrapers/comicsv2';
import { FilmAPI } from '../../utils/FilmAPI';
import { invalidateRequestCache } from '../../utils/requestCache';
import { FilmSearchItem } from '../../types/film';

import Announcment from '../misc/Announcement';
import NaoFlixLogo from '../misc/NaoFlixLogo';
import { getEpisodeNumberFromLabel, loadAnimeStills } from '../../utils/animeEpisodeStills';
import {
  getEpisodeFilmStill,
  loadFilmStills,
  parseFilmSeasonEpisode,
} from '../../utils/filmEpisodeStills';
import { useAuth } from '../../misc/AuthContext';
import { getDmInboxCache } from '../../utils/dmCache';
import {
  AppBar,
  AppText,
  Button,
  HeroCarousel,
  HeroSlide,
  IconButton,
  LandscapeCard,
  PosterCard,
  ProgressBar,
  Rail,
  ScheduleCard,
  SegmentedControl,
  Sheet,
  Surface,
  useTheme,
} from '../../ui';

type CategoryFilter = 'all' | 'anime' | 'film' | 'comics';

const CATEGORY_TABS: { key: CategoryFilter; labelKey: TranslationKey }[] = [
  { key: 'all', labelKey: 'lists.filterAll' },
  { key: 'anime', labelKey: 'lists.filterAnime' },
  { key: 'film', labelKey: 'lists.filterFilms' },
  { key: 'comics', labelKey: 'lists.filterComics' },
];

interface HomeHeroItem extends HeroSlide {
  actionText: string;
  onPress: () => void;
  onDetailPress?: () => void;
}

function formatWatchTime(seconds?: number | null): string | undefined {
  if (!seconds || seconds <= 0) return undefined;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/* ------------------------------------------------------------------ */
/* Continue Watching                                                   */
/* ------------------------------------------------------------------ */

const ContinueWatchingRow = memo(function ContinueWatchingRow({
  navigation,
  category,
}: {
  navigation: any;
  category: CategoryFilter;
}) {
  const { t } = useLanguage();
  const { width: sw } = useWindowDimensions();

  const historyKeys = useModifiedKeyValueIfFocused(
    'historyKeyCollectionsOrder',
    state => {
      try {
        const parsed = JSON.parse(state);
        return Array.isArray(parsed) ? (parsed as HistoryItemKey[]) : [];
      } catch {
        return [] as HistoryItemKey[];
      }
    },
    [] as HistoryItemKey[],
  );

  const [historyItems, setHistoryItems] = useState<(HistoryJSON & { contentType: string })[]>([]);
  const [stillUrls, setStillUrls] = useState<Record<string, string>>({});
  const [filmStills, setFilmStills] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const loadItems = async () => {
      if (category === 'comics') {
        if (!cancelled) setHistoryItems([]);
        return;
      }

      const candidates: { key: HistoryItemKey; isMovie: boolean }[] = [];
      for (const key of historyKeys.slice(0, 20)) {
        const parts = key.split(':');
        const isComics = parts[parts.length - 2] === 'true';
        const isMovie = parts[parts.length - 1] === 'true';
        if (isComics) continue;
        if (category === 'film' && !isMovie) continue;
        if (category === 'anime' && isMovie) continue;
        candidates.push({ key, isMovie });
        if (candidates.length >= 12) break;
      }

      if (candidates.length === 0) {
        if (!cancelled) {
          setHistoryItems(prev => (prev.length === 0 ? prev : []));
        }
        return;
      }

      const rawList = await Promise.all(
        candidates.map(c => DatabaseManager.get(c.key).catch(() => null)),
      );
      if (cancelled) return;

      const items: (HistoryJSON & { contentType: string })[] = [];
      for (let i = 0; i < rawList.length; i++) {
        const raw = rawList[i];
        if (!raw) continue;
        try {
          const parsed: HistoryJSON = JSON.parse(raw);
          if (parsed.link?.includes('meionovel')) continue;
          if (parsed.title && parsed.link) {
            const contentType =
              candidates[i].isMovie || parsed.link.startsWith('film://') || parsed.isMovie
                ? 'movie'
                : 'anime';
            items.push({ ...parsed, contentType });
          }
          if (items.length >= 8) break;
        } catch {}
      }
      setHistoryItems(items);

      // Upgrade item anime yang belum punya screenshot episode asli (max 3 request paralel queue).
      let animeFetches = 0;
      for (const it of items) {
        if (it.contentType !== 'anime' || it.episodeThumbnail) continue;
        if (animeFetches >= 3) break;
        const epNum = getEpisodeNumberFromLabel(it.episode || '');
        if (!epNum) continue;
        animeFetches += 1;
        const itemKey = `${it.title}|${it.episode || ''}`;
        loadAnimeStills(it.title)
          .then(res => {
            const url = res?.episodes?.[epNum];
            if (!cancelled && url) {
              setStillUrls(prev => (prev[itemKey] === url ? prev : { ...prev, [itemKey]: url }));
            }
          })
          .catch(() => {});
      }

      let filmFetches = 0;
      for (const it of items) {
        if (it.contentType !== 'movie') continue;
        if (filmFetches >= 3) break;
        const se = parseFilmSeasonEpisode(it.episode, it.link);
        const isTV = Boolean(se);
        const itemKey = `${it.title}|${it.episode || ''}|${it.link || ''}`;
        filmFetches += 1;
        loadFilmStills(it.title, isTV)
          .then(res => {
            const url =
              isTV && se ? getEpisodeFilmStill(res, se.season, se.episode) : res?.backdrop;
            if (!cancelled && url) {
              setFilmStills(prev => (prev[itemKey] === url ? prev : { ...prev, [itemKey]: url }));
            }
          })
          .catch(() => {});
      }
    };
    loadItems();
    return () => {
      cancelled = true;
    };
  }, [historyKeys, category]);

  if (category === 'comics' || historyItems.length === 0) return null;

  const cardWidth = Math.max(232, Math.min(300, Math.round(sw * 0.68)));

  return (
    <Rail
      title={t('home.continueWatching')}
      data={historyItems}
      keyExtractor={(item, i) => item.link || `${item.title}-${i}`}
      renderItem={item => {
        const resolvedStill =
          item.episodeThumbnail ||
          stillUrls[`${item.title}|${item.episode || ''}`] ||
          filmStills[`${item.title}|${item.episode || ''}|${item.link || ''}`] ||
          undefined;
        return (
          <LandscapeCard
            width={cardWidth}
            title={item.title}
            imageUrl={item.thumbnailUrl}
            stillUrl={resolvedStill}
            posterFallback={item.contentType === 'movie' && !resolvedStill}
            stillArtworkUrl={item.thumbnailUrl}
            stillSeed={
              resolvedStill || item.contentType === 'movie'
                ? undefined
                : `${item.title}-${item.episode || item.link || ''}`
            }
            timestampLabel={formatWatchTime(item.lastDuration)}
            badge={item.episode || undefined}
            meta={item.episode || undefined}
            progress={
              (item.lastDuration ?? 0) > 0
                ? Math.min(1, (item.lastDuration || 0) / 1440)
                : undefined
            }
            onPress={() => {
              navigation.dispatch(
                StackActions.push('FromUrl', {
                  title: item.title,
                  link: item.link,
                  type: item.contentType,
                  historyData: item,
                  thumbnailUrl: item.thumbnailUrl,
                }),
              );
            }}
          />
        );
      }}
    />
  );
});

/* ------------------------------------------------------------------ */
/* Active download banner                                              */
/* ------------------------------------------------------------------ */

const ActiveDownloadBanner = memo(function ActiveDownloadBanner({
  navigation,
}: {
  navigation: any;
}) {
  const { t } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const [activeDownloads, setActiveDownloads] = useState<ActiveDownloadItem[]>([]);

  useEffect(() => {
    return offlineDownloadManager.subscribeProgress(activeMap => {
      setActiveDownloads(Array.from(activeMap.values()));
    });
  }, []);

  if (activeDownloads.length === 0) return null;

  const downloadingItem = activeDownloads.find(d => d.status === 'downloading');
  const networkPausedCount = activeDownloads.filter(
    d => d.status === 'paused' && d.pauseReason === 'network',
  ).length;
  const isAllPaused = !downloadingItem;
  const primaryItem = downloadingItem || activeDownloads[0];

  const bannerText = downloadingItem
    ? t('home.bannerDownloading', {
        count: activeDownloads.length,
        percent: downloadingItem.progressPercent,
      })
    : networkPausedCount > 0
      ? t('home.bannerNetworkPaused', { count: networkPausedCount })
      : t('home.bannerPaused', { count: activeDownloads.length });

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => navigation.navigate('MyListsPage', { initialTab: 'downloads' })}
      style={({ pressed }) => [
        {
          marginHorizontal: spacing.lg,
          marginTop: spacing.sm,
          padding: 12,
          borderRadius: radius.md,
          backgroundColor: colors.surface2,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <View style={styles.dlTop}>
        <MDIcon
          name={isAllPaused ? 'pause-circle-outline' : 'download-outline'}
          size={18}
          color={colors.accentText}
        />
        <AppText
          variant="meta"
          numberOfLines={1}
          style={{ flex: 1, marginLeft: 7, fontWeight: '600', color: colors.accentText }}>
          {bannerText}
        </AppText>
        <MDIcon name="chevron-right" size={18} color={colors.accentText} />
      </View>
      <ProgressBar
        value={Math.max(4, primaryItem.progressPercent) / 100}
        height={4}
        color={colors.accent}
        trackColor={colors.surface3}
        style={{ marginTop: 8 }}
      />
    </Pressable>
  );
});

/* ------------------------------------------------------------------ */
/* Home screen                                                         */
/* ------------------------------------------------------------------ */

function HomePage({ navigation }: { navigation: any }) {
  const { colors, spacing, radius, type } = useTheme();
  const { user } = useAuth();
  const { t } = useLanguage();
  const unreadDmCount = useMemo(() => {
    if (!user?.id) return 0;
    const cached = getDmInboxCache(user.id);
    return (cached?.items || []).reduce(
      (sum, it: any) => sum + (it.status === 'accepted' ? Number(it.unread_count) || 0 : 0),
      0,
    );
  }, [user?.id]);

  const { paramsState: animeData, setParamsState: setAnimeData } =
    useContext(EpisodeBaruHomeContext);
  const { paramsState: comicsData, setParamsState: setComicsData } = useContext(ComicsListContext);

  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [refresh, setRefresh] = useState(false);
  const [filmData, setFilmData] = useState<FilmSearchItem[] | null>(null);
  const [offlineCount, setOfflineCount] = useState(
    () => offlineDownloadManager.getOfflineAnimeList().length,
  );

  const [popularComics, setPopularComics] = useState<LatestComicsRelease[] | null>(null);
  const [latestFilms, setLatestFilms] = useState<FilmSearchItem[] | null>(null);
  const [animeMovies, setAnimeMovies] = useState<NewAnimeList[] | null>(null);
  const [manhwaList, setManhwaList] = useState<LatestComicsRelease[] | null>(null);
  const [scheduleData, setScheduleData] = useState<Record<string, AnimeSchedule[]> | null>(null);
  const [heroArt, setHeroArt] = useState<Record<string, string>>({});

  const [joinDialogVisible, setJoinDialogVisible] = useState(false);
  const [roomIdInput, setRoomIdInput] = useState('');

  const lastSourceVersionRef = useRef(getSourceVersion());

  useEffect(() => {
    return offlineDownloadManager.subscribeList(list => {
      setOfflineCount(list.length);
    });
  }, []);

  // Automatically refresh anime & comic feeds whenever active source changes in ExtensionManager
  useFocusEffect(
    useCallback(() => {
      const currentVersion = getSourceVersion();
      if (currentVersion !== lastSourceVersionRef.current) {
        lastSourceVersionRef.current = currentVersion;
        setAnimeMovies(null);
        setScheduleData(null);
        setComicsData?.(undefined);
        setPopularComics(null);
        setManhwaList(null);
        setRefresh(true);
        AnimeAPI.home()
          .then(data => {
            if (data) setAnimeData?.(data);
          })
          .catch(() => {})
          .finally(() => setRefresh(false));
      }
    }, [setAnimeData, setComicsData]),
  );

  useEffect(() => {
    if (filmData !== null) return;
    FilmAPI.getTrending(0)
      .then(res => setFilmData(res))
      .catch(() => setFilmData([]));
  }, [filmData]);

  useEffect(() => {
    if (comicsData !== undefined) return;
    getLatestComicsReleases(1)
      .then(res => setComicsData?.(res))
      .catch(() => setComicsData?.([]));
  }, [comicsData, setComicsData]);

  useEffect(() => {
    if ((selectedCategory === 'all' || selectedCategory === 'comics') && popularComics === null) {
      getPopularComicsReleases(1)
        .then(res => setPopularComics(res || []))
        .catch(() => setPopularComics([]));
    }
  }, [selectedCategory, popularComics]);

  useEffect(() => {
    if ((selectedCategory === 'all' || selectedCategory === 'comics') && manhwaList === null) {
      getManhwaWebtoonReleases(1)
        .then(res => setManhwaList(res || []))
        .catch(() => setManhwaList([]));
    }
  }, [selectedCategory, manhwaList]);

  useEffect(() => {
    if ((selectedCategory === 'all' || selectedCategory === 'film') && latestFilms === null) {
      FilmAPI.getTrending(1)
        .then(res => setLatestFilms(res || []))
        .catch(() => setLatestFilms([]));
    }
  }, [selectedCategory, latestFilms]);

  useEffect(() => {
    if (animeMovies === null) {
      AnimeAPI.searchMovies(1)
        .then(res => {
          const list: NewAnimeList[] = (res.result || []).map(r => ({
            title: r.title,
            thumbnailUrl: r.thumbnailUrl,
            episode: 'Movie',
            streamingLink: r.animeUrl,
            releaseDate: '',
            releaseDay: '',
          }));
          setAnimeMovies(list);
        })
        .catch(() => setAnimeMovies([]));
    }
  }, [selectedCategory, animeMovies]);

  useEffect(() => {
    if (selectedCategory === 'anime' && scheduleData === null) {
      AnimeAPI.jadwalAnime()
        .then(res => setScheduleData(res || {}))
        .catch(() => setScheduleData({}));
    }
  }, [selectedCategory, scheduleData]);

  const todayIndo = useMemo(() => {
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return days[new Date().getDay()];
  }, []);

  const todayDisplay = t(`schedule.dayFull.${todayIndo}` as TranslationKey);

  const todayAnime = useMemo(() => {
    if (scheduleData && scheduleData[todayIndo]?.length) {
      return scheduleData[todayIndo];
    }
    if (!animeData?.jadwalAnime) return [];
    return animeData.jadwalAnime[todayIndo] || [];
  }, [scheduleData, animeData?.jadwalAnime, todayIndo]);

  useEffect(() => {
    const titles = Array.from(
      new Set(
        (animeData?.newAnime || [])
          .slice(0, 2)
          .map(x => x.title)
          .filter(Boolean),
      ),
    );
    const films = (filmData || []).slice(0, 2);
    if (titles.length === 0 && films.length === 0) return;
    let alive = true;
    titles.forEach(title => {
      loadAnimeStills(title)
        .then(res => {
          const url = res?.fanart || res?.banner;
          if (alive && url) {
            setHeroArt(prev => (prev[title] === url ? prev : { ...prev, [title]: url }));
          }
        })
        .catch(() => {});
    });
    films.forEach(film => {
      const isTV = film.subjectType === 2 || film.type === 'TV' || film.type === 'Series';
      loadFilmStills(film.title, isTV)
        .then(res => {
          if (alive && res?.backdrop) {
            const backdrop = res.backdrop;
            setHeroArt(prev =>
              prev[film.title] === backdrop ? prev : { ...prev, [film.title]: backdrop },
            );
          }
        })
        .catch(() => {});
    });
    return () => {
      alive = false;
    };
  }, [animeData?.newAnime, filmData]);

  const heroItems: HomeHeroItem[] = useMemo(() => {
    if (selectedCategory === 'comics') {
      return (comicsData || []).slice(0, 5).map((item, idx) => ({
        id: `hero-comic-${idx}`,
        title: item.title,
        imageUrl: item.thumbnailUrl,
        badge: t('home.heroBadgeComic'),
        subtitle: item.latestChapter || t('home.heroBadgeLatestEp'),
        actionText: t('home.actionRead'),
        primaryLabel: t('home.actionRead'),
        onPress: () => {
          navigation.dispatch(
            StackActions.push('FromUrl', {
              title: item.title,
              link: item.detailUrl,
              type: 'comics',
            }),
          );
        },
        onPrimary: () => {
          navigation.dispatch(
            StackActions.push('FromUrl', {
              title: item.title,
              link: item.detailUrl,
              type: 'comics',
            }),
          );
        },
        secondaryLabel: t('player.detail'),
        onDetailPress: () => {
          navigation.dispatch(
            StackActions.push('FromUrl', {
              title: item.title,
              link: item.detailUrl,
              type: 'comics',
              forceDetail: true,
            }),
          );
        },
        onSecondary: () => {
          navigation.dispatch(
            StackActions.push('FromUrl', {
              title: item.title,
              link: item.detailUrl,
              type: 'comics',
              forceDetail: true,
            }),
          );
        },
      }));
    }

    if (selectedCategory === 'film') {
      return (filmData || []).slice(0, 5).map((item, idx) => {
        const open = () => navigation.dispatch(StackActions.push('FilmDetail', { data: item }));
        return {
          id: `hero-film-${idx}`,
          title: item.title,
          imageUrl: heroArt[item.title] || item.cover || item.poster,
          badge: item.subjectType === 2 ? t('home.heroBadgeSeries') : t('home.heroBadgeMovie'),
          subtitle: item.imdbRatingValue ? `Rating: ${item.imdbRatingValue}` : item.year || '',
          actionText: t('home.actionWatch'),
          primaryLabel: t('home.actionWatch'),
          onPress: open,
          onPrimary: open,
          secondaryLabel: t('player.detail'),
          onDetailPress: open,
          onSecondary: open,
        };
      });
    }

    return (animeData?.newAnime || []).slice(0, 5).map((item, idx) => {
      const open = (forceDetail?: boolean) =>
        navigation.dispatch(
          StackActions.push('FromUrl', {
            title: item.title,
            link: item.streamingLink,
            type: 'anime',
            ...(forceDetail ? { forceDetail: true } : {}),
          }),
        );
      return {
        id: `hero-anime-${idx}`,
        title: item.title,
        imageUrl: heroArt[item.title] || item.thumbnailUrl,
        badge: t('home.heroBadgeAnime'),
        subtitle: item.episode,
        actionText: t('home.actionWatch'),
        primaryLabel: t('home.actionWatch'),
        onPress: () => open(false),
        onPrimary: () => open(false),
        secondaryLabel: t('player.detail'),
        onDetailPress: () => open(true),
        onSecondary: () => open(true),
      };
    });
  }, [selectedCategory, comicsData, filmData, animeData, navigation, t, heroArt]);

  const onRefresh = useCallback(() => {
    setRefresh(true);
    invalidateRequestCache('anime:');
    invalidateRequestCache('comics:');
    invalidateRequestCache('film:');
    setAnimeData?.(val => (val ? { ...val, newAnime: [] } : { newAnime: [], jadwalAnime: {} }));
    setComicsData?.(undefined);
    setFilmData(null);
    setPopularComics(null);
    setLatestFilms(null);
    setAnimeMovies(null);
    setScheduleData(null);
    setManhwaList(null);

    Promise.all([
      fetchLatestAnimeIndoDomain()
        .catch(() => {})
        .then(() => AnimeAPI.home())
        .then(data => setAnimeData?.(data))
        .catch(() => {}),
      getLatestComicsReleases(1)
        .then(z => setComicsData?.(z))
        .catch(() => setComicsData?.([])),
      FilmAPI.getTrending(0)
        .then(z => setFilmData(z))
        .catch(() => setFilmData([])),
    ]).finally(() => {
      setRefresh(false);
    });
  }, [setAnimeData, setComicsData]);

  const openSchedule = useCallback(() => {
    navigation.dispatch(StackActions.push('AnimeSchedule'));
  }, [navigation]);

  const goSeeMore = useCallback(
    (seeMoreType: string) => {
      navigation.dispatch(StackActions.push('SeeMore', { type: seeMoreType }));
    },
    [navigation],
  );

  const openNobar = useCallback(() => {
    const raw = roomIdInput.trim();
    if (!raw) return;
    const queryMatch = raw.match(/[?&](?:room|roomId)=([A-Za-z0-9_-]+)/i);
    const pathMatch = raw.match(/(?:naoflix|aniflix):\/\/nobar\/([A-Za-z0-9_-]+)/i);
    const cleanRoomId = (
      queryMatch?.[1] ||
      pathMatch?.[1] ||
      raw.replace(/[^A-Za-z0-9_-]/g, '')
    ).toUpperCase();
    if (cleanRoomId) {
      setJoinDialogVisible(false);
      setRoomIdInput('');
      navigation.dispatch(StackActions.push('JoinNobar', { roomId: cleanRoomId }));
    }
  }, [navigation, roomIdInput]);

  const isAppearingOffline =
    (animeData?.newAnime?.length ?? 0) === 0 && filmData !== null && filmData.length === 0;

  /* ----------------------------- renderers ----------------------------- */

  const renderAnimeItem = useCallback(
    (item: NewAnimeList) => (
      <PosterCard
        title={item.title}
        imageUrl={item.thumbnailUrl}
        badge={item.episode || undefined}
        meta={item.releaseDay || undefined}
        onPress={() =>
          navigation.dispatch(
            StackActions.push('FromUrl', {
              title: item.title,
              link: item.streamingLink,
              type: 'anime',
              thumbnailUrl: item.thumbnailUrl,
            }),
          )
        }
      />
    ),
    [navigation],
  );

  const renderComicItem = useCallback(
    (item: LatestComicsRelease) => {
      const chapter =
        item.latestChapter && item.latestChapter !== '?'
          ? /^ch/i.test(String(item.latestChapter).trim())
            ? String(item.latestChapter).trim()
            : `Ch. ${item.latestChapter}`
          : undefined;
      return (
        <PosterCard
          title={item.title}
          imageUrl={item.thumbnailUrl}
          badge={chapter}
          meta={item.type || undefined}
          onPress={() =>
            navigation.dispatch(
              StackActions.push('FromUrl', {
                title: item.title,
                link: item.detailUrl,
                type: 'comics',
                thumbnailUrl: item.thumbnailUrl,
                synopsis: (item as any).shortDescription || undefined,
              }),
            )
          }
        />
      );
    },
    [navigation],
  );

  const renderFilmItem = useCallback(
    (item: FilmSearchItem) => (
      <PosterCard
        title={item.title}
        imageUrl={item.cover || item.poster}
        badge={
          item.subjectType === 2 || item.type === 'TV' || item.type === 'Series'
            ? t('player.tvSeriesBadge')
            : t('player.movieBadge')
        }
        meta={
          [item.year, item.rating ? `★ ${item.rating}` : null].filter(Boolean).join(' · ') ||
          undefined
        }
        onPress={() => navigation.dispatch(StackActions.push('FilmDetail', { data: item }))}
      />
    ),
    [navigation, t],
  );

  const renderScheduleItem = useCallback(
    (item: AnimeSchedule) => (
      <ScheduleCard
        title={item.title}
        imageUrl={item.thumbnailUrl}
        episodeLabel={item.estimatedEpisode || t('common.today')}
        timeLabel={item.estimatedTime || undefined}
        onPress={() =>
          navigation.dispatch(
            StackActions.push('FromUrl', {
              title: item.title,
              link: item.link,
              thumbnailUrl: item.thumbnailUrl,
              type: 'anime',
            }),
          )
        }
      />
    ),
    [navigation, t],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        left={
          <View style={styles.brand}>
            <NaoFlixLogo size={30} />
            <AppText style={styles.brandText}>NaoFlix</AppText>
          </View>
        }
        right={
          <IconButton
            icon="inbox-outline"
            onPress={() => navigation.navigate('MessagesPage')}
            badge={unreadDmCount > 0 ? unreadDmCount : undefined}
            accessibilityLabel={t('tabs.messages')}
          />
        }
      />

      <Announcment />
      <ActiveDownloadBanner navigation={navigation} />

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={
          <RefreshControl
            refreshing={refresh}
            onRefresh={onRefresh}
            progressBackgroundColor={colors.canvas}
            colors={[colors.accent]}
          />
        }>
        {heroItems.length > 0 ? <HeroCarousel items={heroItems} /> : null}

        <SegmentedControl
          items={CATEGORY_TABS.map(tab => ({ key: tab.key, label: t(tab.labelKey) }))}
          value={selectedCategory}
          onChange={key => setSelectedCategory(key as CategoryFilter)}
          style={{ marginTop: spacing.xs }}
        />

        <ContinueWatchingRow navigation={navigation} category={selectedCategory} />

        <View style={styles.quickCardsRow}>
          <Pressable
            accessibilityRole="button"
            onPress={openSchedule}
            style={({ pressed }) => [
              styles.quickCard,
              {
                backgroundColor: colors.surface1,
                borderColor: colors.hairline,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <View style={[styles.quickIcon, { backgroundColor: colors.accentSoft }]}>
              <MDIcon name="calendar-month-outline" size={20} color={colors.accentText} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText numberOfLines={1} style={{ fontWeight: '700', fontSize: 13.5 }}>
                {t('home.animeSchedule')}
              </AppText>
              <AppText numberOfLines={1} color="secondary" style={{ fontSize: 11, marginTop: 2 }}>
                {t('home.quickScheduleDesc')}
              </AppText>
            </View>
            <MDIcon name="chevron-right" size={18} color={colors.textMuted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setJoinDialogVisible(true)}
            style={({ pressed }) => [
              styles.quickCard,
              {
                backgroundColor: colors.surface1,
                borderColor: colors.hairline,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <View style={[styles.quickIcon, { backgroundColor: colors.accentSoft }]}>
              <MDIcon name="account-group-outline" size={20} color={colors.accentText} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText numberOfLines={1} style={{ fontWeight: '700', fontSize: 13.5 }}>
                {t('player.nobar')}
              </AppText>
              <AppText numberOfLines={1} color="secondary" style={{ fontSize: 11, marginTop: 2 }}>
                {t('home.quickNobarDesc')}
              </AppText>
            </View>
            <MDIcon name="chevron-right" size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        {isAppearingOffline ? (
          <Surface
            level={2}
            radius="lg"
            style={{
              marginHorizontal: spacing.lg,
              marginTop: spacing.md,
              padding: spacing.lg,
            }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MDIcon name="wifi-off" size={18} color={colors.accentText} />
              <AppText variant="section" style={{ flex: 1 }}>
                {t('home.offlineBannerTitle')}
              </AppText>
            </View>
            <AppText variant="body" color="secondary" style={{ marginTop: 6 }}>
              {t('home.offlineBannerDesc')}
            </AppText>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.md }}>
              {offlineCount > 0 ? (
                <Button
                  title={t('home.openOfflineVideos', { count: offlineCount })}
                  icon="download"
                  size="sm"
                  onPress={() => navigation.navigate('MyListsPage', { initialTab: 'downloads' })}
                />
              ) : null}
              <Button
                title={t('player.retry')}
                icon="refresh"
                variant="secondary"
                size="sm"
                onPress={onRefresh}
              />
            </View>
          </Surface>
        ) : null}

        {selectedCategory === 'all' && (
          <>
            <Rail
              title={t('home.sectionAnimeNew')}
              data={animeData?.newAnime}
              keyExtractor={(item: NewAnimeList, i: number) =>
                item.streamingLink || `${item.title}-${i}`
              }
              renderItem={renderAnimeItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('AnimeList')}
              emptyText={t('home.emptyOrOffline')}
            />
            <Rail
              title={t('home.sectionFilmTrending')}
              data={filmData}
              keyExtractor={(item: FilmSearchItem, i: number) => item.id || `${item.title}-${i}`}
              renderItem={renderFilmItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('FilmList')}
              emptyText={t('home.emptyOrOffline')}
            />
            <Rail
              title={t('home.sectionComicsNew')}
              data={comicsData}
              keyExtractor={(item: LatestComicsRelease, i: number) =>
                item.detailUrl || `${item.title}-${i}`
              }
              renderItem={renderComicItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('ComicsList')}
              emptyText={t('home.emptyOrOffline')}
            />
            <Rail
              title={t('home.sectionFilmCinema')}
              data={latestFilms}
              keyExtractor={(item: FilmSearchItem, i: number) => item.id || `${item.title}-${i}`}
              renderItem={renderFilmItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('FilmList')}
              emptyText={t('home.emptyOrOffline')}
            />
            <Rail
              title={t('home.sectionComicsPopular')}
              data={popularComics}
              keyExtractor={(item: LatestComicsRelease, i: number) =>
                item.detailUrl || `${item.title}-${i}`
              }
              renderItem={renderComicItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('ComicsPopular')}
              emptyText={t('home.emptyOrOffline')}
            />
            {manhwaList && manhwaList.length > 0 ? (
              <Rail
                title={t('home.sectionManhwa')}
                data={manhwaList}
                keyExtractor={(item: LatestComicsRelease, i: number) =>
                  item.detailUrl || `${item.title}-${i}`
                }
                renderItem={renderComicItem}
                actionLabel={t('common.seeMore')}
                onAction={() => goSeeMore('ComicsManhwa')}
                emptyText={t('home.emptyOrOffline')}
              />
            ) : null}
            {animeMovies && animeMovies.length > 0 ? (
              <Rail
                title={t('home.sectionAnimeMovies')}
                data={animeMovies}
                keyExtractor={(item: NewAnimeList, i: number) =>
                  item.streamingLink || `${item.title}-${i}`
                }
                renderItem={renderAnimeItem}
                actionLabel={t('common.seeMore')}
                onAction={() => goSeeMore('AnimeList')}
                emptyText={t('home.emptyOrOffline')}
              />
            ) : null}
          </>
        )}

        {selectedCategory === 'anime' && (
          <>
            <Rail
              title={t('home.sectionLatestEp')}
              data={animeData?.newAnime}
              keyExtractor={(item: NewAnimeList, i: number) =>
                item.streamingLink || `${item.title}-${i}`
              }
              renderItem={renderAnimeItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('AnimeList')}
              emptyText={t('home.emptyOrOffline')}
            />
            {todayAnime.length > 0 ? (
              <Rail
                title={t('home.sectionTodayRelease', { day: todayDisplay })}
                data={todayAnime}
                keyExtractor={(item: AnimeSchedule, i: number) => item.link || `${item.title}-${i}`}
                renderItem={renderScheduleItem}
                actionLabel={t('home.fullSchedule')}
                onAction={openSchedule}
                itemSeparator={10}
              />
            ) : null}
            {animeMovies && animeMovies.length > 0 ? (
              <Rail
                title={t('home.sectionAnimeMovies')}
                data={animeMovies}
                keyExtractor={(item: NewAnimeList, i: number) =>
                  item.streamingLink || `${item.title}-${i}`
                }
                renderItem={renderAnimeItem}
                actionLabel={t('common.seeMore')}
                onAction={() => goSeeMore('AnimeList')}
                emptyText={t('home.emptyOrOffline')}
              />
            ) : null}
          </>
        )}

        {selectedCategory === 'film' && (
          <>
            <Rail
              title={t('home.sectionFilmTrending')}
              data={filmData}
              keyExtractor={(item: FilmSearchItem, i: number) => item.id || `${item.title}-${i}`}
              renderItem={renderFilmItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('FilmList')}
              emptyText={t('home.emptyOrOffline')}
            />
            <Rail
              title={t('home.sectionFilmCinema')}
              data={latestFilms}
              keyExtractor={(item: FilmSearchItem, i: number) => item.id || `${item.title}-${i}`}
              renderItem={renderFilmItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('FilmList')}
              emptyText={t('home.emptyOrOffline')}
            />
          </>
        )}

        {selectedCategory === 'comics' && (
          <>
            <Rail
              title={t('home.sectionLatestChapters')}
              data={comicsData}
              keyExtractor={(item: LatestComicsRelease, i: number) =>
                item.detailUrl || `${item.title}-${i}`
              }
              renderItem={renderComicItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('ComicsList')}
              emptyText={t('home.emptyOrOffline')}
            />
            <Rail
              title={t('home.sectionComicsPopular')}
              data={popularComics}
              keyExtractor={(item: LatestComicsRelease, i: number) =>
                item.detailUrl || `${item.title}-${i}`
              }
              renderItem={renderComicItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('ComicsPopular')}
              emptyText={t('home.emptyOrOffline')}
            />
            <Rail
              title={t('home.sectionManhwa')}
              data={manhwaList}
              keyExtractor={(item: LatestComicsRelease, i: number) =>
                item.detailUrl || `${item.title}-${i}`
              }
              renderItem={renderComicItem}
              actionLabel={t('common.seeMore')}
              onAction={() => goSeeMore('ComicsManhwa')}
              emptyText={t('home.emptyOrOffline')}
            />
          </>
        )}
      </ScrollView>

      <Sheet
        visible={joinDialogVisible}
        onClose={() => setJoinDialogVisible(false)}
        title={t('home.joinRoomDialogTitle')}>
        <AppText variant="body" color="secondary" style={{ marginBottom: spacing.md }}>
          {t('home.joinRoomDialogDesc')}
        </AppText>
        <TextInput
          value={roomIdInput}
          onChangeText={setRoomIdInput}
          placeholder={t('home.joinRoomIdLabel')}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="characters"
          autoCorrect={false}
          style={{
            backgroundColor: colors.surface2,
            color: colors.textPrimary,
            borderRadius: radius.sm,
            paddingHorizontal: spacing.lg,
            height: 48,
            fontSize: type.body.fontSize,
          }}
        />
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            gap: 10,
            marginTop: spacing.lg,
          }}>
          <Button
            title={t('common.cancel')}
            variant="ghost"
            onPress={() => setJoinDialogVisible(false)}
          />
          <Button title={t('home.joinBtn')} onPress={openNobar} disabled={!roomIdInput.trim()} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6 },
  nf: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  nfText: { color: '#FFFFFF', fontSize: 11, lineHeight: 13, fontWeight: '800', letterSpacing: 0.2 },
  brandText: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -0.2 },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    paddingHorizontal: 16,
    marginTop: 16,
    alignItems: 'center',
  },
  quickBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 30, maxWidth: '100%' },
  quickCardsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 14,
  },
  quickCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dlTop: { flexDirection: 'row', alignItems: 'center' },
});

export default memo(HomePage);
