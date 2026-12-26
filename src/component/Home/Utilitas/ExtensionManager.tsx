import React, { useEffect, useState } from 'react';
import { View, ToastAndroid, ScrollView, Switch } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { DatabaseManager } from '../../../utils/DatabaseManager';
import { invalidateSourceCache } from '../../../utils/sourcePreferences';
import { setWebViewOpen } from '../../../utils/CFBypass';
import DialogManager from '../../../utils/dialogManager';
import { tSync, TranslationKey, useLanguage } from '../../../misc/LanguageContext';
import { AppText, Badge, Surface, useTheme } from '../../../ui';

interface SourceConfig {
  id: string;
  name: string;
  type: 'Anime' | 'Comics' | 'Movies';
  language: string;
  descKey: TranslationKey;
  isDefault: boolean;
  isActive: boolean;
}

const INITIAL_SOURCES: SourceConfig[] = [
  {
    id: 'komiku',
    name: 'Komiku',
    type: 'Comics',
    language: 'ID',
    descKey: 'utils.extDescKomiku',
    isDefault: true,
    isActive: true,
  },
  {
    id: 'mynimeku',
    name: 'MyNimeku',
    type: 'Comics',
    language: 'ID',
    descKey: 'utils.extDescMynimeku',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'bacakomik',
    name: 'Bacakomik',
    type: 'Comics',
    language: 'ID',
    descKey: 'utils.extDescBacakomik',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'shinigami',
    name: 'Shinigami',
    type: 'Comics',
    language: 'ID',
    descKey: 'utils.extDescShinigami',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'komikindo',
    name: 'Komikindo',
    type: 'Comics',
    language: 'ID',
    descKey: 'utils.extDescKomikindo',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'luvyaa',
    name: 'Luvyaa (NSFW)',
    type: 'Comics',
    language: 'ID',
    descKey: 'utils.extDescLuvyaa',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'komikcast',
    name: 'Komikcast',
    type: 'Comics',
    language: 'ID',
    descKey: 'utils.extDescKomikcast',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'otakudesu',
    name: 'OtakuDesu',
    type: 'Anime',
    language: 'ID',
    descKey: 'utils.extDescOtakudesu',
    isDefault: true,
    isActive: true,
  },
  {
    id: 'nimegami',
    name: 'Nimegami',
    type: 'Anime',
    language: 'ID',
    descKey: 'utils.extDescNimegami',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'animelovers',
    name: 'Anime Lovers v3',
    type: 'Anime',
    language: 'ID',
    descKey: 'utils.extDescAnimelovers',
    isDefault: false,
    isActive: false,
  },
  {
    id: 'lk21',
    name: 'LK21',
    type: 'Movies',
    language: 'ID / EN',
    descKey: 'utils.extDescLk21',
    isDefault: true,
    isActive: true,
  },
];

function ExtensionManager() {
  const { colors, spacing } = useTheme();
  const { t } = useLanguage();
  const [sources, setSources] = useState<SourceConfig[]>(INITIAL_SOURCES);
  const [luvyaaHideAdult, setLuvyaaHideAdult] = useState(false);

  useEffect(() => {
    DatabaseManager.get('luvyaa_hide_adult' as any).then(val => {
      setLuvyaaHideAdult(val === 'true');
    });

    DatabaseManager.get('extensionPreferences').then(savedStr => {
      if (savedStr) {
        try {
          const savedPrefs: Partial<SourceConfig>[] = JSON.parse(savedStr);
          const merged = INITIAL_SOURCES.map(initial => {
            const saved = savedPrefs.find(
              s => s.id === initial.id || (initial.id === 'komikcast' && s.id === 'voratoon'),
            );
            if (saved) {
              return { ...initial, isActive: saved.isActive ?? initial.isActive };
            }
            return initial;
          });
          const enforceSingleActive = (type: SourceConfig['type'], fallbackId: string) => {
            const activeForType = merged.filter(s => s.type === type && s.isActive);
            if (activeForType.length > 1) {
              let kept = false;
              merged.forEach(s => {
                if (s.type === type && s.isActive) {
                  if (kept) s.isActive = false;
                  else kept = true;
                }
              });
            }
            if (!merged.some(s => s.type === type && s.isActive)) {
              const fallbackIdx = merged.findIndex(s => s.id === fallbackId);
              if (fallbackIdx >= 0)
                merged[fallbackIdx] = { ...merged[fallbackIdx], isActive: true };
            }
          };

          enforceSingleActive('Comics', 'komiku');
          enforceSingleActive('Movies', 'lk21');
          enforceSingleActive('Anime', 'otakudesu');
          setSources(merged);
        } catch (e) {
          console.error('Failed to parse saved preferences', e);
        }
      }
    });
  }, []);

  const savePreferences = async (updatedSources: SourceConfig[]) => {
    setSources(updatedSources);
    const toSave = updatedSources.map(s => ({ id: s.id, isActive: s.isActive }));
    await DatabaseManager.set('extensionPreferences', JSON.stringify(toSave));
    invalidateSourceCache();
  };

  const toggleSource = (id: string) => {
    const targetSource = sources.find(s => s.id === id);
    if (!targetSource) return;

    const newActive = !targetSource.isActive;

    if (!newActive) {
      const sameTypeActive = sources.filter(
        s => s.type === targetSource.type && s.id !== id && s.isActive,
      );
      if (sameTypeActive.length === 0) {
        ToastAndroid.show(tSync('utils.extMinOneActive'), ToastAndroid.SHORT);
        return;
      }
    }

    const performToggle = () => {
      const updatedSources = sources.map(s => {
        if (s.id === id) {
          return { ...s, isActive: newActive };
        }
        if (newActive && s.type === targetSource.type) {
          return { ...s, isActive: false };
        }
        return s;
      });
      savePreferences(updatedSources);
    };

    if (id === 'luvyaa' && newActive) {
      DialogManager.alert(tSync('utils.extLuvyaaTitle'), tSync('utils.extLuvyaaDesc'), [
        { text: tSync('utils.extLuvyaaLater'), onPress: performToggle },
        {
          text: tSync('utils.extLuvyaaLoginNow'),
          onPress: () => {
            performToggle();
            setWebViewOpen.openWebViewCF(true, 'https://v6.luvyaa.co/login/', true);
          },
        },
      ]);
      return;
    }

    performToggle();
  };

  const toggleLuvyaaHideAdult = async () => {
    const nextVal = !luvyaaHideAdult;
    setLuvyaaHideAdult(nextVal);
    await DatabaseManager.set('luvyaa_hide_adult', String(nextVal));
    invalidateSourceCache();
    ToastAndroid.show(
      tSync(nextVal ? 'utils.extLuvyaaAdultHiddenToast' : 'utils.extLuvyaaAdultShownToast'),
      ToastAndroid.SHORT,
    );
  };

  const animeSources = sources.filter(s => s.type === 'Anime');
  const comicsSources = sources.filter(s => s.type === 'Comics');
  const moviesSources = sources.filter(s => s.type === 'Movies');

  const renderSwitch = (value: boolean, onValueChange: (v: boolean) => void) => (
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: colors.surface3, true: colors.accent }}
      thumbColor="#FFFFFF"
    />
  );

  const renderSource = (source: SourceConfig) => (
    <React.Fragment key={source.id}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 12,
          paddingHorizontal: spacing.lg,
          borderBottomWidth: 0.5,
          borderBottomColor: colors.hairline,
        }}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 6,
              marginBottom: 3,
            }}>
            <AppText variant="bodyMedium">{source.name}</AppText>
            <Badge label={source.language} />
            {source.isDefault ? (
              <Badge label={t('utils.extDefaultBadge')} variant="accent" />
            ) : null}
          </View>
          <AppText variant="meta" color="secondary">
            {t(source.descKey)}
          </AppText>
        </View>
        {renderSwitch(source.isActive, () => toggleSource(source.id))}
      </View>
      {source.id === 'luvyaa' ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginHorizontal: spacing.lg,
              marginBottom: spacing.sm,
              padding: spacing.md,
              borderRadius: 10,
              backgroundColor: colors.surface2,
            }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <AppText variant="bodyMedium">{t('utils.extLuvyaaHideAdultTitle')}</AppText>
              <AppText variant="meta" color="secondary" style={{ marginTop: 2 }}>
                {t('utils.extLuvyaaHideAdultDesc')}
              </AppText>
            </View>
            {renderSwitch(luvyaaHideAdult, toggleLuvyaaHideAdult)}
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginHorizontal: spacing.lg,
              marginBottom: spacing.md,
              padding: spacing.md,
              borderRadius: 10,
              backgroundColor: colors.surface2,
            }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <AppText variant="bodyMedium">{t('utils.extLuvyaaLoginTitle')}</AppText>
              <AppText variant="meta" color="secondary" style={{ marginTop: 2 }}>
                {t('utils.extLuvyaaLoginDesc')}
              </AppText>
            </View>
            <MDIcon
              name="login"
              size={22}
              color={colors.accentText}
              onPress={() =>
                setWebViewOpen.openWebViewCF(true, 'https://v6.luvyaa.co/login/', true)
              }
              style={{ padding: 8 }}
            />
          </View>
        </>
      ) : null}
    </React.Fragment>
  );

  const renderSection = (title: string, icon: string, list: SourceConfig[]) => (
    <View style={{ marginBottom: spacing.xxl }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          marginBottom: spacing.sm,
        }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <MDIcon name={icon as any} size={18} color={colors.accentText} />
        </View>
        <AppText variant="title2">{title}</AppText>
      </View>
      <Surface radius="lg" style={{ overflow: 'hidden' }}>
        {list.map(renderSource)}
      </Surface>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: spacing.xxxl,
        }}>
        <AppText variant="body" color="secondary" style={{ marginBottom: spacing.lg }}>
          {t('utils.extSubtitle')}
        </AppText>
        {renderSection(t('utils.extMoviesHeader'), 'movie-open-outline', moviesSources)}
        {renderSection(t('utils.extAnimeHeader'), 'television-play', animeSources)}
        {renderSection(t('utils.extComicsHeader'), 'book-open-page-variant-outline', comicsSources)}
      </ScrollView>
    </View>
  );
}

export default ExtensionManager;
