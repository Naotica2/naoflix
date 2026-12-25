import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { StackActions, useNavigation } from '@react-navigation/native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import {
  AppBar,
  AppText,
  Chip,
  EmptyState,
  SearchField,
  SegmentedControl,
  Skeleton,
  useTheme,
} from '../ui';
import AnimeAPI from '../utils/AnimeAPI';
import { FilmAPI } from '../utils/FilmAPI';
import { comicsSearch } from '../utils/scrapers/comicsv2';
import { useLanguage } from '../misc/LanguageContext';
import { DatabaseManager } from '../utils/DatabaseManager';
import ImageLoading from '../component/misc/ImageLoading';

type Tab = 'all' | 'anime' | 'film' | 'comic';

const TYPE_COLORS: Record<'anime' | 'film' | 'comic', { fg: string; bg: string }> = {
  anime: { fg: '#7FB0FF', bg: 'rgba(47,107,255,0.18)' },
  film: { fg: '#FBBF24', bg: 'rgba(245,165,36,0.16)' },
  comic: { fg: '#34D399', bg: 'rgba(16,185,129,0.16)' },
};

function loadRecentSearches(): string[] {
  try {
    const raw = DatabaseManager.getSync('searchHistory');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

function persistRecentSearches(list: string[]) {
  try {
    DatabaseManager.set('searchHistory', JSON.stringify(list.slice(0, 8)));
  } catch {}
}

function dedupeResults<T extends { title?: string }>(items: T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = keyOf(item).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

const ResultCard = function ResultCard({
  title,
  imageUrl,
  meta,
  type,
  typeLabel,
  onPress,
}: {
  title: string;
  imageUrl?: string | null;
  meta?: string;
  type: 'anime' | 'film' | 'comic';
  typeLabel: string;
  onPress?: () => void;
}) {
  const { colors, spacing, radius, type: typo, weight } = useTheme();
  const palette = TYPE_COLORS[type];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface1,
          borderColor: colors.hairline,
          borderRadius: radius.lg,
          marginHorizontal: spacing.lg,
          marginBottom: spacing.sm,
          padding: spacing.sm,
          opacity: pressed ? 0.78 : 1,
        },
      ]}>
      <View
        style={{
          width: 56,
          height: 80,
          borderRadius: radius.sm,
          overflow: 'hidden',
          backgroundColor: colors.surface2,
        }}>
        {imageUrl ? (
          <ImageLoading
            source={{ uri: imageUrl }}
            fallbackSearchTitle={title}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            displayLoading={false}
          />
        ) : (
          <View style={styles.posterFallback}>
            <MDIcon name="movie-open-outline" size={22} color={colors.textMuted} />
          </View>
        )}
      </View>

      <View style={{ flex: 1, marginLeft: spacing.md, minWidth: 0 }}>
        <View
          style={{
            alignSelf: 'flex-start',
            backgroundColor: palette.bg,
            borderRadius: 4,
            paddingHorizontal: 6,
            paddingVertical: 2,
            marginBottom: 4,
          }}>
          <AppText style={{ color: palette.fg, fontSize: 10, fontWeight: weight.bold }}>
            {typeLabel}
          </AppText>
        </View>
        <AppText
          variant="bodyMedium"
          numberOfLines={2}
          style={{ fontSize: typo.bodyMedium.fontSize, fontWeight: weight.semibold }}>
          {title}
        </AppText>
        {meta ? (
          <AppText variant="meta" color="secondary" numberOfLines={1} style={{ marginTop: 3 }}>
            {meta}
          </AppText>
        ) : null}
      </View>

      <MDIcon name="chevron-right" size={20} color={colors.textMuted} style={{ marginLeft: 4 }} />
    </Pressable>
  );
};

const SearchSkeleton = function SearchSkeleton() {
  const { spacing } = useTheme();
  return (
    <View style={{ paddingTop: spacing.sm }}>
      {[0, 1, 2, 3, 4].map(i => (
        <View
          key={i}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginHorizontal: spacing.lg,
            marginBottom: spacing.sm,
            padding: spacing.sm,
            borderRadius: 14,
            backgroundColor: 'rgba(255,255,255,0.02)',
          }}>
          <Skeleton width={56} height={80} radius="sm" />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Skeleton width={54} height={14} radius="sm" />
            <Skeleton width="85%" height={14} style={{ marginTop: 10 }} />
            <Skeleton width="50%" height={11} style={{ marginTop: 8 }} />
          </View>
        </View>
      ))}
    </View>
  );
};

/** Global search: query, kategori, hasil multi-sumber (anime, film, komik). */
export default function SearchScreen() {
  const navigation = useNavigation<any>();
  const { colors, spacing, radius, weight } = useTheme();
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>(loadRecentSearches);
  const [res, setRes] = useState<{ anime: any[]; film: any[]; comic: any[] } | null>(null);
  const requestSeq = useRef(0);

  const saveRecent = useCallback((term: string) => {
    setRecent(prev => {
      const next = [term, ...prev.filter(x => x.toLowerCase() !== term.toLowerCase())].slice(0, 8);
      persistRecentSearches(next);
      return next;
    });
  }, []);

  const runSearch = useCallback(
    async (raw: string) => {
      const term = raw.trim();
      if (!term) return;
      const seq = ++requestSeq.current;
      setQuery(term);
      setSubmitted(term);
      saveRecent(term);
      setLoading(true);
      setRes(null);

      const [anime, film, comic] = await Promise.all([
        AnimeAPI.search(term)
          .then(r => r.result || [])
          .catch(() => []),
        FilmAPI.search(term, 0)
          .then(r => r.items || [])
          .catch(() => []),
        comicsSearch(term).catch(() => []),
      ]);

      if (seq !== requestSeq.current) return;
      setRes({
        anime: dedupeResults<any>(anime, x => String(x.animeUrl || x.title || '')),
        film: dedupeResults<any>(film, x => String(x.id || x.title || '')),
        comic: dedupeResults<any>(comic, x => String(x.detailUrl || x.title || '')),
      });
      setLoading(false);
    },
    [saveRecent],
  );

  useEffect(() => {
    return () => {
      requestSeq.current += 1;
    };
  }, []);

  const handleClear = useCallback(() => {
    requestSeq.current += 1;
    setQuery('');
    setSubmitted('');
    setRes(null);
    setLoading(false);
  }, []);

  const clearRecent = useCallback(() => {
    setRecent([]);
    persistRecentSearches([]);
  }, []);

  const groups = useMemo(() => {
    if (!res) return [] as { key: 'anime' | 'film' | 'comic'; items: any[] }[];
    const list: { key: 'anime' | 'film' | 'comic'; items: any[] }[] = [];
    if (tab === 'all' || tab === 'anime') list.push({ key: 'anime', items: res.anime });
    if (tab === 'all' || tab === 'film') list.push({ key: 'film', items: res.film });
    if (tab === 'all' || tab === 'comic') list.push({ key: 'comic', items: res.comic });
    return list.filter(g => g.items.length > 0);
  }, [res, tab]);

  const totalShown = groups.reduce((sum, g) => sum + g.items.length, 0);

  const openAnime = useCallback(
    (item: any) => {
      navigation.dispatch(
        StackActions.push('FromUrl', {
          title: item.title,
          link: item.animeUrl,
          type: 'anime',
          thumbnailUrl: item.thumbnailUrl,
        }),
      );
    },
    [navigation],
  );

  const openFilm = useCallback(
    (item: any) => {
      navigation.dispatch(StackActions.push('FilmDetail', { data: item }));
    },
    [navigation],
  );

  const openComic = useCallback(
    (item: any) => {
      navigation.dispatch(
        StackActions.push('FromUrl', {
          title: item.title,
          link: item.detailUrl,
          type: 'comics',
          thumbnailUrl: item.thumbnailUrl,
        }),
      );
    },
    [navigation],
  );

  const renderItem = useCallback(
    (type: 'anime' | 'film' | 'comic', item: any, index: number) => {
      const key = `${type}-${item.animeUrl || item.id || item.detailUrl || item.title}-${index}`;
      if (type === 'comic') {
        return (
          <ResultCard
            key={key}
            type="comic"
            typeLabel={t('tabs.comic')}
            title={item.title}
            imageUrl={item.thumbnailUrl}
            meta={
              [item.latestChapter ? `Ch. ${item.latestChapter}` : null, item.type || item.status]
                .filter(Boolean)
                .join(' · ') || undefined
            }
            onPress={() => openComic(item)}
          />
        );
      }
      if (type === 'film') {
        return (
          <ResultCard
            key={key}
            type="film"
            typeLabel={t('tabs.film')}
            title={item.title}
            imageUrl={item.poster || item.cover}
            meta={
              [
                item.type === 'TV' || item.type === 'Series'
                  ? t('player.tvSeriesBadge')
                  : t('player.movieBadge'),
                item.year || null,
                item.rating ? `★ ${item.rating}` : null,
              ]
                .filter(Boolean)
                .join(' · ') || undefined
            }
            onPress={() => openFilm(item)}
          />
        );
      }
      return (
        <ResultCard
          key={key}
          type="anime"
          typeLabel={t('tabs.anime')}
          title={item.title}
          imageUrl={item.thumbnailUrl}
          meta={
            [item.status || null, item.rating ? `★ ${item.rating}` : null]
              .filter(Boolean)
              .join(' · ') || undefined
          }
          onPress={() => openAnime(item)}
        />
      );
    },
    [openAnime, openComic, openFilm, t],
  );

  const quickTiles = [
    {
      key: 'anime',
      label: t('tabs.anime'),
      icon: 'television-play',
      palette: TYPE_COLORS.anime,
    },
    {
      key: 'film',
      label: t('tabs.film'),
      icon: 'movie-open-outline',
      palette: TYPE_COLORS.film,
    },
    {
      key: 'comic',
      label: t('tabs.comic'),
      icon: 'book-open-page-variant-outline',
      palette: TYPE_COLORS.comic,
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar showBack onBack={() => navigation.goBack()} title={t('search.title')} />

      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs }}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          onSubmit={() => runSearch(query)}
          onClear={handleClear}
          placeholder={t('search.globalPlaceholder')}
          autoFocus
        />
      </View>

      <View
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: spacing.xs,
        }}>
        <SegmentedControl
          items={[
            { key: 'all', label: t('common.all') },
            { key: 'anime', label: t('tabs.anime') },
            { key: 'film', label: t('tabs.film') },
            { key: 'comic', label: t('tabs.comic') },
          ]}
          value={tab}
          onChange={key => setTab(key as Tab)}
          scrollable={false}
        />
      </View>

      {loading ? (
        <SearchSkeleton />
      ) : !res ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: spacing.xxl,
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface1,
              borderRadius: radius.md,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.hairline,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              marginBottom: spacing.lg,
            }}>
            <MDIcon name="translate" size={18} color={colors.accentText} />
            <AppText variant="meta" color="secondary" style={{ flex: 1, marginLeft: spacing.sm }}>
              {t('search.hintBilingual')}
            </AppText>
          </View>

          {recent.length > 0 && (
            <>
              <View style={styles.sectionHeaderRow}>
                <AppText variant="section" style={{ fontWeight: weight.semibold, flex: 1 }}>
                  {t('search.recentTitle')}
                </AppText>
                <Pressable hitSlop={8} onPress={clearRecent}>
                  <AppText
                    style={{ color: colors.accentText, fontSize: 12, fontWeight: weight.semibold }}>
                    {t('search.clearRecent')}
                  </AppText>
                </Pressable>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: spacing.lg,
                }}>
                {recent.map(term => (
                  <Chip key={term} label={term} icon="history" onPress={() => runSearch(term)} />
                ))}
              </View>
            </>
          )}

          <AppText
            variant="section"
            style={{ fontWeight: weight.semibold, marginBottom: spacing.sm }}>
            {t('search.quickTitle')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {quickTiles.map(tile => (
              <Pressable
                key={tile.key}
                onPress={() => setTab(tile.key as Tab)}
                style={({ pressed }) => [
                  styles.quickTile,
                  {
                    backgroundColor: colors.surface1,
                    borderColor: tab === tile.key ? tile.palette.fg : colors.hairline,
                    borderRadius: radius.lg,
                    paddingVertical: spacing.md,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}>
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: tile.palette.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 8,
                  }}>
                  <MDIcon name={tile.icon as any} size={20} color={tile.palette.fg} />
                </View>
                <AppText
                  style={{
                    color: tile.palette.fg,
                    fontSize: 12,
                    fontWeight: weight.semibold,
                  }}>
                  {tile.label}
                </AppText>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      ) : groups.length === 0 ? (
        <EmptyState
          icon="magnify-close"
          title={t('search.noResultsTitle')}
          message={t('search.noResultsHint')}
        />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.xxl }}>
          {tab === 'all' && (
            <AppText
              variant="meta"
              color="muted"
              style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
              {t('search.resultsCount', { count: totalShown })} · “{submitted}”
            </AppText>
          )}
          {groups.map(group => (
            <View key={group.key}>
              {tab === 'all' && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: spacing.lg,
                    marginTop: spacing.sm,
                    marginBottom: spacing.sm,
                  }}>
                  <View
                    style={{
                      width: 3,
                      height: 16,
                      borderRadius: 2,
                      backgroundColor: TYPE_COLORS[group.key].fg,
                      marginRight: 8,
                    }}
                  />
                  <AppText style={{ fontWeight: weight.semibold, fontSize: 15, flex: 1 }}>
                    {group.key === 'anime'
                      ? t('tabs.anime')
                      : group.key === 'film'
                        ? t('tabs.film')
                        : t('tabs.comic')}
                  </AppText>
                  <AppText variant="meta" color="muted">
                    {group.items.length}
                  </AppText>
                </View>
              )}
              {group.items.map((item, idx) => renderItem(group.key, item, idx))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  posterFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  quickTile: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
  },
});
