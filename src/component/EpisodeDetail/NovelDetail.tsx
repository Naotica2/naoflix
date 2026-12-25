import MaterialIcon from '@react-native-vector-icons/material-icons';
import Icon from '@react-native-vector-icons/fontawesome';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackNavigator } from '../../types/navigation';
import { TouchableOpacity } from '../misc/TouchableOpacityRNGH';
import { StackActions } from '@react-navigation/native';
import { HistoryItemKey } from '../../types/databaseTarget';
import { HistoryJSON } from '../../types/historyJSON';
import { DatabaseManager, useModifiedKeyValueIfFocused } from '../../utils/DatabaseManager';
import controlWatchLater from '../../utils/watchLaterControl';
import watchLaterJSON from '../../types/watchLaterJSON';
import { tSync, useLanguage } from '../../misc/LanguageContext';
import { ActionRow, AppBar, Chip, EmptyState, useTheme } from '../../ui';

type Props = NativeStackScreenProps<RootStackNavigator, 'NovelDetail'>;

type ChapterItem = {
  chapter: string;
  chapterUrl: string;
  releaseDate: string;
};

export default function NovelDetail(props: Props) {
  const { data } = props.route.params;
  const { t } = useLanguage();
  const { colors, spacing, radius, type, weight } = useTheme();
  const insets = useSafeAreaInsets();
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [sortAsc, setSortAsc] = useState(false);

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
      z => z === `historyItem:${data.title.trim()}:false:false`,
    );
    if (!historyKey) {
      const titlePrefix = `historyItem:${data.title.trim().slice(0, 20)}`;
      historyKey = historyListsJson.find(
        z => z.startsWith(titlePrefix) && z.endsWith(':false:false'),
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
    () =>
      watchLaterListsJson.some(
        item => item.title === data.title && !item.isComics && item.rating === 'Novel',
      ),
    [data.title, watchLaterListsJson],
  );

  const chapters = useMemo(
    () => (sortAsc ? [...data.chapters].reverse() : data.chapters),
    [sortAsc, data.chapters],
  );

  const navigateToChapter = useCallback(
    (chapterUrl: string, historyData?: { lastDuration?: number }) => {
      props.navigation.dispatch(
        StackActions.push('FromUrl', {
          title: data.title,
          link: chapterUrl,
          type: 'novel',
          historyData,
        }),
      );
    },
    [data.title, props.navigation],
  );

  const handleReadLater = useCallback(() => {
    if (!data.chapters[0]) {
      ToastAndroid.show(tSync('detail.searchChapterTitle'), ToastAndroid.SHORT);
      return;
    }
    const watchLaterJson: watchLaterJSON = {
      title: data.title,
      link: props.route.params.link || '',
      rating: 'Novel',
      releaseYear: (data as any).releaseYear || 'Data tidak tersedia',
      thumbnailUrl: data.thumbnailUrl,
      genre: data.genres || [],
      date: Date.now(),
      isComics: false,
    };
    controlWatchLater('add', watchLaterJson);
    ToastAndroid.show(tSync('detail.addedReadLaterToast'), ToastAndroid.SHORT);
  }, [data, props.route.params.link]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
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
        sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
        sortText: {
          fontSize: type.meta.fontSize,
          color: colors.accent,
          fontWeight: weight.medium,
        },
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
        chapterDate: {
          fontSize: type.meta.fontSize,
          color: colors.textMuted,
          marginTop: 2,
        },
        readBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 8 },
        readText: {
          fontSize: type.meta.fontSize,
          color: colors.textSecondary,
          fontWeight: weight.medium,
        },
        divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
      }),
    [colors, spacing, radius, type, weight],
  );

  const renderChapter = useCallback(
    ({ item: ch, index }: { item: ChapterItem; index: number }) => {
      const chapterNumMatch = ch.chapter.match(/(\d+\.?\d*)/);
      const chapterNum = chapterNumMatch ? parseFloat(chapterNumMatch[1]) : -1;
      const isRead = lastReadChapterNum >= 0 && chapterNum >= 0 && chapterNum <= lastReadChapterNum;
      const isLastReadedChapter = lastReaded?.link === ch.chapterUrl;
      return (
        <>
          <TouchableOpacity
            style={[styles.chapterRow, { opacity: isRead ? 0.55 : 1 }]}
            onPress={() =>
              navigateToChapter(
                ch.chapterUrl,
                isLastReadedChapter ? { lastDuration: lastReaded?.lastDuration ?? 0 } : undefined,
              )
            }>
            <Text style={styles.chapterIndex}>{index + 1}</Text>
            <View style={styles.chapterBody}>
              <Text numberOfLines={1} style={styles.chapterTitle}>
                {ch.chapter}
              </Text>
              {ch.releaseDate ? <Text style={styles.chapterDate}>{ch.releaseDate}</Text> : null}
            </View>
            {isRead ? (
              <View style={styles.readBadge}>
                {isLastReadedChapter ? <Icon name="book" size={12} color={colors.accent} /> : null}
                <Text style={styles.readText}>{t('detail.readStatusShort')}</Text>
              </View>
            ) : null}
            <MaterialIcon name="chevron-right" size={20} color={colors.textMuted} />
          </TouchableOpacity>
          <View style={styles.divider} />
        </>
      );
    },
    [colors, styles, lastReadChapterNum, lastReaded, navigateToChapter, t],
  );

  const ListHeader = useMemo(
    () => (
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
            {data.alternativeTitle ? (
              <Text style={styles.altTitle} numberOfLines={1}>
                {data.alternativeTitle}
              </Text>
            ) : null}
            <View style={styles.metaLine}>
              <Text style={styles.metaText}>Novel</Text>
              {data.author ? (
                <>
                  <Text style={styles.metaDot}>·</Text>
                  <Text style={styles.metaText}>{data.author}</Text>
                </>
              ) : null}
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.metaText}>{data.status || t('common.unknown')}</Text>
              {data.rating ? (
                <>
                  <Text style={styles.metaDot}>·</Text>
                  <Text style={styles.metaText}>
                    <Icon name="star" size={11} color="#F5C518" /> {data.rating}
                  </Text>
                </>
              ) : null}
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.metaText}>
                {t('detail.chaptersCount', { count: data.chapters.length })}
              </Text>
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
                  navigateToChapter(lastReaded.link, {
                    lastDuration: lastReaded.lastDuration ?? 0,
                  });
                  return;
                }
                const firstCh = [...data.chapters].reverse()[0];
                if (!firstCh?.chapterUrl) {
                  ToastAndroid.show(tSync('detail.chapterNotFound'), ToastAndroid.SHORT);
                  return;
                }
                navigateToChapter(firstCh.chapterUrl);
              },
            },
            {
              key: 'latest',
              icon: 'skip-next',
              label: t('detail.readLatestChapter'),
              onPress: () => {
                const lastCh = data.chapters[0];
                if (!lastCh?.chapterUrl) {
                  ToastAndroid.show(tSync('detail.chapterNotFound'), ToastAndroid.SHORT);
                  return;
                }
                navigateToChapter(lastCh.chapterUrl);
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
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}>
            {data.genres.map((genre: string, i: number) => (
              <Chip key={`${genre}-${i}`} label={genre} />
            ))}
          </ScrollView>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('detail.synopsis')}</Text>
          <Text numberOfLines={showFullSynopsis ? undefined : 5} style={styles.synopsis}>
            {data.synopsis || t('detail.noSynopsis')}
          </Text>
          {data.synopsis.length > 200 && (
            <TouchableOpacity
              onPress={() => setShowFullSynopsis(!showFullSynopsis)}
              style={styles.moreBtn}>
              <Text style={styles.moreText}>
                {showFullSynopsis ? t('detail.showLess') : t('common.readMore')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.chaptersHeader}>
          <Text style={styles.sectionTitle}>{t('detail.chapters')}</Text>
          <TouchableOpacity onPress={() => setSortAsc(!sortAsc)} style={styles.sortBtn}>
            <MaterialIcon
              name={sortAsc ? 'arrow-upward' : 'arrow-downward'}
              size={16}
              color={colors.accent}
            />
            <Text style={styles.sortText}>{sortAsc ? t('detail.oldest') : t('detail.newest')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    ),
    [
      data,
      styles,
      colors.canvas,
      colors.accent,
      showFullSynopsis,
      lastReaded,
      navigateToChapter,
      sortAsc,
      isInList,
      handleReadLater,
      t,
    ],
  );

  return (
    <View style={styles.container}>
      <AppBar title={data.title} showBack onBack={() => props.navigation.goBack()} />
      <FlashList
        // @ts-ignore
        data={chapters}
        renderItem={renderChapter}
        keyExtractor={(item: ChapterItem, index: number) => item.chapterUrl || `ch-${index}`}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={
          <EmptyState icon="book-open-page-variant-outline" title={t('detail.noChapters')} />
        }
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}
