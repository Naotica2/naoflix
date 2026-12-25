import MDIcon from '@react-native-vector-icons/material-design-icons';
import * as DocumentPicker from 'expo-document-picker';
import React, { memo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, ToastAndroid, View } from 'react-native';
import { tSync, useLanguage } from '../../../misc/LanguageContext';
import ImageLoading from '../../misc/ImageLoading';
import {
  AppText,
  Badge,
  Button,
  Chip,
  EmptyState,
  SectionHeader,
  Surface,
  useTheme,
} from '../../../ui';

interface TagConfidence {
  label: string;
  confidence: number;
}

interface FruatreFinderResult {
  status: boolean;
  creator: string;
  error?: string;
  result?: {
    prompt: string;
    rating: TagConfidence[];
    character: {
      name: string;
      list: TagConfidence[];
    };
    tags: {
      name: string;
      list: TagConfidence[];
    };
  };
}

function SearchAnimeByImage() {
  const { t } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const [searchResult, setSearchResult] = useState<FruatreFinderResult | null>(null);
  const [choosenImage, setChoosenImage] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);

  const handlePickImage = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*'],
        copyToCacheDirectory: false,
      });

      if (result.canceled) return;

      const uri = result.assets?.[0].uri;
      setChoosenImage(uri);
      setIsLoading(true);
      setSearchResult(null);

      const formData = new FormData();
      formData.append('file', {
        uri,
        name: 'image.png',
        type: 'image/png',
      } as any);

      const response = await fetch('https://api.fruatre.my.id/api/anime/anime-finder', {
        method: 'POST',
        body: formData,
      });

      const json = await response.json();
      if (!json.status) {
        ToastAndroid.show(json.error || tSync('common.error'), ToastAndroid.SHORT);
      }
      setSearchResult(json);
    } catch {
      ToastAndroid.show(tSync('utils.imgSearchServerError'), ToastAndroid.SHORT);
    } finally {
      setIsLoading(false);
    }
  };

  const highestRating = searchResult?.result?.rating
    ? [...searchResult.result.rating].sort((a, b) => b.confidence - a.confidence)[0]
    : undefined;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
        paddingBottom: spacing.xxxl,
      }}
      showsVerticalScrollIndicator={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('utils.imgSearchPick')}
        onPress={handlePickImage}
        style={({ pressed }) => ({
          borderRadius: radius.lg,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.hairline,
          backgroundColor: colors.surface2,
          padding: 18,
          alignItems: 'center',
          opacity: pressed ? 0.8 : 1,
        })}>
        <MDIcon name="image-plus" size={32} color={colors.accentText} />
        <AppText variant="bodyMedium" style={{ marginTop: 6 }}>
          {t('utils.imgSearchPick')}
        </AppText>
        <AppText variant="meta" color="secondary" style={{ marginTop: 2, textAlign: 'center' }}>
          {t('utils.imgSearchSub')}
        </AppText>
      </Pressable>

      <View
        style={{
          width: '100%',
          height: 180,
          backgroundColor: colors.surface1,
          borderRadius: radius.md,
          marginTop: spacing.md,
          marginBottom: spacing.md,
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: colors.hairline,
        }}>
        {choosenImage ? (
          <ImageLoading
            source={{ uri: choosenImage }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
          />
        ) : (
          <View style={{ alignItems: 'center', padding: 20 }}>
            <MDIcon name="image-outline" size={44} color={colors.textMuted} />
            <AppText
              variant="meta"
              color="secondary"
              style={{ marginTop: 10, textAlign: 'center' }}>
              {t('utils.imgSearchPlaceholder')}
            </AppText>
          </View>
        )}
      </View>

      {isLoading ? (
        <View style={{ alignItems: 'center', paddingVertical: spacing.xxl }}>
          <ActivityIndicator size="large" color={colors.accent} />
          <AppText variant="body" color="secondary" style={{ marginTop: spacing.md }}>
            {t('utils.imgSearchAnalyzing')}
          </AppText>
        </View>
      ) : null}

      {searchResult?.result && !isLoading ? (
        <View>
          <View style={{ marginTop: spacing.sm }}>
            <AppText variant="overline" color="muted">
              {t('utils.imgSearchChars')}
            </AppText>
            <Surface radius="lg" style={{ padding: spacing.md, marginTop: spacing.sm }}>
              {searchResult.result!.character?.list?.length > 0 ? (
                searchResult.result!.character.list.slice(0, 5).map((char, i) => (
                  <View
                    key={i}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 6,
                    }}>
                    <AppText variant="bodyMedium" style={{ flex: 1 }}>
                      {char.label}
                    </AppText>
                    <Badge label={`${(char.confidence * 100).toFixed(1)}%`} variant="accent" />
                  </View>
                ))
              ) : (
                <AppText variant="meta" color="muted">
                  {t('utils.imgSearchNoChars')}
                </AppText>
              )}
            </Surface>
          </View>

          <SectionHeader title={t('utils.imgSearchRating')} style={{ marginTop: spacing.xl }} />
          <Surface
            radius="lg"
            style={{
              padding: spacing.md,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <AppText variant="bodyMedium" style={{ flex: 1 }}>
              {highestRating?.label || t('common.unknown')}
            </AppText>
            <Badge
              label={`${((highestRating?.confidence || 0) * 100).toFixed(1)}%`}
              variant={highestRating?.label === 'explicit' ? 'danger' : 'accent'}
            />
          </Surface>

          <SectionHeader title={t('utils.imgSearchTags')} style={{ marginTop: spacing.xl }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {searchResult.result!.tags?.list?.slice(0, 15).map((tag: TagConfidence, i: number) => (
              <Chip key={i} label={tag.label} />
            ))}
          </View>
        </View>
      ) : null}

      {!isLoading && !searchResult?.result && !choosenImage ? (
        <EmptyState
          icon="image-search-outline"
          title={t('utils.imgSearchPick')}
          message={t('utils.imgSearchPlaceholder')}
        />
      ) : null}

      {choosenImage && !isLoading && searchResult && !searchResult.result ? (
        <View style={{ alignItems: 'center', marginTop: spacing.lg }}>
          <Button title={t('utils.imgSearchPick')} onPress={handlePickImage} />
        </View>
      ) : null}
    </ScrollView>
  );
}

export default memo(SearchAnimeByImage);
