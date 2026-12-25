import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { StackActions, useNavigation } from '@react-navigation/native';
import { AppBar, LandscapeCard, Skeleton, useTheme } from '../../ui';
import { FilmAPI } from '../../utils/FilmAPI';
import { useLanguage } from '../../misc/LanguageContext';
import { FilmSearchItem } from '../../types/film';

/** Film hub — daftar film vertikal dengan kartu landscape. */
export default function FilmPage() {
  const navigation = useNavigation<any>();
  const { colors, spacing } = useTheme();
  const { width: sw } = useWindowDimensions();
  const { t } = useLanguage();
  const [items, setItems] = useState<FilmSearchItem[] | null>(null);
  const [page, setPage] = useState(0);
  const loadingMoreRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    FilmAPI.getTrending(0)
      .then(res => alive && setItems(res || []))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);

  const onEnd = useCallback(() => {
    if (loadingMoreRef.current || !items || items.length === 0) return;
    loadingMoreRef.current = true;
    const next = page + 1;
    setPage(next);
    FilmAPI.getTrending(next)
      .then(res => {
        if (!mountedRef.current) return;
        const incoming = res || [];
        if (incoming.length === 0) return;
        setItems(prev => {
          const list = prev || [];
          const seen = new Set(list.map(x => x.id || x.title));
          const extra = incoming.filter(x => {
            const key = x.id || x.title;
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
  }, [items, page]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar title={t('tabs.film')} />
      {items === null ? (
        <View style={{ paddingTop: 8 }}>
          {[0, 1, 2, 3].map(i => (
            <View key={i} style={{ paddingHorizontal: spacing.lg, marginBottom: 16 }}>
              <Skeleton width="100%" height={Math.round((sw - 32) * 0.5625)} radius="md" />
              <Skeleton width="68%" height={13} style={{ marginTop: 8 }} />
              <Skeleton width="42%" height={11} style={{ marginTop: 6 }} />
            </View>
          ))}
        </View>
      ) : (
        <FlashList
          data={items}
          keyExtractor={(it: any, i: number) => it.id || `${it.title}-${i}`}
          contentContainerStyle={{ paddingTop: 4 }}
          renderItem={({ item }: any) => (
            <View style={{ paddingHorizontal: spacing.lg, marginBottom: 12 }}>
              <LandscapeCard
                width={Math.min(sw - spacing.lg * 2, 720)}
                title={item.title}
                imageUrl={item.poster || item.cover}
                badge={
                  item.type === 'TV' || item.type === 'Series' || item.subjectType === 2
                    ? t('player.tvSeriesBadge')
                    : t('player.movieBadge')
                }
                meta={
                  [item.year, item.rating ? `★ ${item.rating}` : null]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                onPress={() => navigation.dispatch(StackActions.push('FilmDetail', { data: item }))}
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
