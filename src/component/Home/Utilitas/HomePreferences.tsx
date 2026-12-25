import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { memo, useCallback } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { useLanguage } from '../../../misc/LanguageContext';
import { UtilsStackNavigator } from '../../../types/navigation';
import { DatabaseManager, useModifiedKeyValueIfFocused } from '../../../utils/DatabaseManager';
import { AppText, ListRow, Surface, useTheme } from '../../../ui';

type Props = NativeStackScreenProps<UtilsStackNavigator, 'HomePreferences'>;

function HomePreferences(_props: Props) {
  const { t } = useLanguage();
  const { colors, spacing } = useTheme();

  const showAnime = useModifiedKeyValueIfFocused('homeShowAnime', res => res !== 'false', true);
  const showComics = useModifiedKeyValueIfFocused('homeShowComics', res => res !== 'false', true);
  const showFilms = useModifiedKeyValueIfFocused('homeShowFilms', res => res !== 'false', true);

  const toggleHandler = useCallback((key: string, currentValue: boolean) => {
    DatabaseManager.set(key, String(!currentValue));
  }, []);

  const switchEl = (value: boolean, key: string) => (
    <Switch
      value={value}
      onValueChange={() => toggleHandler(key, value)}
      trackColor={{ false: colors.surface3, true: colors.accent }}
      thumbColor="#FFFFFF"
    />
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <View
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.lg,
          paddingBottom: spacing.xxl,
        }}>
        <AppText variant="overline" color="muted" style={{ marginBottom: spacing.sm }}>
          {t('homePrefs.header')}
        </AppText>
        <Surface radius="lg" style={{ overflow: 'hidden' }}>
          <ListRow
            icon="television-play"
            title={t('homePrefs.showAnime')}
            description={t('homePrefs.showAnimeDesc')}
            trailing={switchEl(showAnime, 'homeShowAnime')}
            style={{ borderBottomWidth: 0 }}
          />
          <View style={{ height: 8 }} />
          <ListRow
            icon="book-open-page-variant-outline"
            title={t('homePrefs.showComics')}
            description={t('homePrefs.showComicsDesc')}
            trailing={switchEl(showComics, 'homeShowComics')}
            style={{ borderBottomWidth: 0 }}
          />
          <View style={{ height: 8 }} />
          <ListRow
            icon="movie-open-outline"
            title={t('homePrefs.showFilms')}
            description={t('homePrefs.showFilmsDesc')}
            trailing={switchEl(showFilms, 'homeShowFilms')}
            style={{ borderBottomWidth: 0 }}
          />
        </Surface>
      </View>
    </ScrollView>
  );
}

export default memo(HomePreferences);
