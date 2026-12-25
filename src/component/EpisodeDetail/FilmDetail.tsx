import Icon from '@react-native-vector-icons/fontawesome';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackNavigator } from '../../types/navigation';
import { FilmSearchItem, FilmSeason } from '../../types/film';
import { FilmAPI } from '../../utils/FilmAPI';
import { hasIndonesian, getLanguageOptions } from '../../utils/scrapers/lk21';
import controlWatchLater from '../../utils/watchLaterControl';
import { DatabaseManager } from '../../utils/DatabaseManager';
import cleanSynopsis from '../../utils/cleanSynopsis';
import { tSync, useLanguage } from '../../misc/LanguageContext';
import { normalizeMediaKey } from '../../types/forum';
import MediaForumSection from '../Forum/MediaForumSection';
import { ActionRow, Chip, SectionHeader, useTheme } from '../../ui';
import { invalidateRequestCache } from '../../utils/requestCache';

type Props = NativeStackScreenProps<RootStackNavigator, 'FilmDetail'>;

function FilmDetail(props: Props) {
  const { data } = props.route.params;
  const { t } = useLanguage();
  const { colors, spacing, type, weight } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTV = data.subjectType == 2 || data.type === 'TV' || data.type === 'Series';

  const [inWatchLater, setInWatchLater] = useState(false);
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);

  useEffect(() => {
    const checkWatchLater = async () => {
      try {
        const itemData = props.route.params.data as FilmSearchItem;
        const wlStr = await DatabaseManager.get('watchLater');
        if (wlStr) {
          const wl: any[] = (() => {
            try {
              return JSON.parse(wlStr);
            } catch {
              return [];
            }
          })();
          const found = Array.isArray(wl) && wl.some(item => item.link?.includes(itemData.id));
          setInWatchLater(found);
        }
      } catch {}
    };
    checkWatchLater();
  }, [data.id, props.route.params.data]);

  const langOptions = useMemo(() => getLanguageOptions(data), [data]);
  const [selectedLang, setSelectedLang] = useState(() => {
    const id = langOptions.find(l => l.isIndonesian);
    return id || langOptions[0];
  });

  const [seasons, setSeasons] = useState<FilmSeason[] | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<FilmSeason | null>(null);
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const [loadingSeasons, setLoadingSeasons] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [description, setDescription] = useState(data.description || '');

  useEffect(() => {
    if (!description) {
      let cancelled = false;
      const detailPath = selectedLang?.detailPath || data.id;
      FilmAPI.getFilmDetails(data.source || 'lk21', data.id, detailPath)
        .then(res => {
          if (!cancelled && res?.description) {
            setDescription(res.description);
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [data.id, data.source, selectedLang, description]);

  useEffect(() => {
    if (!isTV) return;
    let cancelled = false;
    (async () => {
      setLoadingSeasons(true);
      try {
        const detailPath = selectedLang?.detailPath || data.id;
        if (isTV) {
          const res = await FilmAPI.getSeasonInfo(data.source || 'lk21', data.id, detailPath);
          if (!cancelled) {
            setSeasons(res);
            if (res.length > 0) {
              setSelectedSeason(res[0]);
              setSelectedEpisode(1);
            }
          }
        }
      } catch {
        if (!cancelled) setSeasons([]);
      } finally {
        if (!cancelled) setLoadingSeasons(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [data.id, selectedLang, isTV, data.source]);

  const handleRefreshSeasons = useCallback(async () => {
    setLoadingSeasons(true);
    try {
      invalidateRequestCache('film:season:');
      const detailPath = selectedLang?.detailPath || data.id;
      const result = await FilmAPI.getSeasonInfo(data.source || 'lk21', data.id, detailPath);
      setSeasons(result);
      if (result.length > 0) {
        setSelectedSeason(result[0]);
        setSelectedEpisode(1);
      }
    } catch {}
    setLoadingSeasons(false);
  }, [data.id, data.source, selectedLang]);

  useEffect(() => {
    setSelectedEpisode(1);
  }, [selectedSeason]);

  const genres = useMemo(() => {
    return data.genres
      ? data.genres
      : data.genre
        ? data.genre
            .split(',')
            .map((g: string) => g.trim())
            .filter(Boolean)
        : [];
  }, [data.genres, data.genre]);

  const handleToggleWatchLater = useCallback(() => {
    if (inWatchLater) {
      const wlStr = DatabaseManager.getSync('watchLater');
      if (wlStr) {
        let wl: any[] = [];
        try {
          wl = JSON.parse(wlStr);
        } catch {
          wl = [];
        }
        const idx = Array.isArray(wl) ? wl.findIndex(item => item.link?.includes(data.id)) : -1;
        if (idx >= 0) {
          controlWatchLater('delete', idx);
          setInWatchLater(false);
          ToastAndroid.show(tSync('detail.removedWatchLater'), ToastAndroid.SHORT);
        }
      }
    } else {
      controlWatchLater('add', {
        link: `film://${data.id}/${data.id || ''}`,
        title: data.title,
        rating: String(data.imdbRatingValue || ''),
        releaseYear: data.releaseDate?.slice(0, 4) || '',
        thumbnailUrl: data.poster || '',
        date: Date.now(),
        genre: genres,
        isMovie: !isTV,
      });
      setInWatchLater(true);
      ToastAndroid.show(tSync('detail.addedWatchLater'), ToastAndroid.SHORT);
    }
  }, [data, genres, inWatchLater, isTV]);

  const handlePlay = useCallback(async () => {
    setIsLoading(true);
    const s = selectedSeason?.se ?? 1;
    const e = selectedEpisode;
    try {
      const detailPath = selectedLang?.detailPath || data.id;

      let streams = await FilmAPI.getPlayStreams(
        data.source || 'lk21',
        data.id,
        detailPath,
        isTV ? s : undefined,
        isTV ? e : undefined,
      );

      if (!streams || streams.length === 0) {
        if (!langOptions || langOptions.length === 1) {
          ToastAndroid.show(tSync('detail.noEpisodeVideo'), ToastAndroid.LONG);
          setIsLoading(false);
          return;
        }
        for (const opt of langOptions) {
          if (opt.detailPath === detailPath) continue;
          try {
            const alt = await FilmAPI.getPlayStreams(
              data.source || 'lk21',
              data.id,
              opt.detailPath,
              isTV ? s : undefined,
              isTV ? e : undefined,
            );
            if (alt && alt.length > 0) {
              streams = alt;
              setSelectedLang(opt);
              break;
            }
          } catch {}
        }
      }

      if (!streams || streams.length === 0) {
        ToastAndroid.show(tSync('detail.noEpisodeVideo'), ToastAndroid.LONG);
        setIsLoading(false);
        return;
      }

      props.navigation.navigate('FilmPlayer', {
        streams,
        title: isTV ? `${data.title} S${s}E${e}` : data.title,
        subjectId: data.id,
        detailPath,
        type: isTV ? 'tv' : 'movie',
        season: isTV ? s : undefined,
        episode: isTV ? e : undefined,
        seasons: isTV ? seasons || undefined : undefined,
        poster: data.poster || data.cover,
        language: selectedLang?.label,
        source: data.source || 'lk21',
        description: description ? cleanSynopsis(description) : '',
      });
    } catch (e: any) {
      ToastAndroid.show(e.message || tSync('detail.failedLoadVideo'), ToastAndroid.LONG);
    } finally {
      setIsLoading(false);
    }
  }, [
    data,
    selectedSeason,
    selectedEpisode,
    isTV,
    props.navigation,
    selectedLang,
    seasons,
    langOptions,
    description,
  ]);

  const cleanedDescription = useMemo(() => {
    return cleanSynopsis(description);
  }, [description]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
        heroImage: {
          width,
          height: 210,
          backgroundColor: colors.surface2,
        },
        headerRow: {
          flexDirection: 'row',
          paddingHorizontal: spacing.lg,
          marginTop: -62,
          gap: spacing.md,
          alignItems: 'flex-end',
        },
        poster: {
          width: 96,
          height: 142,
          borderRadius: 8,
          borderWidth: 2,
          borderColor: colors.canvas,
          backgroundColor: colors.surface2,
        },
        headerInfo: { flex: 1, paddingBottom: 2 },
        backBtn: {
          position: 'absolute',
          top: insets.top + 8,
          left: 12,
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: 'rgba(0,0,0,0.58)',
          alignItems: 'center',
          justifyContent: 'center',
        },
        heroOverlay: { position: 'absolute', left: 16, right: 16, bottom: 14 },
        heroTitle: {
          fontSize: 21,
          lineHeight: 25,
          fontWeight: weight.heavy,
          letterSpacing: -0.4,
          color: colors.textPrimary,
        },
        heroMetaRow: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          marginTop: 6,
        },
        heroMetaText: { fontSize: 12, lineHeight: 16, color: colors.textSecondary },
        heroMetaDot: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
        content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
        title: {
          fontSize: type.title1.fontSize,
          lineHeight: type.title1.lineHeight,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        metaRow: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          marginTop: 6,
        },
        metaText: {
          fontSize: type.meta.fontSize,
          color: colors.textSecondary,
        },
        metaDot: { fontSize: type.meta.fontSize, color: colors.textMuted },
        chipsRow: {
          flexDirection: 'row',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
        },
        synopsisSection: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
        synopsisText: {
          fontSize: type.body.fontSize,
          lineHeight: type.body.lineHeight,
          color: colors.textSecondary,
        },
        moreBtn: {
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 6,
        },
        moreText: {
          color: colors.accent,
          fontSize: type.meta.fontSize,
          fontWeight: weight.medium,
        },
        sectionBlock: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
        infoGrid: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          marginTop: spacing.sm,
        },
        infoCard: {
          width: '48%',
          flexGrow: 1,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: 10,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        },
        infoLabel: {
          fontSize: 10.5,
          color: colors.textMuted,
          textTransform: 'uppercase',
          letterSpacing: 0.4,
          marginBottom: 3,
        },
        infoValue: {
          fontSize: type.body.fontSize,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        episodesHeaderRow: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.lg,
          marginTop: spacing.xl,
        },
        sectionTitle: {
          fontSize: type.section.fontSize,
          fontWeight: weight.medium,
          color: colors.textPrimary,
        },
        refreshBtn: { padding: 4 },
        seasonsRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
        loadingBox: { paddingVertical: 16, alignItems: 'center' },
        emptyText: {
          color: colors.textSecondary,
          fontSize: type.meta.fontSize,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
        },
        episodesWrap: { paddingHorizontal: spacing.lg, marginTop: spacing.sm },
        selectedEpText: {
          paddingHorizontal: spacing.lg,
          marginTop: spacing.md,
          marginBottom: 4,
          fontSize: type.meta.fontSize,
          color: colors.textSecondary,
        },
      }),
    [colors, spacing, type, weight, width, insets.top],
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      showsVerticalScrollIndicator={false}>
      <View>
        <View>
          <Image
            source={{ uri: data.cover || data.poster }}
            style={styles.heroImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
          />
          <LinearGradient
            colors={['rgba(5,6,8,0.2)', 'rgba(5,6,8,0.72)', colors.canvas]}
            locations={[0, 0.6, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => props.navigation.goBack()}
            style={styles.backBtn}>
            <Icon name="arrow-left" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <View style={styles.headerRow}>
          <Image
            source={{ uri: data.poster || data.cover }}
            style={styles.poster}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={120}
          />
          <View style={styles.headerInfo}>
            <Text style={styles.heroTitle} numberOfLines={3}>
              {data.title}
            </Text>
            <View style={styles.heroMetaRow}>
              <Text style={styles.heroMetaText}>
                {isTV ? t('detail.tvSeriesBadge') : t('detail.movieBadge')}
              </Text>
              {data.imdbRatingValue ? (
                <>
                  <Text style={styles.heroMetaDot}>·</Text>
                  <Text style={styles.heroMetaText}>
                    <Icon name="star" size={11} color="#F5C518" /> {data.imdbRatingValue}
                  </Text>
                </>
              ) : null}
              {hasIndonesian(data) ? (
                <>
                  <Text style={styles.heroMetaDot}>·</Text>
                  <Text style={styles.heroMetaText}>Sub Indo</Text>
                </>
              ) : null}
              {data.releaseDate ? (
                <>
                  <Text style={styles.heroMetaDot}>·</Text>
                  <Text style={styles.heroMetaText}>{data.releaseDate.slice(0, 4)}</Text>
                </>
              ) : null}
            </View>
          </View>
        </View>
      </View>

      <ActionRow
        actions={[
          {
            key: 'play',
            primary: true,
            icon: 'play',
            label: isLoading
              ? t('common.loading')
              : isTV
                ? t('detail.watchSeriesEp', {
                    season: selectedSeason?.se ?? 1,
                    ep: selectedEpisode,
                  })
                : t('detail.watchNow'),
            active: true,
            onPress: isLoading ? undefined : handlePlay,
          },
          {
            key: 'save',
            icon: inWatchLater ? 'bookmark' : 'bookmark-outline',
            label: inWatchLater ? t('detail.savedBtn') : t('detail.laterBtn'),
            active: inWatchLater,
            onPress: handleToggleWatchLater,
          },
        ]}
      />

      {isLoading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      ) : null}

      <SectionHeader title={t('detail.infoTitle')} />
      <View style={styles.infoGrid}>
        {[
          {
            key: 'type',
            label: t('detail.infoType'),
            value: isTV ? t('detail.tvSeriesBadge') : t('detail.movieBadge'),
          },
          data.releaseDate || data.year
            ? {
                key: 'year',
                label: t('detail.infoYear'),
                value: String(data.releaseDate || data.year).slice(0, 4),
              }
            : null,
          data.imdbRatingValue || data.rating
            ? {
                key: 'rating',
                label: t('detail.infoRating'),
                value: `★ ${data.imdbRatingValue ?? data.rating}`,
              }
            : null,
          data.quality
            ? { key: 'quality', label: t('detail.infoQuality'), value: data.quality }
            : null,
          data.countryName
            ? { key: 'country', label: t('detail.infoCountry'), value: data.countryName }
            : null,
          data.status ? { key: 'status', label: t('detail.infoStatus'), value: data.status } : null,
          hasIndonesian(data)
            ? { key: 'audio', label: t('detail.infoAudio'), value: 'Sub Indo' }
            : null,
        ]
          .filter((x): x is { key: string; label: string; value: string } => Boolean(x))
          .map(item => (
            <View
              key={item.key}
              style={[
                styles.infoCard,
                { backgroundColor: colors.surface1, borderColor: colors.hairline },
              ]}>
              <Text style={styles.infoLabel}>{item.label}</Text>
              <Text style={styles.infoValue} numberOfLines={2}>
                {item.value}
              </Text>
            </View>
          ))}
      </View>

      {genres.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}>
          {genres.map((g: string) => (
            <Chip key={g} label={g} />
          ))}
        </ScrollView>
      )}

      {langOptions.length > 1 && (
        <>
          <SectionHeader title={t('detail.languageOptions')} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: spacing.lg }}>
            {langOptions.map(lang => {
              const active = selectedLang?.detailPath === lang.detailPath;
              return (
                <Chip
                  key={lang.detailPath}
                  label={lang.isIndonesian ? t('detail.indonesianLang') : lang.label}
                  active={active}
                  onPress={() => setSelectedLang(lang)}
                />
              );
            })}
          </ScrollView>
        </>
      )}

      <View style={styles.synopsisSection}>
        <Text style={styles.sectionTitle}>{t('detail.synopsis')}</Text>
        <Text
          style={[styles.synopsisText, { marginTop: spacing.sm }]}
          numberOfLines={showFullSynopsis ? undefined : 3}>
          {cleanedDescription}
        </Text>
        {cleanedDescription.length > 130 && (
          <TouchableOpacity
            onPress={() => setShowFullSynopsis(!showFullSynopsis)}
            style={styles.moreBtn}
            activeOpacity={0.7}>
            <Text style={styles.moreText}>
              {showFullSynopsis ? t('detail.showLess') : t('detail.showMore')}
            </Text>
            <Icon
              name={showFullSynopsis ? 'angle-up' : 'angle-down'}
              size={14}
              color={colors.accent}
              style={{ marginLeft: 4 }}
            />
          </TouchableOpacity>
        )}
      </View>

      {isTV && (
        <>
          <View style={styles.episodesHeaderRow}>
            <Text style={styles.sectionTitle}>{t('detail.seasonEpisodeHeader')}</Text>
            <TouchableOpacity
              onPress={handleRefreshSeasons}
              disabled={loadingSeasons}
              style={styles.refreshBtn}>
              <Icon name="refresh" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loadingSeasons ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : !seasons || seasons.length === 0 ? (
            <Text style={styles.emptyText}>{t('detail.loadingEpsFailed')}</Text>
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.seasonsRow}>
                {seasons.map(s => {
                  const active = selectedSeason?.se === s.se;
                  return (
                    <Chip
                      key={s.se}
                      label={t('detail.seasonLabel', { season: s.se ?? s.seasonNumber ?? 1 })}
                      active={active}
                      onPress={() => setSelectedSeason(s)}
                    />
                  );
                })}
              </ScrollView>

              <Text style={styles.selectedEpText}>
                {t('detail.selectedEpisode', { ep: selectedEpisode })}
                {'  ·  '}
                {selectedSeason?.maxEp ?? 1} Episode
              </Text>
              <View style={styles.episodesWrap}>
                <EpisodeGrid
                  maxEp={selectedSeason?.maxEp ?? 1}
                  selectedEp={selectedEpisode}
                  onSelect={setSelectedEpisode}
                />
              </View>
            </>
          )}
        </>
      )}

      <MediaForumSection
        navigation={props.navigation}
        defaultCategory="film"
        linkedMedia={{
          media_key: normalizeMediaKey('film', `${data.source || 'lk21'}:${data.id}`),
          type: 'film',
          title: data.title,
          poster_url: data.poster || data.cover || null,
          link: `film://${data.id}`,
          source: data.source || 'lk21',
          film_item: {
            id: data.id,
            title: data.title,
            poster: data.poster || data.cover || '',
            type: data.type,
            source: data.source || 'lk21',
            subjectType: data.subjectType,
            releaseDate: data.releaseDate,
            rating: data.imdbRatingValue != null ? String(data.imdbRatingValue) : undefined,
            description,
          },
        }}
      />
    </ScrollView>
  );
}

const EpisodeGrid = memo(
  ({
    maxEp,
    selectedEp,
    onSelect,
  }: {
    maxEp: number;
    selectedEp: number;
    onSelect: (ep: number) => void;
  }) => {
    const { colors, radius, type } = useTheme();
    const { width: screenWidth } = useWindowDimensions();
    const cols = screenWidth < 380 ? 5 : screenWidth < 520 ? 6 : screenWidth < 768 ? 7 : 9;
    const gap = 8;
    const padding = 32;
    const boxSize = Math.floor((screenWidth - padding - (cols - 1) * gap) / cols);

    const data = useMemo(() => {
      const arr: number[] = [];
      for (let i = 1; i <= maxEp; i++) arr.push(i);
      return arr;
    }, [maxEp]);

    const renderItem = useCallback(
      ({ item }: { item: number }) => {
        const active = item === selectedEp;
        return (
          <TouchableOpacity
            onPress={() => onSelect(item)}
            activeOpacity={0.75}
            style={{
              width: boxSize,
              height: boxSize,
              borderRadius: radius.sm,
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: active ? colors.accent : colors.surface2,
              borderWidth: active ? 0 : StyleSheet.hairlineWidth,
              borderColor: colors.hairline,
            }}>
            <Text
              style={{
                fontSize: type.bodyMedium.fontSize,
                fontWeight: active ? '700' : '600',
                color: active ? colors.onAccent : colors.textPrimary,
              }}>
              {item}
            </Text>
          </TouchableOpacity>
        );
      },
      [selectedEp, onSelect, boxSize, colors, radius, type],
    );

    return (
      <FlatList
        data={data}
        numColumns={cols}
        key={cols}
        renderItem={renderItem}
        keyExtractor={item => String(item)}
        columnWrapperStyle={{ gap }}
        scrollEnabled={false}
        removeClippedSubviews={true}
      />
    );
  },
);

export default memo(FilmDetail);
