import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StackActions } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import React, { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ToastAndroid, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ComicsListContext,
  EpisodeBaruHomeContext,
  MovieListHomeContext,
} from '../../misc/context';
import { tSync, useLanguage } from '../../misc/LanguageContext';
import { NewAnimeList } from '../../types/anime';
import { RootStackNavigator } from '../../types/navigation';
import AnimeAPI from '../../utils/AnimeAPI';
import {
  getLatestComicsReleases,
  getPopularComicsReleases,
  getManhwaWebtoonReleases,
  getComicsByGenre,
  LatestComicsRelease,
} from '../../utils/scrapers/comicsv2';
import { getLatestNovels, getPopularNovels, LatestNovel } from '../../utils/scrapers/meionovel';
import { FilmAPI } from '../../utils/FilmAPI';
import { FilmSearchItem } from '../../types/film';
import * as anichin from '../../utils/scrapers/anichin';
import { Button, PosterCard, Skeleton, useTheme } from '../../ui';

function mergeUniqueBy<T>(prev: T[], next: T[], getKey: (item: T) => string): T[] {
  if (!next || next.length === 0) return prev;
  const seen = new Set<string>();
  const result: T[] = [];
  for (let i = 0; i < prev.length; i++) {
    const item = prev[i];
    const key = getKey(item);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  for (let i = 0; i < next.length; i++) {
    const item = next[i];
    const key = getKey(item);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

const getTitleKey = (item: { title?: string }) => (item.title || '').trim().toLowerCase();
const getFilmKey = (item: { id?: string; title?: string }) => String(item.id || item.title || '');

type Props = NativeStackScreenProps<RootStackNavigator, 'SeeMore'>;
type ItemType = NewAnimeList | LatestComicsRelease | LatestNovel | FilmSearchItem;

interface SeeMoreUIProps {
  data: ItemType[];
  type:
    | 'AnimeList'
    | 'MovieList'
    | 'ComicsList'
    | 'ComicsPopular'
    | 'ComicsManhwa'
    | 'NovelsList'
    | 'NovelsPopular'
    | 'AnimeGenre'
    | 'ComicsGenre'
    | 'FilmList'
    | 'DonghuaList';
  genreName?: string;
  onLoadMore: () => Promise<void>;
  navigation: Props['navigation'];
}

const SeeMoreUI = memo(
  ({
    data,
    type,
    genreName,
    onLoadMore,
    navigation,
    initialLoading,
  }: SeeMoreUIProps & { initialLoading?: boolean }) => {
    const [isLoading, setIsLoading] = useState(false);
    const loadingRef = useRef(false);
    const { width } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const { t } = useLanguage();

    const numColumns = width >= 900 ? 5 : width >= 600 ? 4 : 3;
    const gap = 12;
    const usable = width - insets.left - insets.right - spacing.lg;
    const itemWidth = Math.max(92, Math.floor((usable - gap * (numColumns - 1)) / numColumns));
    const posterHeight = Math.round(itemWidth * 1.42);

    useEffect(() => {
      let headerTitle = t('lists.headerLatestAnime');
      if (type === 'MovieList') headerTitle = t('lists.headerLatestMovies');
      else if (type === 'ComicsList') headerTitle = t('lists.headerLatestComics');
      else if (type === 'ComicsPopular') headerTitle = t('lists.headerPopularComics');
      else if (type === 'ComicsManhwa') headerTitle = t('lists.headerManhwaWebtoon');
      else if (type === 'NovelsList') headerTitle = t('lists.headerLatestNovels');
      else if (type === 'NovelsPopular') headerTitle = t('lists.headerPopularNovels');
      else if (type === 'AnimeGenre' || type === 'ComicsGenre') {
        headerTitle = t('lists.headerGenrePrefix', { genre: genreName || t('common.all') });
      } else if (type === 'FilmList') headerTitle = t('lists.headerLatestFilms');
      else if (type === 'DonghuaList') headerTitle = t('lists.headerLatestDonghua');

      navigation.setOptions({ headerTitle });
    }, [navigation, type, genreName, t]);

    const handlePressLoadMore = useCallback(async () => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      setIsLoading(true);
      try {
        await onLoadMore();
      } catch {
        ToastAndroid.show(tSync('lists.loadMoreError'), ToastAndroid.SHORT);
      } finally {
        loadingRef.current = false;
        setIsLoading(false);
      }
    }, [onLoadMore]);

    const keyExtractor = useCallback((item: any, index: number) => {
      return item.streamingLink || item.detailUrl || item.id || item.title || String(index);
    }, []);

    const renderItem = useCallback(
      ({ item }: { item: ItemType }) => {
        const anyItem: any = item;
        const title: string = anyItem.title || anyItem.name || '';
        const imageUrl: string = anyItem.thumbnailUrl || anyItem.poster || anyItem.cover || '';
        let badge: string | undefined;
        let meta: string | undefined;
        let onPress: () => void;

        if (type === 'FilmList') {
          const film = item as FilmSearchItem;
          badge =
            film.subjectType === 2 || film.type === 'TV' || film.type === 'Series'
              ? t('player.tvSeriesBadge')
              : t('player.movieBadge');
          meta =
            [film.year, film.rating ? `★ ${film.rating}` : null].filter(Boolean).join(' · ') ||
            undefined;
          onPress = () => navigation.dispatch(StackActions.push('FilmDetail', { data: film }));
        } else if (
          type === 'ComicsList' ||
          type === 'ComicsPopular' ||
          type === 'ComicsManhwa' ||
          type === 'ComicsGenre'
        ) {
          const chapter = anyItem.latestChapter;
          badge =
            chapter && chapter !== '?'
              ? /^ch/i.test(String(chapter).trim())
                ? String(chapter).trim()
                : `Ch. ${chapter}`
              : undefined;
          meta = anyItem.type || undefined;
          onPress = () =>
            navigation.dispatch(
              StackActions.push('FromUrl', {
                title,
                link: anyItem.detailUrl || anyItem.link || '',
                type: 'comics',
                thumbnailUrl: imageUrl,
                synopsis: anyItem.shortDescription || undefined,
              }),
            );
        } else if (type === 'NovelsList' || type === 'NovelsPopular') {
          badge = anyItem.latestChapter || 'Novel';
          onPress = () =>
            navigation.dispatch(
              StackActions.push('FromUrl', {
                title,
                link: anyItem.detailUrl || anyItem.link || '',
                type: 'novel',
                thumbnailUrl: imageUrl,
              }),
            );
        } else {
          badge = anyItem.episode || undefined;
          onPress = () =>
            navigation.dispatch(
              StackActions.push('FromUrl', {
                title,
                link: anyItem.detailUrl || anyItem.streamingLink || anyItem.link || '',
                type: 'anime',
                thumbnailUrl: imageUrl,
                synopsis: anyItem.synopsis || anyItem.shortDescription,
                forceDetail: true,
              }),
            );
        }

        return (
          <View style={{ width: itemWidth + gap, marginBottom: 16 }}>
            <PosterCard
              width={itemWidth}
              title={title}
              imageUrl={imageUrl}
              badge={badge}
              meta={meta}
              onPress={onPress}
            />
          </View>
        );
      },
      [type, navigation, itemWidth, t],
    );

    const footerComponent = useMemo(
      () => (
        <View style={{ paddingVertical: spacing.md }}>
          <Button
            title={t('lists.seeMoreBtn')}
            variant="secondary"
            loading={isLoading}
            disabled={isLoading}
            onPress={handlePressLoadMore}
            fullWidth
            style={{ marginHorizontal: spacing.lg }}
          />
        </View>
      ),
      [isLoading, handlePressLoadMore, t, spacing.lg, spacing.md],
    );

    if (initialLoading && data.length === 0) {
      return (
        <View style={{ flex: 1, paddingTop: spacing.md, paddingLeft: insets.left + 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <View key={i} style={{ width: itemWidth + gap, marginBottom: 16 }}>
                <Skeleton width={itemWidth} height={posterHeight} radius="md" />
                <Skeleton width={itemWidth * 0.8} height={12} style={{ marginTop: 8 }} />
              </View>
            ))}
          </View>
        </View>
      );
    }

    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <FlashList
          key={numColumns}
          contentContainerStyle={{
            paddingLeft: insets.left + 8,
            paddingRight: insets.right + 8,
            paddingBottom: insets.bottom + 16,
            paddingTop: 8,
          }}
          data={data}
          extraData={type}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          numColumns={numColumns}
          drawDistance={350}
          ListFooterComponent={footerComponent}
        />
      </View>
    );
  },
);

const AnimeContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const { paramsState, setParamsState } = useContext(EpisodeBaruHomeContext);
  const data = paramsState?.newAnime || [];
  const pageRef = useRef(1);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await AnimeAPI.newAnime(pageRef.current);

    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllAnime'), ToastAndroid.SHORT);
      return;
    }

    if (setParamsState) {
      setParamsState(prev => ({
        ...prev,
        newAnime: mergeUniqueBy(prev.newAnime, newData, getTitleKey),
      }));
    }
  }, [setParamsState]);

  return (
    <SeeMoreUI data={data} type="AnimeList" onLoadMore={handleLoadMore} navigation={navigation} />
  );
};

const MovieContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const { paramsState, setParamsState } = useContext(MovieListHomeContext);
  const data = (paramsState as unknown as NewAnimeList[]) || [];
  const pageRef = useRef(1);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const res = await AnimeAPI.searchMovies(pageRef.current);
    if (!res.result || res.result.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllMovies'), ToastAndroid.SHORT);
      return;
    }
    const mappedMovies: NewAnimeList[] = res.result.map(item => ({
      title: item.title,
      episode: 'Movie',
      thumbnailUrl: item.thumbnailUrl,
      streamingLink: item.animeUrl,
      releaseDate: '',
      releaseDay: '',
    }));
    if (setParamsState) {
      setParamsState(
        prev =>
          mergeUniqueBy(
            (prev as unknown as NewAnimeList[]) || [],
            mappedMovies,
            getTitleKey,
          ) as any,
      );
    }
  }, [setParamsState]);

  return (
    <SeeMoreUI data={data} type="MovieList" onLoadMore={handleLoadMore} navigation={navigation} />
  );
};

const ComicsContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const { paramsState, setParamsState } = useContext(ComicsListContext);
  const data = paramsState || [];
  const pageRef = useRef(Math.max(1, Math.floor((data.length ?? 0) / 10)));

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await getLatestComicsReleases(pageRef.current);

    if ('isError' in newData) {
      pageRef.current -= 1;
      throw new Error('API Error');
    }

    if (setParamsState) {
      setParamsState(prev =>
        mergeUniqueBy(prev || [], (newData || []) as LatestComicsRelease[], getTitleKey),
      );
    }
  }, [setParamsState]);

  return (
    <SeeMoreUI data={data} type="ComicsList" onLoadMore={handleLoadMore} navigation={navigation} />
  );
};

const ComicsPopularContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const [data, setData] = useState<LatestComicsRelease[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const pageRef = useRef(1);

  useEffect(() => {
    const controller = new AbortController();
    setInitialLoading(true);
    getPopularComicsReleases(1, controller.signal)
      .then(d => setData(d))
      .catch(() => ToastAndroid.show(tSync('lists.loadPopularComicsFailed'), ToastAndroid.SHORT))
      .finally(() => setInitialLoading(false));
    return () => controller.abort();
  }, []);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await getPopularComicsReleases(pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllComics'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getTitleKey));
  }, []);

  return (
    <SeeMoreUI
      data={data}
      type="ComicsPopular"
      onLoadMore={handleLoadMore}
      navigation={navigation}
      initialLoading={initialLoading}
    />
  );
};

const ComicsManhwaContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const [data, setData] = useState<LatestComicsRelease[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const pageRef = useRef(1);

  useEffect(() => {
    const controller = new AbortController();
    setInitialLoading(true);
    getManhwaWebtoonReleases(1, controller.signal)
      .then(d => setData(d))
      .catch(() => ToastAndroid.show(tSync('lists.loadManhwaFailed'), ToastAndroid.SHORT))
      .finally(() => setInitialLoading(false));
    return () => controller.abort();
  }, []);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await getManhwaWebtoonReleases(pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllComics'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getTitleKey));
  }, []);

  return (
    <SeeMoreUI
      data={data}
      type="ComicsManhwa"
      onLoadMore={handleLoadMore}
      navigation={navigation}
      initialLoading={initialLoading}
    />
  );
};

const NovelsContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const [data, setData] = useState<LatestNovel[]>([]);
  const pageRef = useRef(1);

  useEffect(() => {
    getLatestNovels(1)
      .then(d => setData(d))
      .catch(() => {});
  }, []);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await getLatestNovels(pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllNovels'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getTitleKey));
  }, []);

  return (
    <SeeMoreUI data={data} type="NovelsList" onLoadMore={handleLoadMore} navigation={navigation} />
  );
};

const NovelsPopularContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const [data, setData] = useState<LatestNovel[]>([]);
  const pageRef = useRef(1);

  useEffect(() => {
    getPopularNovels(1)
      .then(d => setData(d))
      .catch(() => {});
  }, []);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await getPopularNovels(pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllNovels'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getTitleKey));
  }, []);

  return (
    <SeeMoreUI
      data={data}
      type="NovelsPopular"
      onLoadMore={handleLoadMore}
      navigation={navigation}
    />
  );
};

const AnimeGenreContainer = ({
  navigation,
  genre,
  genreName: routeGenreName,
}: {
  navigation: Props['navigation'];
  genre: string;
  genreName?: string;
}) => {
  const [data, setData] = useState<NewAnimeList[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const pageRef = useRef(1);

  const genreName =
    routeGenreName || genre.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

  useEffect(() => {
    pageRef.current = 1;
    setInitialLoading(true);
    AnimeAPI.getAnimeByGenre(genre, 1)
      .then(d => setData(d))
      .catch(() => ToastAndroid.show(tSync('lists.loadAnimeGenreFailed'), ToastAndroid.SHORT))
      .finally(() => setInitialLoading(false));
  }, [genre]);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await AnimeAPI.getAnimeByGenre(genre, pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllAnime'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getTitleKey));
  }, [genre]);

  return (
    <SeeMoreUI
      data={data}
      type="AnimeGenre"
      genreName={genreName}
      onLoadMore={handleLoadMore}
      navigation={navigation}
      initialLoading={initialLoading}
    />
  );
};

const ComicsGenreContainer = ({
  navigation,
  genre,
  genreName: routeGenreName,
}: {
  navigation: Props['navigation'];
  genre: string;
  genreName?: string;
}) => {
  const [data, setData] = useState<LatestComicsRelease[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const pageRef = useRef(1);

  const genreName =
    routeGenreName || genre.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

  useEffect(() => {
    pageRef.current = 1;
    setInitialLoading(true);
    getComicsByGenre(genre, 1)
      .then(d => setData(d))
      .catch(() => ToastAndroid.show(tSync('lists.loadComicsGenreFailed'), ToastAndroid.SHORT))
      .finally(() => setInitialLoading(false));
  }, [genre]);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await getComicsByGenre(genre, pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllComics'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getTitleKey));
  }, [genre]);

  return (
    <SeeMoreUI
      data={data}
      type="ComicsGenre"
      genreName={genreName}
      onLoadMore={handleLoadMore}
      navigation={navigation}
      initialLoading={initialLoading}
    />
  );
};

const FilmContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const [data, setData] = useState<FilmSearchItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const pageRef = useRef(1);

  useEffect(() => {
    setInitialLoading(true);
    FilmAPI.getTrending(1)
      .then(d => setData(d))
      .catch(() => ToastAndroid.show(tSync('lists.loadFilmFailed'), ToastAndroid.SHORT))
      .finally(() => setInitialLoading(false));
  }, []);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await FilmAPI.getTrending(pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllMovies'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getFilmKey));
  }, []);

  return (
    <SeeMoreUI
      data={data}
      type="FilmList"
      onLoadMore={handleLoadMore}
      navigation={navigation}
      initialLoading={initialLoading}
    />
  );
};

const DonghuaContainer = ({ navigation }: { navigation: Props['navigation'] }) => {
  const [data, setData] = useState<NewAnimeList[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const pageRef = useRef(1);

  useEffect(() => {
    setInitialLoading(true);
    anichin
      .latestAnime(1)
      .then(d => setData(d))
      .catch(() => ToastAndroid.show(tSync('lists.loadDonghuaFailed'), ToastAndroid.SHORT))
      .finally(() => setInitialLoading(false));
  }, []);

  const handleLoadMore = useCallback(async () => {
    pageRef.current += 1;
    const newData = await anichin.latestAnime(pageRef.current);
    if (newData.length === 0) {
      pageRef.current -= 1;
      ToastAndroid.show(tSync('lists.noMoreAllDonghua'), ToastAndroid.SHORT);
      return;
    }
    setData(prev => mergeUniqueBy(prev, newData, getTitleKey));
  }, []);

  return (
    <SeeMoreUI
      data={data}
      type="DonghuaList"
      onLoadMore={handleLoadMore}
      navigation={navigation}
      initialLoading={initialLoading}
    />
  );
};

function SeeMore(props: Props) {
  const { type, genre, genreName } = props.route.params;
  switch (type) {
    case 'AnimeGenre':
      return (
        <AnimeGenreContainer
          navigation={props.navigation}
          genre={genre || ''}
          genreName={genreName}
        />
      );
    case 'ComicsGenre':
      return (
        <ComicsGenreContainer
          navigation={props.navigation}
          genre={genre || ''}
          genreName={genreName}
        />
      );
    case 'MovieList':
      return <MovieContainer navigation={props.navigation} />;
    case 'ComicsList':
      return <ComicsContainer navigation={props.navigation} />;
    case 'ComicsPopular':
      return <ComicsPopularContainer navigation={props.navigation} />;
    case 'ComicsManhwa':
      return <ComicsManhwaContainer navigation={props.navigation} />;
    case 'NovelsList':
      return <NovelsContainer navigation={props.navigation} />;
    case 'NovelsPopular':
      return <NovelsPopularContainer navigation={props.navigation} />;
    case 'FilmList':
      return <FilmContainer navigation={props.navigation} />;
    case 'DonghuaList':
      return <DonghuaContainer navigation={props.navigation} />;
    case 'AnimeList':
    default:
      return <AnimeContainer navigation={props.navigation} />;
  }
}

export default memo(SeeMore);
