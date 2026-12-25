import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { StackActions, useNavigation } from '@react-navigation/native';
import { AppBar, PosterCard, SegmentedControl, Skeleton, useTheme } from '../../ui';
import {
  getLatestComicsReleases,
  getPopularComicsReleases,
  getManhwaWebtoonReleases,
  getComicsDetailFromUrl,
  LatestComicsRelease,
} from '../../utils/scrapers/comicsv2';
import { useLanguage } from '../../misc/LanguageContext';

const TABS = [
  { key: 'latest', label: 'Terbaru' },
  { key: 'popular', label: 'Populer' },
  { key: 'manhwa', label: 'Manhwa' },
];

/** Komik hub — grid cover 2:3. */
export default function KomikPage() {
  const navigation = useNavigation<any>();
  const { colors, spacing } = useTheme();
  const { width: sw } = useWindowDimensions();
  const { t } = useLanguage();
  const [tab, setTab] = useState('latest');
  const [items, setItems] = useState<LatestComicsRelease[] | null>(null);
  const [page, setPage] = useState(1);
  const loadingMoreRef = useRef(false);
  const loadSeqRef = useRef(0);

  const cols = sw >= 900 ? 5 : sw >= 600 ? 4 : 3;
  const gap = 12;
  const cardWidth = Math.floor((sw - spacing.lg * 2 - gap * (cols - 1)) / cols);

  const load = useCallback(async (key: string, pg: number) => {
    if (key === 'popular') return getPopularComicsReleases(pg);
    if (key === 'manhwa') return getManhwaWebtoonReleases(pg);
    return getLatestComicsReleases(pg);
  }, []);

  useEffect(() => {
    let alive = true;
    const seq = ++loadSeqRef.current;
    loadingMoreRef.current = false;
    setItems(null);
    setPage(1);
    load(tab, 1)
      .then(res => {
        if (alive && seq === loadSeqRef.current) setItems(res || []);
      })
      .catch(() => {
        if (alive && seq === loadSeqRef.current) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, [tab, load]);

  const onEnd = useCallback(() => {
    if (loadingMoreRef.current || !items || items.length === 0) return;
    loadingMoreRef.current = true;
    const next = page + 1;
    const seq = loadSeqRef.current;
    setPage(next);
    load(tab, next)
      .then(res => {
        if (seq !== loadSeqRef.current) return;
        const incoming = res || [];
        if (incoming.length === 0) return;
        setItems(prev => {
          const list = prev || [];
          const seen = new Set(list.map(x => x.detailUrl || x.title));
          const extra = incoming.filter(x => {
            const key = x.detailUrl || x.title;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          return extra.length ? [...list, ...extra] : list;
        });
      })
      .catch(() => {})
      .finally(() => {
        loadingMoreRef.current = false;
      });
  }, [items, page, tab, load]);

  const openComic = useCallback(
    async (item: LatestComicsRelease) => {
      try {
        const detail = await getComicsDetailFromUrl(item.detailUrl);
        navigation.dispatch(
          StackActions.push('ComicsDetail', { data: detail, link: item.detailUrl }),
        );
      } catch {
        navigation.dispatch(
          StackActions.push('FromUrl', {
            title: item.title,
            link: item.detailUrl,
            type: 'comics',
            thumbnailUrl: item.thumbnailUrl,
          }),
        );
      }
    },
    [navigation],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar title={t('tabs.comic')} />
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <SegmentedControl items={TABS} value={tab} onChange={setTab} scrollable={false} />
      </View>
      {items === null ? (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.lg, gap }}>
          {Array.from({ length: cols * 2 }).map((_, i) => (
            <Skeleton key={i} width={cardWidth} height={Math.round(cardWidth * 1.42)} radius="md" />
          ))}
        </View>
      ) : (
        <FlashList
          data={items}
          numColumns={cols}
          key={cols}
          keyExtractor={(it: any, i) => it.detailUrl || `${it.title}-${i}`}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingTop: 4,
            paddingBottom: 24,
          }}
          renderItem={({ item }: any) => (
            <View style={{ width: cardWidth + gap, marginBottom: 16 }}>
              <PosterCard
                width={cardWidth}
                title={item.title}
                imageUrl={item.thumbnailUrl}
                badge={item.latestChapter || undefined}
                meta={item.type || undefined}
                onPress={() => openComic(item)}
              />
            </View>
          )}
          onEndReached={onEnd}
          onEndReachedThreshold={0.5}
        />
      )}
    </View>
  );
}
