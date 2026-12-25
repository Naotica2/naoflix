import Icon from '@react-native-vector-icons/fontawesome';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, ToastAndroid, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HistoryItemKey } from '../../types/databaseTarget';
import { HistoryJSON } from '../../types/historyJSON';
import { RootStackNavigator } from '../../types/navigation';
import watchLaterJSON from '../../types/watchLaterJSON';
import { DatabaseManager, useModifiedKeyValueIfFocused } from '../../utils/DatabaseManager';
import { ComicsDetail as ComicsDetailTypeData } from '../../utils/scrapers/comicsv2';
import { __ALIAS as KomikuAlias, KomikuDetail } from '../../utils/scrapers/komiku';
import { __ALIAS as MynimekuAlias } from '../../utils/scrapers/mynimeku';
import { __ALIAS as ShinigamiAlias } from '../../utils/scrapers/shinigami';
import controlWatchLater from '../../utils/watchLaterControl';
import cleanSynopsis from '../../utils/cleanSynopsis';
import { tSync, useLanguage } from '../../misc/LanguageContext';
import { normalizeMediaKey } from '../../types/forum';
import MediaForumSection from '../Forum/MediaForumSection';
import {
  ActionRow,
  AppBar,
  Chip,
  EmptyState,
  SearchField,
  SectionHeader,
  useTheme,
} from '../../ui';

type Props = NativeStackScreenProps<RootStackNavigator, 'ComicsDetail'>;

type ChapterLike = KomikuDetail['chapters'][0] | ComicsDetailTypeData['chapters'][0];

export default function ComicsDetail(props: Props) {
  const { t } = useLanguage();
  const { colors, spacing, radius, type, weight } = useTheme();
  const insets = useSafeAreaInsets();
  const { data } = props.route.params;

  const [searchQuery, setSearchQuery] = useState('');
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [isTemporarilyUnlocked, setIsTemporarilyUnlocked] = useState(false);

  const isLuvyaaHideAdult = useModifiedKeyValueIfFocused(
    'luvyaa_hide_adult' as any,
    val => val === 'true',
    false,
  );

  const isAdultComic = useMemo(() => {
    const isLuvyaa =
      props.route.params.link?.startsWith('luvyaa://') ||
      props.route.params.link?.includes('luvyaa.co');
    if (!isLuvyaa) return false;

    if (data.minAge === '18+' || (data as any).isAdult) return true;

    if (Array.isArray(data.genres)) {
      const adultGenreWords = [
        'adult',
        'mature',
        'smut',
        'ecchi',
        'hentai',
        '18+',
        'bdsm',
        'lolicon',
      ];
      return data.genres.some(g => adultGenreWords.includes(g.toLowerCase().trim()));
    }
    return false;
  }, [data, props.route.params.link]);

  const shouldBlockAdult = isAdultComic && isLuvyaaHideAdult && !isTemporarilyUnlocked;

  const filteredChapters = useMemo(() => {
    if (!searchQuery) return data.chapters;
    return data.chapters.toReversed().filter(chapter => {
      return chapter.chapter.toLowerCase().includes(searchQuery.toLowerCase());
    });
  }, [data.chapters, searchQuery]);

  const watchLaterListsJson = useModifiedKeyValueIfFocused(
    'watchLater',
    state => {
      try {
        return JSON.parse(state) as watchLaterJSON[];
      } catch {
        return [] as watchLaterJSON[];
      }
    },
    [] as watchLaterJSON[],
  );
  const isInList = useMemo(
    () => watchLaterListsJson.some(item => item.title === data.title && item.isComics),
    [data.title, watchLaterListsJson],
  );

  const historyListsJson = useModifiedKeyValueIfFocused(
    'historyKeyCollectionsOrder',
    state => {
      try {
        return JSON.parse(state) as HistoryItemKey[];
      } catch {
        return [] as HistoryItemKey[];
      }
    },
    [] as HistoryItemKey[],
  );
  const lastReaded = useMemo(() => {
    let historyKey = historyListsJson.find(
      z => z === `historyItem:${data.title.trim()}:true:false`,
    );
    if (!historyKey) {
      const titlePrefix = `historyItem:${data.title.trim().slice(0, 20)}`;
      historyKey = historyListsJson.find(
        z => z.startsWith(titlePrefix) && z.endsWith(':true:false'),
      );
    }
    if (historyKey) {
      try {
        const raw = DatabaseManager.getSync(historyKey);
        return raw ? (JSON.parse(raw) as HistoryJSON) : undefined;
      } catch {
        return undefined;
      }
    } else return undefined;
  }, [historyListsJson, data.title]);

  const lastReadChapterNum = useMemo(() => {
    if (!lastReaded?.episode) return -1;
    const match = lastReaded.episode.match(/(\d+\.?\d*)/);
    return match ? parseFloat(match[1]) : -1;
  }, [lastReaded]);

  const getChapterNum = useCallback((chapterStr: string): number => {
    const match = chapterStr.match(/(\d+\.?\d*)/);
    return match ? parseFloat(match[1]) : -1;
  }, []);

  const readComic = useCallback(
    (url: string, fromHistory?: HistoryJSON) => {
      let link = url;
      const currentScraper = [
        KomikuAlias,
        MynimekuAlias,
        ShinigamiAlias,
        'komikcast',
        'komikindo',
        'bacakomik',
        'luvyaa',
      ].find(alias => link.includes(alias));
      const isSameScraper = currentScraper && props.route.params.link.includes(currentScraper);
      if (!isSameScraper && lastReaded?.episode) {
        const lastReadNum = getChapterNum(lastReaded.episode);
        const matchedChapter =
          lastReadNum >= 0
            ? data.chapters.find(item => getChapterNum(item.chapter) === lastReadNum)
            : data.chapters.find(
                item =>
                  item.chapter.toLowerCase().replace('chapter ', '').trim() ===
                  lastReaded?.episode?.toLowerCase().replace('chapter ', '').trim(),
              );
        if (matchedChapter?.chapterUrl) {
          link = matchedChapter.chapterUrl;
        }
      }
      props.navigation.navigate('FromUrl', {
        title: props.route.params.data.title,
        link,
        type: 'comics',
        thumbnailUrl: data.thumbnailUrl,
        seriesLink: props.route.params.link,
        historyData: fromHistory
          ? {
              lastDuration: fromHistory.lastDuration ?? 0,
              resolution: fromHistory.resolution ?? '',
            }
          : undefined,
      });
    },
    [
      data,
      lastReaded,
      props.navigation,
      props.route.params.data.title,
      props.route.params.link,
      getChapterNum,
    ],
  );

  const handleReadLater = useCallback(() => {
    if (!data.chapters[data.chapters.length - 1]) {
      ToastAndroid.show(tSync('detail.searchChapterTitle'), ToastAndroid.SHORT);
      return;
    }
    const lastData = data.chapters[data.chapters.length - 1];
    const watchLaterJson: watchLaterJSON = {
      title: data.title,
      link: props.route.params.link,
      rating: 'Komik',
      releaseYear:
        'releaseDate' in lastData
          ? lastData.releaseDate
          : 'releaseYear' in data
            ? ((data as any).releaseYear ?? 'Data tidak tersedia')
            : 'Data tidak tersedia',
      thumbnailUrl: data.thumbnailUrl,
      genre: data.genres,
      date: Date.now(),
      isComics: true,
    };
    controlWatchLater('add', watchLaterJson);
    ToastAndroid.show(tSync('detail.addedReadLaterToast'), ToastAndroid.SHORT);
  }, [data, props.route.params.link]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
        centered: {
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: spacing.xxl,
        },
        blockIcon: {
          width: 80,
          height: 80,
          borderRadius: 40,
          backgroundColor: 'rgba(239,68,68,0.12)',
          justifyContent: 'center',
          alignItems: 'center',
          marginBottom: spacing.lg,
        },
        blockTitle: {
          fontSize: type.title2.fontSize,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
          textAlign: 'center',
        },
        blockComic: {
          fontSize: type.body.fontSize,
          fontWeight: weight.medium,
          color: colors.danger,
          textAlign: 'center',
          marginTop: spacing.sm,
        },
        blockDesc: {
          fontSize: type.body.fontSize,
          lineHeight: type.body.lineHeight,
          color: colors.textSecondary,
          textAlign: 'center',
          marginTop: spacing.sm,
          marginBottom: spacing.xxl,
        },
        blockBtn: {
          width: '100%',
          paddingVertical: 12,
          borderRadius: radius.pill,
          alignItems: 'center',
          marginBottom: spacing.sm,
        },
        blockBtnText: {
          fontSize: type.body.fontSize,
          fontWeight: weight.medium,
          color: colors.onAccent,
        },
        header: {
          flexDirection: 'row',
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          gap: spacing.md,
        },
        cover: {
          width: 84,
          height: 120,
          borderRadius: radius.md,
          backgroundColor: colors.surface2,
        },
        headerInfo: { flex: 1, justifyContent: 'center' },
        title: {
          fontSize: type.title1.fontSize,
          lineHeight: type.title1.lineHeight,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        altTitle: {
          fontSize: type.meta.fontSize,
          color: colors.textSecondary,
          marginTop: 4,
        },
        metaLine: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          marginTop: spacing.sm,
        },
        metaText: { fontSize: type.meta.fontSize, color: colors.textSecondary },
        metaDot: { fontSize: type.meta.fontSize, color: colors.textMuted },
        chipsScroll: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
        section: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
        sectionTitle: {
          fontSize: type.section.fontSize,
          fontWeight: weight.medium,
          color: colors.textPrimary,
        },
        synopsis: {
          fontSize: type.body.fontSize,
          lineHeight: type.body.lineHeight,
          color: colors.textSecondary,
          marginTop: spacing.sm,
        },
        moreBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
        moreText: {
          color: colors.accent,
          fontSize: type.meta.fontSize,
          fontWeight: weight.medium,
        },
        chaptersHeader: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.xl,
          paddingBottom: spacing.sm,
        },
        searchWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
        chapterRow: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 14,
          paddingHorizontal: spacing.lg,
        },
        chapterIndex: {
          width: 32,
          fontSize: type.meta.fontSize,
          color: colors.textMuted,
          fontWeight: weight.medium,
        },
        chapterBody: { flex: 1 },
        chapterTitle: {
          fontSize: type.body.fontSize,
          fontWeight: weight.medium,
          color: colors.textPrimary,
        },
        chapterMeta: {
          fontSize: type.meta.fontSize,
          color: colors.textMuted,
          marginTop: 2,
        },
        readBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 8 },
        readText: {
          fontSize: type.meta.fontSize,
          color: colors.accent,
          fontWeight: weight.medium,
        },
        divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
        forumWrap: { paddingHorizontal: spacing.lg, marginTop: spacing.md },
      }),
    [colors, spacing, radius, type, weight],
  );

  if (shouldBlockAdult) {
    return (
      <View style={styles.container}>
        <AppBar showBack onBack={() => props.navigation.goBack()} />
        <View style={styles.centered}>
          <View style={styles.blockIcon}>
            <Icon name="shield" size={40} color={colors.danger} />
          </View>
          <Text style={styles.blockTitle}>{t('detail.adultBlockedTitle')}</Text>
          <Text style={styles.blockComic}>{data.title}</Text>
          <Text style={styles.blockDesc}>{t('detail.adultBlockedDesc')}</Text>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.blockBtn, { backgroundColor: colors.accent }]}
            onPress={() => props.navigation.goBack()}>
            <Text style={styles.blockBtnText}>
              {tSync('account.drawerHistory') === 'Riwayat' ? 'Kembali' : 'Go Back'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.blockBtn,
              {
                backgroundColor: 'transparent',
                borderWidth: 1,
                borderColor: colors.danger,
              },
            ]}
            onPress={() => setIsTemporarilyUnlocked(true)}>
            <Text style={[styles.blockBtnText, { color: colors.danger }]}>
              {t('detail.adultUnlockBtn')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const renderChapter = ({ item, index }: { item: ChapterLike | undefined; index: number }) => {
    if (!item) return null;
    const currentChapterNum = getChapterNum(item.chapter);
    const isLastReaded =
      lastReadChapterNum >= 0 && currentChapterNum >= 0 && currentChapterNum === lastReadChapterNum;
    const isLastReadedByLink = !isLastReaded && lastReaded?.link === item.chapterUrl;
    const isRead =
      lastReadChapterNum >= 0 && currentChapterNum >= 0 && currentChapterNum <= lastReadChapterNum;
    return (
      <>
        <TouchableOpacity
          style={[styles.chapterRow, { opacity: isRead ? 0.55 : 1 }]}
          onPress={() =>
            readComic(item.chapterUrl, isLastReaded || isLastReadedByLink ? lastReaded : undefined)
          }>
          <Text style={styles.chapterIndex}>{index + 1}</Text>
          <View style={styles.chapterBody}>
            <Text numberOfLines={1} style={styles.chapterTitle}>
              {item.chapter.includes('Chapter') ? item.chapter : `Chapter ${item.chapter}`}
            </Text>
            {'releaseDate' in item ? (
              <Text numberOfLines={1} style={styles.chapterMeta}>
                {item.releaseDate}
                {'views' in item && item.views != null
                  ? ` · ${t('detail.viewsCount', { views: item.views })}`
                  : ''}
              </Text>
            ) : null}
          </View>
          {(isLastReaded || isLastReadedByLink) && (
            <View style={styles.readBadge}>
              <Icon name="book" size={12} color={colors.accent} />
              <Text style={styles.readText}>{t('detail.lastRead')}</Text>
            </View>
          )}
          {isRead && !isLastReaded && !isLastReadedByLink && (
            <View style={styles.readBadge}>
              <Icon name="check" size={12} color={colors.textMuted} />
              <Text style={[styles.readText, { color: colors.textMuted }]}>
                {t('detail.alreadyRead')}
              </Text>
            </View>
          )}
          <Icon name="chevron-right" size={12} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={styles.divider} />
      </>
    );
  };

  const ListHeader = (
    <View>
      <View style={{ height: 186 }}>
        <Image
          source={{ uri: data.thumbnailUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
        />
        <LinearGradient
          colors={['rgba(5,6,8,0.15)', 'rgba(5,6,8,0.66)', colors.canvas]}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      </View>
      <View style={styles.header}>
        <Image
          source={{ uri: data.thumbnailUrl }}
          style={styles.cover}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
        />
        <View style={styles.headerInfo}>
          <Text style={styles.title} numberOfLines={3}>
            {data.title}
          </Text>
          {'indonesianTitle' in data && data.indonesianTitle ? (
            <Text style={styles.altTitle} numberOfLines={1}>
              {data.indonesianTitle}
            </Text>
          ) : (data as any).altTitle ? (
            <Text style={styles.altTitle} numberOfLines={1}>
              {(data as any).altTitle}
            </Text>
          ) : null}
          <View style={styles.metaLine}>
            {data.type ? <Text style={styles.metaText}>{data.type}</Text> : null}
            {data.status ? (
              <>
                <Text style={styles.metaDot}>·</Text>
                <Text style={styles.metaText}>{data.status}</Text>
              </>
            ) : null}
            {data.author ? (
              <>
                <Text style={styles.metaDot}>·</Text>
                <Text style={styles.metaText}>{data.author}</Text>
              </>
            ) : null}
            {'releaseYear' in data && (data as any).releaseYear ? (
              <>
                <Text style={styles.metaDot}>·</Text>
                <Text style={styles.metaText}>{(data as any).releaseYear}</Text>
              </>
            ) : null}
            {'minAge' in data && data.minAge ? (
              <>
                <Text style={styles.metaDot}>·</Text>
                <Text style={styles.metaText}>{data.minAge}</Text>
              </>
            ) : null}
          </View>
        </View>
      </View>

      <ActionRow
        actions={[
          {
            key: 'continue',
            primary: true,
            icon: 'play',
            label: lastReaded?.episode
              ? t('detail.continueReadingWithEp', { ep: lastReaded.episode })
              : t('detail.readFirstChapter'),
            active: true,
            onPress: () => {
              if (lastReaded?.episode && lastReaded.link) {
                readComic(lastReaded.link, lastReaded);
                return;
              }
              const chapterData = data.chapters[data.chapters.length - 1];
              if (!chapterData?.chapterUrl) {
                ToastAndroid.show(tSync('detail.chapterNotFound'), ToastAndroid.SHORT);
                return;
              }
              readComic(chapterData.chapterUrl);
            },
          },
          {
            key: 'latest',
            icon: 'skip-next',
            label: t('detail.readLatestChapter'),
            onPress: () => {
              const chapterData = data.chapters[0];
              if (!chapterData?.chapterUrl) {
                ToastAndroid.show(tSync('detail.chapterNotFound'), ToastAndroid.SHORT);
                return;
              }
              readComic(chapterData.chapterUrl);
            },
          },
          {
            key: 'save',
            icon: isInList ? 'bookmark' : 'bookmark-outline',
            label: isInList ? t('detail.alreadyAddedBtn') : t('detail.readLaterBtn'),
            active: isInList,
            onPress: handleReadLater,
          },
        ]}
      />

      {data.genres.length > 0 && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
          }}>
          {data.genres.map((z: string) => (
            <Chip key={z} label={z} />
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('detail.synopsis')}</Text>
        <Text numberOfLines={showFullSynopsis ? undefined : 3} style={styles.synopsis}>
          {cleanSynopsis(data.synopsis)}
        </Text>
        {data.synopsis !== '' && cleanSynopsis(data.synopsis).length > 150 && (
          <TouchableOpacity
            onPress={() => setShowFullSynopsis(!showFullSynopsis)}
            style={styles.moreBtn}>
            <Text style={styles.moreText}>
              {showFullSynopsis ? t('detail.showLess') : t('detail.showMore')}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.forumWrap}>
        <MediaForumSection
          navigation={props.navigation}
          defaultCategory="comics"
          horizontalMargin={0}
          linkedMedia={{
            media_key: normalizeMediaKey('comics', props.route.params.link || data.title),
            type: 'comics',
            title: data.title,
            poster_url: data.thumbnailUrl,
            link: props.route.params.link,
          }}
        />
      </View>

      <SectionHeader title={t('detail.chapters')} />
      <View style={styles.searchWrap}>
        <SearchField
          value={searchQuery}
          onChangeText={setSearchQuery}
          onClear={() => setSearchQuery('')}
          placeholder={t('detail.searchChapterShort')}
        />
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <AppBar title={data.title} showBack onBack={() => props.navigation.goBack()} />
      <FlashList
        // @ts-ignore
        data={filteredChapters}
        renderItem={renderChapter}
        ItemSeparatorComponent={undefined}
        keyExtractor={(item: ChapterLike, index: number) => (item?.chapter || '') + index}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={
          <EmptyState icon="book-open-page-variant-outline" title={t('detail.noChapters')} />
        }
        contentContainerStyle={{
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: insets.bottom + 30,
        }}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}
