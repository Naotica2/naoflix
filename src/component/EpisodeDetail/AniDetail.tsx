import Icon from '@react-native-vector-icons/fontawesome';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Reanimated, { useAnimatedRef } from 'react-native-reanimated';
import useGlobalStyles from '../../assets/style';
import { RootStackNavigator } from '../../types/navigation';
import watchLaterJSON from '../../types/watchLaterJSON';
import controlWatchLater from '../../utils/watchLaterControl';

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ActionRow, EmptyState, EpisodeRow, SearchField } from '../../ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../../misc/LanguageContext';
import { AniDetailEpsList } from '../../types/anime';
import { HistoryItemKey } from '../../types/databaseTarget';
import { HistoryJSON } from '../../types/historyJSON';
import { DatabaseManager, useModifiedKeyValueIfFocused } from '../../utils/DatabaseManager';
import { replaceLast } from '../../utils/replaceLast';
import cleanSynopsis from '../../utils/cleanSynopsis';
import { loadAnimeStills } from '../../utils/animeEpisodeStills';
import offlineDownloadManager from '../../utils/offlineDownloadManager';
import { ActiveDownloadItem } from '../../types/offlineAnime';
import { normalizeMediaKey } from '../../types/forum';
import MediaForumSection from '../Forum/MediaForumSection';
import { useAppColorScheme } from '../../misc/themeStore';

const AnimatedFlatList = Reanimated.createAnimatedComponent(
  FlatList as typeof FlatList<AniDetailEpsList>,
);

type Props = NativeStackScreenProps<RootStackNavigator, 'AnimeDetail'>;

function AniDetail(props: Props) {
  const styles = useStyles();
  const globalStyles = useGlobalStyles();
  const insets = useSafeAreaInsets();
  const colorScheme = useAppColorScheme();
  const isDark = colorScheme === 'dark';
  const { t } = useLanguage();

  const data = props.route.params.data;

  const watchLaterListsJson = useModifiedKeyValueIfFocused(
    'watchLater',
    state => {
      try {
        const parsed = JSON.parse(state);
        return Array.isArray(parsed) ? (parsed as watchLaterJSON[]) : [];
      } catch {
        return [];
      }
    },
    [],
  );
  const isInList = useMemo(
    () =>
      (watchLaterListsJson || []).some(
        item =>
          item.title === data.title.replace(/Subtitle Indonesia|Sub Indo/, '') &&
          !item.isComics &&
          !item.isMovie,
      ),
    [data.title, watchLaterListsJson],
  );

  const historyListsJson = useModifiedKeyValueIfFocused(
    'historyKeyCollectionsOrder',
    state => {
      try {
        const parsed = JSON.parse(state);
        return Array.isArray(parsed) ? (parsed as HistoryItemKey[]) : [];
      } catch {
        return [];
      }
    },
    [],
  );
  let historyTitle = data.title
    .replace(/Subtitle Indonesia|Sub Indo/, '')
    .split('(Episode')[0]
    .trim();
  if (historyTitle.endsWith('BD') && !data.episodeList.at(-1)?.title.endsWith('BD')) {
    historyTitle = replaceLast(historyTitle, 'BD', '').trim();
  }
  const lastWatched = useMemo(() => {
    const list = historyListsJson || [];
    const exactKey = list.find(z => z === `historyItem:${historyTitle}:false:false`);
    if (exactKey) {
      try {
        const parsed = JSON.parse(
          DatabaseManager.getSync(exactKey) || 'null',
        ) as HistoryJSON | null;
        if (parsed) return parsed;
      } catch {}
    }
    const targetLink = (props.route.params.link || '').replace(/\/$/, '').toLowerCase();
    if (targetLink) {
      for (const k of list) {
        if (!k.endsWith(':false:false')) continue;
        try {
          const parsed = JSON.parse(DatabaseManager.getSync(k) || 'null') as HistoryJSON | null;
          const savedSeriesLink = ((parsed as any)?.seriesLink || '')
            .replace(/\/$/, '')
            .toLowerCase();
          if (parsed && savedSeriesLink && savedSeriesLink === targetLink) {
            return parsed;
          }
        } catch {}
      }
    }
    return undefined;
  }, [historyListsJson, historyTitle, props.route.params.link]);

  const scrollRef = useAnimatedRef<FlatList<AniDetailEpsList>>();

  const [searchQuery, setSearchQuery] = useState('');
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [episodeStills, setEpisodeStills] = useState<Record<number, string>>({});
  const [activeDownloads, setActiveDownloads] = useState<ActiveDownloadItem[]>([]);
  const { width: screenWidth } = useWindowDimensions();

  useEffect(() => {
    return offlineDownloadManager.subscribeProgress(activeMap => {
      setActiveDownloads(Array.from(activeMap.values()));
    });
  }, []);

  const episodeNumbers = useMemo(() => {
    return data.episodeList.map((eps, idx) => {
      const epMatch = eps.title.match(/[Ee]pisode\s*(\d+)/);
      if (epMatch) return parseInt(epMatch[1], 10);
      const epShort = eps.title.match(/[Ee][Pp]\s*(\d+)/);
      if (epShort) return parseInt(epShort[1], 10);
      const allNums = eps.title.match(/\d+/g);
      if (allNums && allNums.length > 0) return parseInt(allNums[allNums.length - 1], 10);
      return idx + 1;
    });
  }, [data.episodeList]);

  const isDescending = useMemo(() => {
    if (episodeNumbers.length < 2) return false;
    return episodeNumbers[0] > episodeNumbers[episodeNumbers.length - 1];
  }, [episodeNumbers]);

  const lastWatchedEpNum = useMemo(() => {
    if (!lastWatched?.episode) return -1;
    const match = lastWatched.episode.match(/(\d+)/);
    return match ? parseInt(match[1], 10) : -1;
  }, [lastWatched]);

  const filteredEpisodes = useMemo(() => {
    if (!searchQuery) return data.episodeList;
    const q = searchQuery.toLowerCase().trim();
    return data.episodeList.filter((eps, idx) => {
      const num = episodeNumbers[idx];
      return String(num).includes(q) || eps.title.toLowerCase().includes(q);
    });
  }, [data.episodeList, searchQuery, episodeNumbers]);

  const cleanedSynopsisText = useMemo(() => {
    return cleanSynopsis(data.synopsis);
  }, [data.synopsis]);

  const handleToggleWatchLater = useCallback(() => {
    if (isInList) {
      const wlStr = DatabaseManager.getSync('watchLater');
      if (wlStr) {
        try {
          const wl: any[] = JSON.parse(wlStr);
          if (Array.isArray(wl)) {
            const idx = wl.findIndex(
              item => item.title === data.title.replace(/Subtitle Indonesia|Sub Indo/, ''),
            );
            if (idx >= 0) {
              controlWatchLater('delete', idx);
              ToastAndroid.show(t('detail.removedWatchLater'), ToastAndroid.SHORT);
            }
          }
        } catch {}
      }
    } else {
      const watchLaterJson: watchLaterJSON = {
        title: data.title.replace(/Subtitle Indonesia|Sub Indo/, ''),
        link: props.route.params.link,
        rating: data.rating,
        releaseYear: data.releaseYear,
        thumbnailUrl: data.thumbnailUrl,
        genre: data.genres,
        date: Date.now(),
      };
      controlWatchLater('add', watchLaterJson);
      ToastAndroid.show(t('detail.addedWatchLater'), ToastAndroid.SHORT);
    }
  }, [data, isInList, props.route.params.link, t]);

  const handleStartWatch = useCallback(() => {
    if (data.episodeList.length === 0) {
      ToastAndroid.show(t('detail.noEpisodeToWatch'), ToastAndroid.SHORT);
      return;
    }
    if (lastWatched && lastWatched.episode) {
      props.navigation.navigate('FromUrl', {
        title: props.route.params.data.title,
        link: lastWatched.link,
        historyData: {
          lastDuration: lastWatched.lastDuration ?? 0,
          resolution: lastWatched.resolution ?? '',
        },
      });
    } else {
      const firstEpLink = isDescending
        ? data.episodeList[data.episodeList.length - 1].link
        : data.episodeList[0].link;
      props.navigation.navigate('FromUrl', {
        title: props.route.params.data.title,
        link: firstEpLink,
      });
    }
  }, [
    data.episodeList,
    isDescending,
    lastWatched,
    props.navigation,
    props.route.params.data.title,
    t,
  ]);

  const headerContent = useMemo(() => {
    return (
      <View style={{ paddingBottom: 4 }}>
        {/* Anime detail: backdrop + poster 2:3 overlap */}
        <View style={{ height: 200 }}>
          <Image
            source={{ uri: data.thumbnailUrl }}
            style={{ width: screenWidth, height: 200 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
          />
          <LinearGradient
            colors={['rgba(5,6,8,0.25)', 'rgba(5,6,8,0.72)', isDark ? '#050608' : '#F7F8FA']}
            locations={[0, 0.6, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => props.navigation.goBack()}
            style={{
              position: 'absolute',
              top: insets.top + 6,
              left: 8,
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: 'rgba(0,0,0,0.58)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon name="arrow-left" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View
          style={{
            flexDirection: 'row',
            paddingHorizontal: 16,
            marginTop: -64,
            gap: 12,
            alignItems: 'flex-end',
          }}>
          <Image
            source={{ uri: data.thumbnailUrl }}
            style={{
              width: 94,
              height: 136,
              borderRadius: 8,
              borderWidth: 2,
              borderColor: isDark ? '#050608' : '#F7F8FA',
              backgroundColor: isDark ? '#16181F' : '#DEE2E8',
            }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={120}
          />
          <View style={{ flex: 1, paddingBottom: 2 }}>
            <Text style={[globalStyles.text, styles.heroTitle]} numberOfLines={3}>
              {historyTitle}
            </Text>
            {data.alternativeTitle && data.alternativeTitle !== historyTitle ? (
              <Text style={styles.altTitle} numberOfLines={1}>
                {data.alternativeTitle}
              </Text>
            ) : null}

            <View style={styles.metaLine}>
              {data.animeType ? <Text style={styles.metaLineText}>{data.animeType}</Text> : null}
              {data.releaseYear ? (
                <>
                  <Text style={styles.metaDot}>·</Text>
                  <Text style={styles.metaLineText}>{data.releaseYear}</Text>
                </>
              ) : null}
              {data.status ? (
                <>
                  <Text style={styles.metaDot}>·</Text>
                  <View style={styles.statusDotInline} />
                  <Text style={styles.metaLineText}>{data.status}</Text>
                </>
              ) : null}
              {data.rating ? (
                <>
                  <Text style={styles.metaDot}>·</Text>
                  <Text style={styles.metaLineText}>
                    <Icon name="star" size={11} color="#EAB308" /> {data.rating}
                  </Text>
                </>
              ) : null}
            </View>
            <Text style={[styles.metaLineText, { marginTop: 3 }]}>
              {t('detail.epProgressTotal', {
                current: data.episodeList.length,
                total: data.epsTotal || data.episodeList.length,
              })}
            </Text>
          </View>
        </View>

        <ActionRow
          actions={[
            {
              key: 'watch',
              primary: true,
              icon: 'play',
              label: lastWatched?.episode
                ? t('detail.continueWatchBtn', {
                    ep: lastWatchedEpNum > 0 ? lastWatchedEpNum : '',
                  }).trim()
                : t('detail.startWatchEp1'),
              active: true,
              onPress: handleStartWatch,
            },
            {
              key: 'save',
              icon: isInList ? 'bookmark' : 'bookmark-outline',
              label: isInList ? t('detail.savedBtn') : t('detail.laterBtn'),
              active: isInList,
              onPress: handleToggleWatchLater,
            },
          ]}
        />

        {activeDownloads.length > 0 &&
          (() => {
            const downloadingItem = activeDownloads.find(d => d.status === 'downloading');
            const networkPausedCount = activeDownloads.filter(
              d => d.status === 'paused' && d.pauseReason === 'network',
            ).length;
            const isAllPaused = !downloadingItem;
            const primaryDl = downloadingItem || activeDownloads[0];
            const pillColor = isAllPaused ? '#2F6BFF' : '#2F6BFF';
            const pillLabel = !isAllPaused
              ? t('home.bannerDownloading', {
                  count: activeDownloads.length,
                  percent: primaryDl.progressPercent,
                })
              : networkPausedCount > 0
                ? t('home.bannerNetworkPaused', { count: networkPausedCount })
                : t('home.bannerPaused', { count: activeDownloads.length });

            return (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() =>
                  (props.navigation as any).navigate('Home', {
                    screen: 'MyListsPage',
                    params: { initialTab: 'downloads' },
                  })
                }
                style={[
                  styles.activeDlPill,
                  isAllPaused && {
                    backgroundColor: isDark ? 'rgba(47, 107, 255, 0.14)' : '#E7EDFF',
                    borderColor: isDark ? '#22252E' : '#C7D7FF',
                  },
                ]}>
                <View style={styles.activeDlPillRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                    <Icon name={isAllPaused ? 'pause' : 'download'} size={13} color={pillColor} />
                    <Text
                      style={[
                        styles.activeDlPillText,
                        isAllPaused && { color: isDark ? '#7FB0FF' : '#1D4ED8' },
                      ]}
                      numberOfLines={1}>
                      {pillLabel}
                    </Text>
                  </View>
                  <Icon name="chevron-right" size={11} color={pillColor} />
                </View>
                <View
                  style={[
                    styles.activeDlPillTrack,
                    isAllPaused && {
                      backgroundColor: isDark ? 'rgba(47, 107, 255, 0.25)' : '#dbeafe',
                    },
                  ]}>
                  <View
                    style={[
                      styles.activeDlPillFill,
                      {
                        width: `${Math.max(4, primaryDl.progressPercent)}%`,
                        backgroundColor: pillColor,
                      },
                    ]}
                  />
                </View>
              </TouchableOpacity>
            );
          })()}

        {data.genres && data.genres.length > 0 && (
          <View style={styles.genreRow}>
            {data.genres.map(genre => (
              <View key={genre} style={styles.genrePill}>
                <Text style={styles.genrePillText}>{genre}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.synopsisCard}>
          <Text style={[globalStyles.text, styles.sectionTitle]}>{t('detail.synopsis')}</Text>
          <Text style={styles.synopsisParagraph} numberOfLines={showFullSynopsis ? undefined : 3}>
            {cleanedSynopsisText}
          </Text>
          {cleanedSynopsisText.length > 130 && (
            <TouchableOpacity
              onPress={() => setShowFullSynopsis(!showFullSynopsis)}
              style={styles.expandSynopsisBtn}
              activeOpacity={0.7}>
              <Text style={styles.expandSynopsisText}>
                {showFullSynopsis ? t('detail.showLess') : t('detail.showMore')}
              </Text>
              <Icon
                name={showFullSynopsis ? 'angle-up' : 'angle-down'}
                size={14}
                color={isDark ? '#60A5FA' : '#1D4ED8'}
                style={{ marginLeft: 4 }}
              />
            </TouchableOpacity>
          )}
        </View>

        <MediaForumSection
          navigation={props.navigation}
          defaultCategory="anime"
          linkedMedia={{
            media_key: normalizeMediaKey('anime', props.route.params.link || data.title),
            type: 'anime',
            title: historyTitle,
            poster_url: data.thumbnailUrl,
            link: props.route.params.link,
          }}
        />

        <View style={styles.episodeHeaderRow}>
          <View style={styles.sectionHeaderLine}>
            <Text style={[globalStyles.text, styles.sectionTitle]}>{t('detail.episodes')}</Text>
            <View style={styles.epCountBadge}>
              <Text style={styles.epCountBadgeText}>
                {t('detail.epCountShort', { count: data.episodeList.length })}
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  }, [
    styles,
    data.thumbnailUrl,
    data.title,
    data.animeType,
    data.status,
    data.rating,
    data.alternativeTitle,
    data.releaseYear,
    data.episodeList.length,
    data.epsTotal,
    data.genres,
    globalStyles.text,
    historyTitle,
    handleStartWatch,
    lastWatched?.episode,
    lastWatchedEpNum,
    isInList,
    handleToggleWatchLater,
    isDark,
    cleanedSynopsisText,
    showFullSynopsis,
    activeDownloads,
    props.navigation,
    props.route.params.link,
    t,
    insets.top,
    screenWidth,
  ]);

  const ListHeaderComponent = (
    <View>
      {headerContent}
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <SearchField
          placeholder={t('detail.searchEpisodePlaceholder')}
          value={searchQuery}
          onChangeText={setSearchQuery}
          onClear={() => setSearchQuery('')}
        />
      </View>
    </View>
  );

  const handleEpisodePress = useCallback(
    (eps: { link: string; title: string }, epNum: number) => {
      const isLastEp = epNum === lastWatchedEpNum;
      props.navigation.navigate('FromUrl', {
        title: props.route.params.data.title,
        link: eps.link,
        historyData: isLastEp
          ? {
              lastDuration: lastWatched?.lastDuration ?? 0,
              resolution: lastWatched?.resolution ?? '',
            }
          : undefined,
      });
    },
    [lastWatchedEpNum, lastWatched, props.navigation, props.route.params.data.title],
  );

  useEffect(() => {
    let alive = true;
    loadAnimeStills(data.title)
      .then(res => {
        if (alive && res?.episodes && Object.keys(res.episodes).length > 0) {
          setEpisodeStills(res.episodes);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data.title]);

  const renderItem = useCallback(
    ({ item }: { item: AniDetailEpsList }) => {
      const originalIdx = data.episodeList.indexOf(item);
      const epNum = episodeNumbers[originalIdx];
      const isLastEp = epNum === lastWatchedEpNum && lastWatchedEpNum >= 0;
      const stillUrl = item.thumbnail || (epNum ? episodeStills[epNum] : undefined);
      return (
        <EpisodeRow
          title={item.title || `Episode ${epNum}`}
          numberLabel={String(epNum ?? '')}
          thumbnailUrl={stillUrl}
          artworkUrl={data.thumbnailUrl}
          seed={`${data.title}-${item.title || epNum}`}
          placeholderLabel={String(epNum ?? '')}
          meta={isLastEp ? t('detail.lastRead') : undefined}
          trailingIcon={isLastEp ? 'check-circle' : 'play-circle-outline'}
          trailingColor={isLastEp ? '#2F6BFF' : undefined}
          watched={Boolean(isLastEp)}
          onPress={() => handleEpisodePress(item, epNum)}
        />
      );
    },
    [
      data.episodeList,
      data.thumbnailUrl,
      data.title,
      episodeNumbers,
      episodeStills,
      lastWatchedEpNum,
      handleEpisodePress,
      t,
    ],
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: isDark ? '#050608' : '#F7F8FA' }}
      behavior="height">
      <AnimatedFlatList
        extraData={showFullSynopsis}
        ref={scrollRef as any}
        data={filteredEpisodes}
        contentContainerStyle={{
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: insets.bottom + 24,
        }}
        renderItem={renderItem}
        keyExtractor={(item, idx) => item.title + idx}
        ListHeaderComponent={ListHeaderComponent}
        ListEmptyComponent={
          <EmptyState
            icon="account-search-outline"
            title={searchQuery ? t('detail.episodeNotFound') : t('detail.noEpisodesAvailable')}
          />
        }
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={true}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        updateCellsBatchingPeriod={50}
      />
    </KeyboardAvoidingView>
  );
}

function useStyles() {
  const colorScheme = useAppColorScheme();
  const isDark = colorScheme === 'dark';
  return useMemo(
    () =>
      StyleSheet.create({
        mainContainer: {
          flex: 1,
          backgroundColor: isDark ? '#050608' : '#F7F8FA',
        },
        heroRow: {
          flexDirection: 'row',
          paddingHorizontal: 16,
          gap: 14,
        },
        posterWrapper: {
          borderRadius: 12,
          overflow: 'hidden',
          backgroundColor: isDark ? '#0E1014' : '#DEE2E8',
          borderWidth: 1.5,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.08)',
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.35,
          shadowRadius: 8,
        },
        heroDetails: {
          flex: 1,
          justifyContent: 'flex-end',
          paddingBottom: 4,
          gap: 4,
        },
        metaLine: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          marginTop: 4,
        },
        metaLineText: {
          fontSize: 12,
          color: isDark ? '#A7AEBB' : '#4F5663',
        },
        metaDot: {
          fontSize: 12,
          color: isDark ? '#475569' : '#DEE2E8',
        },
        statusDotInline: {
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: '#22c55e',
        },
        badgeRow: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 6,
          alignItems: 'center',
          marginBottom: 4,
        },
        typeBadge: {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: 6,
        },
        typeBadgeText: {
          color: isDark ? '#F5F7FA' : '#08090C',
          fontSize: 11,
          fontWeight: '600',
          letterSpacing: 0.2,
        },
        statusBadge: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)',
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: 6,
        },
        statusDot: {
          width: 6,
          height: 6,
          borderRadius: 3,
        },
        statusBadgeText: {
          color: isDark ? '#A7AEBB' : '#4F5663',
          fontSize: 11,
          fontWeight: '500',
        },
        ratingBadge: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)',
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: 6,
        },
        ratingBadgeText: {
          color: isDark ? '#F5F7FA' : '#08090C',
          fontSize: 11,
          fontWeight: '600',
        },
        heroTitle: {
          fontSize: 21,
          fontWeight: '800',
          lineHeight: 25,
          color: isDark ? '#F5F7FA' : '#08090C',
          letterSpacing: -0.3,
        },
        altTitle: {
          fontSize: 12,
          color: isDark ? '#A7AEBB' : '#4F5663',
          fontWeight: '500',
        },
        studioText: {
          fontSize: 11.5,
          color: isDark ? '#A7AEBB' : '#4F5663',
          fontWeight: '500',
          marginTop: 1,
        },
        infoCapsuleRow: {
          flexDirection: 'row',
          paddingHorizontal: 16,
          gap: 8,
          marginTop: 14,
        },
        infoCapsule: {
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(0, 0, 0, 0.03)',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.06)',
          borderRadius: 8,
          paddingVertical: 8,
        },
        infoCapsuleText: {
          fontSize: 11.5,
          fontWeight: '600',
          color: isDark ? '#A7AEBB' : '#4F5663',
        },
        actionRow: {
          flexDirection: 'row',
          paddingHorizontal: 16,
          gap: 10,
          marginTop: 14,
        },
        primaryPlayButton: {
          flex: 2,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#1D4ED8',
          borderRadius: 10,
          paddingVertical: 12,
          elevation: 2,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.25,
          shadowRadius: 4,
        },
        primaryPlayButtonText: {
          color: '#FFFFFF',
          fontSize: 14,
          fontWeight: '600',
        },
        secondaryActionButton: {
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
          borderRadius: 10,
          paddingVertical: 12,
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
        },
        secondaryActionButtonActive: {
          backgroundColor: isDark ? 'rgba(37, 99, 235, 0.18)' : 'rgba(37, 99, 235, 0.1)',
          borderColor: 'rgba(37, 99, 235, 0.4)',
        },
        secondaryActionText: {
          fontSize: 13,
          fontWeight: '600',
          color: isDark ? '#F5F7FA' : '#08090C',
        },
        genreRow: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 6,
          paddingHorizontal: 16,
          marginTop: 14,
        },
        genrePill: {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.035)',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
          borderRadius: 14,
          paddingHorizontal: 10,
          paddingVertical: 4,
        },
        genrePillText: {
          fontSize: 11,
          fontWeight: '600',
          color: isDark ? '#A7AEBB' : '#4F5663',
        },
        synopsisCard: {
          marginHorizontal: 16,
          marginTop: 14,
          padding: 14,
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.025)' : '#FFFFFF',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)',
          borderRadius: 10,
        },
        sectionHeaderLine: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          marginBottom: 8,
        },
        sectionTitle: {
          fontSize: 15,
          fontWeight: '600',
          color: isDark ? '#F5F7FA' : '#08090C',
          marginBottom: 8,
        },
        synopsisParagraph: {
          fontSize: 13,
          lineHeight: 20,
          color: isDark ? '#A7AEBB' : '#4F5663',
        },
        expandSynopsisBtn: {
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 6,
        },
        expandSynopsisText: {
          color: isDark ? '#60A5FA' : '#1D4ED8',
          fontSize: 12.5,
          fontWeight: '600',
        },
        episodeHeaderRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: 16,
          marginTop: 18,
          marginBottom: 8,
        },
        epCountBadge: {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.06)',
          paddingHorizontal: 8,
          paddingVertical: 2,
          borderRadius: 10,
        },
        epCountBadgeText: {
          fontSize: 11,
          fontWeight: '600',
          color: isDark ? '#A7AEBB' : '#4F5663',
        },
        searchbar: {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#FFFFFF',
          borderRadius: 8,
          height: 42,
          elevation: 0,
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : '#E2E8F0',
        },
        searchbarInput: {
          minHeight: 0,
          color: isDark ? '#F5F7FA' : '#08090C',
          fontSize: 13,
        },
        activeDlPill: {
          marginHorizontal: 16,
          marginTop: 10,
          paddingHorizontal: 12,
          paddingVertical: 9,
          borderRadius: 10,
          backgroundColor: isDark ? '#0E1014' : '#EEF0F4',
          borderWidth: 1,
          borderColor: isDark ? '#22252E' : '#C7D7FF',
        },
        activeDlPillRow: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        },
        activeDlPillText: {
          fontSize: 12,
          fontWeight: '600',
          color: isDark ? '#7FB0FF' : '#1D4ED8',
          flex: 1,
        },
        activeDlPillTrack: {
          height: 3,
          borderRadius: 2,
          backgroundColor: isDark ? 'rgba(47, 107, 255, 0.25)' : '#E7EDFF',
          marginTop: 6,
          overflow: 'hidden',
        },
        activeDlPillFill: {
          height: '100%',
          backgroundColor: '#2F6BFF',
          borderRadius: 2,
        },
      }),
    [isDark],
  );
}

export default memo(AniDetail);
