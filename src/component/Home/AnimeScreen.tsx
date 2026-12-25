import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { StackActions, useNavigation } from '@react-navigation/native';
import { AppBar, Chip, LandscapeCard, Skeleton, useTheme } from '../../ui';
import AnimeAPI from '../../utils/AnimeAPI';
import { useLanguage } from '../../misc/LanguageContext';

export default function AnimeScreen() {
  const navigation = useNavigation<any>();
  const { colors, spacing } = useTheme();
  const { width: sw } = useWindowDimensions();
  const { t } = useLanguage();
  const [items, setItems] = useState<any[] | null>(null);
  const [genres, setGenres] = useState<{ name: string; slug: string }[]>([]);
  const [activeGenre, setActiveGenre] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const loadingMoreRef = useRef(false);
  const reqId = useRef(0);

  useEffect(() => {
    AnimeAPI.getAllGenres()
      .then(g => setGenres((g || []).slice(0, 14)))
      .catch(() => {});
  }, []);

  const load = useCallback(async (genre: string | null, pg: number, append: boolean) => {
    const id = ++reqId.current;
    if (!append) setItems(null);
    try {
      const res = genre ? await AnimeAPI.getAnimeByGenre(genre, pg) : await AnimeAPI.newAnime(pg);
      if (id !== reqId.current) return;
      setItems(prev => {
        if (!append || !prev) return res || [];
        const incoming = res || [];
        if (incoming.length === 0) return prev;
        const seen = new Set(prev.map(x => x.streamingLink || x.title));
        const extra = incoming.filter(x => {
          const key = x.streamingLink || x.title;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return extra.length ? [...prev, ...extra] : prev;
      });
    } catch {
      if (id === reqId.current) setItems(prev => prev ?? []);
    }
  }, []);

  useEffect(() => {
    setPage(1);
    load(activeGenre, 1, false);
  }, [activeGenre, load]);

  const onEnd = useCallback(() => {
    if (loadingMoreRef.current || !items || items.length === 0) return;
    loadingMoreRef.current = true;
    const next = page + 1;
    setPage(next);
    load(activeGenre, next, true).finally(() => {
      loadingMoreRef.current = false;
    });
  }, [items, page, activeGenre, load]);

  const data = useMemo(() => items || [], [items]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar title={t('tabs.anime')} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: 8, gap: 8 }}>
        <Chip label={t('common.all')} active={!activeGenre} onPress={() => setActiveGenre(null)} />
        {genres.map(g => (
          <Chip
            key={g.slug}
            label={g.name}
            active={activeGenre === g.slug}
            onPress={() => setActiveGenre(g.slug)}
          />
        ))}
      </ScrollView>
      {items === null ? (
        <View style={{ paddingTop: 8 }}>
          {[0, 1, 2, 3].map(i => (
            <View key={i} style={{ paddingHorizontal: spacing.lg, marginBottom: 16 }}>
              <Skeleton width="100%" height={Math.round((sw - 32) * 0.5625)} radius="md" />
              <Skeleton width="70%" height={13} style={{ marginTop: 8 }} />
              <Skeleton width="45%" height={11} style={{ marginTop: 6 }} />
            </View>
          ))}
        </View>
      ) : (
        <FlashList
          data={data}
          keyExtractor={(it: any, i) => it.streamingLink || `${it.title}-${i}`}
          contentContainerStyle={{ paddingTop: 4 }}
          renderItem={({ item }: any) => (
            <View style={{ paddingHorizontal: spacing.lg, marginBottom: 12 }}>
              <LandscapeCard
                width={Math.min(sw - spacing.lg * 2, 720)}
                title={item.title}
                imageUrl={item.thumbnailUrl}
                badge={item.episode || undefined}
                meta={item.episode || undefined}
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
            </View>
          )}
          onEndReached={onEnd}
          onEndReachedThreshold={0.5}
        />
      )}
    </View>
  );
}
