import MDIcon from '@react-native-vector-icons/material-design-icons';
import React, { memo, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { useLanguage } from '../../misc/LanguageContext';
import { ForumLinkedMedia, ForumMediaType, normalizeMediaKey } from '../../types/forum';
import AnimeAPI from '../../utils/AnimeAPI';
import { FilmAPI } from '../../utils/FilmAPI';
import { loadLocalWatchedAndSavedMedia } from '../../utils/forumApi';
import { comicsSearch } from '../../utils/scrapers/comicsv2';
import ForumImage from './ForumImage';
import {
  AppText,
  Badge,
  Button,
  Chip,
  EmptyState,
  SearchField,
  SegmentedControl,
  Sheet,
  useTheme,
} from '../../ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (media: ForumLinkedMedia) => void;
}

function ForumMediaPickerModal({ visible, onClose, onSelect }: Props) {
  const { t } = useLanguage();
  const { colors, spacing, radius } = useTheme();

  const [mode, setMode] = useState<'local' | 'search'>('local');
  const [searchType, setSearchType] = useState<ForumMediaType>('anime');
  const [query, setQuery] = useState('');
  const [localItems, setLocalItems] = useState<ForumLinkedMedia[]>([]);
  const [searchItems, setSearchItems] = useState<ForumLinkedMedia[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    loadLocalWatchedAndSavedMedia()
      .then(items => {
        if (!cancelled) setLocalItems(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const runSearch = useCallback(async () => {
    const q = query.trim();
    if (q.length < 2) return;
    setLoading(true);
    try {
      if (searchType === 'anime') {
        const res = await AnimeAPI.search(q);
        const mapped: ForumLinkedMedia[] = (res?.result || []).slice(0, 20).map(item => ({
          media_key: normalizeMediaKey('anime', item.animeUrl || item.title),
          type: 'anime',
          title: item.title,
          poster_url: item.thumbnailUrl || null,
          link: item.animeUrl,
        }));
        setSearchItems(mapped);
      } else if (searchType === 'film') {
        const res = await FilmAPI.search(q, 0);
        const mapped: ForumLinkedMedia[] = (res?.items || []).slice(0, 20).map(item => ({
          media_key: normalizeMediaKey('film', `${item.source || 'lk21'}:${item.id}`),
          type: 'film',
          title: item.title,
          poster_url: item.poster || null,
          link: `film://${item.id}`,
          source: item.source,
          film_item: {
            id: item.id,
            title: item.title,
            poster: item.poster,
            type: item.type,
            source: item.source,
            subjectType: item.subjectType,
            releaseDate: item.releaseDate,
            rating: item.rating,
            description: item.description,
          },
        }));
        setSearchItems(mapped);
      } else {
        const res = await comicsSearch(q);
        const mapped: ForumLinkedMedia[] = (res || []).slice(0, 20).map(item => ({
          media_key: normalizeMediaKey('comics', item.detailUrl || item.title),
          type: 'comics',
          title: item.title,
          poster_url: item.thumbnailUrl || null,
          link: item.detailUrl,
          source: item.source,
        }));
        setSearchItems(mapped);
      }
    } catch {
      setSearchItems([]);
    } finally {
      setLoading(false);
    }
  }, [query, searchType]);

  const activeData = mode === 'local' ? localItems : searchItems;

  return (
    <Sheet visible={visible} onClose={onClose} title={t('forumFeed.mediaPickerTitle')}>
      <SegmentedControl
        items={[
          { key: 'local', label: t('forumFeed.mediaPickerRecent') },
          { key: 'search', label: t('forumFeed.mediaPickerSearch') },
        ]}
        value={mode}
        onChange={key => setMode(key as 'local' | 'search')}
        scrollable={false}
      />

      {mode === 'search' ? (
        <View style={{ marginTop: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.sm }}>
            {(['anime', 'film', 'comics'] as ForumMediaType[]).map(kind => (
              <Chip
                key={kind}
                label={
                  kind === 'anime'
                    ? t('forumFeed.mediaTypeAnime')
                    : kind === 'film'
                      ? t('forumFeed.mediaTypeFilm')
                      : t('forumFeed.mediaTypeComics')
                }
                active={searchType === kind}
                onPress={() => {
                  setSearchType(kind);
                  setSearchItems([]);
                }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <SearchField
                value={query}
                onChangeText={setQuery}
                onSubmit={runSearch}
                onClear={() => {
                  setQuery('');
                  setSearchItems([]);
                }}
                placeholder={t('forumFeed.mediaPickerSearchPlaceholder')}
              />
            </View>
            <Button title={t('common.search')} size="sm" onPress={runSearch} />
          </View>
        </View>
      ) : null}

      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: spacing.xxl }}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={activeData}
          keyExtractor={item => item.media_key}
          style={{ marginTop: spacing.md }}
          contentContainerStyle={{ paddingBottom: spacing.lg, gap: 8 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              icon="movie-filter-outline"
              title={t('forumFeed.mediaPickerTitle')}
              message={
                mode === 'local'
                  ? t('forumFeed.mediaPickerEmptyLocal')
                  : t('forumFeed.mediaPickerEmptySearch')
              }
            />
          }
          renderItem={({ item }) => {
            const typeLabel =
              item.type === 'anime'
                ? t('forumFeed.mediaTypeAnime')
                : item.type === 'film'
                  ? t('forumFeed.mediaTypeFilm')
                  : t('forumFeed.mediaTypeComics');
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.title}
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 10,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface2,
                  opacity: pressed ? 0.78 : 1,
                })}>
                {item.poster_url ? (
                  <ForumImage
                    uri={item.poster_url}
                    style={{ width: 46, height: 64, borderRadius: radius.sm }}
                  />
                ) : (
                  <View
                    style={{
                      width: 46,
                      height: 64,
                      borderRadius: radius.sm,
                      backgroundColor: colors.surface3,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MDIcon name="movie-outline" size={18} color={colors.textMuted} />
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="bodyMedium" numberOfLines={2}>
                    {item.title}
                  </AppText>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 4,
                    }}>
                    <Badge label={typeLabel} variant="accent" />
                    {item.episode_label ? (
                      <AppText
                        variant="caption"
                        color="secondary"
                        numberOfLines={1}
                        style={{ flex: 1 }}>
                        {item.episode_label}
                      </AppText>
                    ) : null}
                  </View>
                </View>
                <MDIcon name="plus-circle-outline" size={22} color={colors.accentText} />
              </Pressable>
            );
          }}
        />
      )}
    </Sheet>
  );
}

export default memo(ForumMediaPickerModal);
