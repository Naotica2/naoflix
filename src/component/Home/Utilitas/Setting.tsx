import MDIcon from '@react-native-vector-icons/material-design-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Buffer } from 'buffer/';
import { reloadAppAsync } from 'expo';
import * as DocumentPicker from 'expo-document-picker';
import { AudioMixingMode } from 'expo-video';
import moment from 'moment';
import { memo, useCallback, useMemo, useState } from 'react';
import {
  Appearance,
  ColorSchemeName,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  View,
} from 'react-native';
import RNFetchBlob from 'react-native-blob-util';
import { ActivityIndicator, Modal, Portal } from 'react-native-paper';
import { useSharedValue } from 'react-native-reanimated';
import { createDocument } from 'react-native-saf-x';
import defaultDatabaseValue from '../../../misc/defaultDatabaseValue.json';
import { AppLanguage, useLanguage } from '../../../misc/LanguageContext';
import { HistoryItemKey } from '../../../types/databaseTarget';
import { HistoryJSON } from '../../../types/historyJSON';
import { UtilsStackNavigator } from '../../../types/navigation';
import { AppBar, AppText, ListRow, Sheet, Surface, useTheme } from '../../../ui';
import watchLaterJSON from '../../../types/watchLaterJSON';
import {
  DANGER_MIGRATE_OLD_HISTORY,
  DatabaseManager,
  useKeyValueIfFocused,
  useModifiedKeyValueIfFocused,
} from '../../../utils/DatabaseManager';
import DialogManager from '../../../utils/dialogManager';
import offlineDownloadManager from '../../../utils/offlineDownloadManager';
import { invalidateSourceCache } from '../../../utils/sourcePreferences';
import ReText from '../../misc/ReText';
import { clearMyListsHistoryCache } from '../MyListsPage';
import { HistoryDatabaseCache } from '../Saya/History';
import UserStatsDash from '../../Profile/UserStatsDash';

const defaultDatabaseValueKeys = Object.keys(defaultDatabaseValue);

type BackupJSON = Omit<typeof defaultDatabaseValue, 'historyKeyCollectionsOrder'> & {
  history: string;
};

type Props = NativeStackScreenProps<UtilsStackNavigator, 'Setting'>;

function safeParseArray<T = any>(raw: unknown): T[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function Setting(_props: Props) {
  const { colors, spacing } = useTheme();
  const { language, setLanguage, t } = useLanguage();

  const enableBatteryTimeInfo = useKeyValueIfFocused('enableBatteryTimeInfo');

  const appTheme = useKeyValueIfFocused('colorScheme');
  // Fall back to 'auto' so the dropdown always reflects the effective scheme
  // (matching the DB default in defaultDatabaseValue.json) instead of showing
  // an empty placeholder when the key has not been written yet.
  const appThemeValue = appTheme === 'light' || appTheme === 'dark' ? appTheme : 'auto';
  const audioMixingMode = useKeyValueIfFocused('audioMixingMode');

  const batteryTimeInfoSwitch = enableBatteryTimeInfo === 'true';
  const batteryTimeSwitchHandler = useCallback(() => {
    const newValue = String(!batteryTimeInfoSwitch);
    DatabaseManager.set('enableBatteryTimeInfo', newValue);
  }, [batteryTimeInfoSwitch]);

  const nowPlayingNotificationSwitch = useModifiedKeyValueIfFocused(
    'enableNowPlayingNotification',
    res => res === 'true',
  );
  const nowPlayingNotificationSwitchHandler = useCallback(() => {
    const newValue = String(!nowPlayingNotificationSwitch);
    DatabaseManager.set('enableNowPlayingNotification', newValue);
  }, [nowPlayingNotificationSwitch]);

  const forumChatSwitch = useModifiedKeyValueIfFocused(
    'enableForumChat',
    res => res !== 'false',
    true,
  );
  const forumChatSwitchHandler = useCallback(() => {
    const newValue = String(!forumChatSwitch);
    DatabaseManager.set('enableForumChat', newValue);
  }, [forumChatSwitch]);

  const [modalVisible, setModalVisible] = useState(false);
  const [picker, setPicker] = useState<'language' | 'theme' | 'audio' | null>(null);
  const modalText = useSharedValue('');

  const dropdownLanguageData = useMemo<{ label: string; value: AppLanguage }[]>(
    () => [
      { label: t('settings.languageId'), value: 'id' },
      { label: t('settings.languageEn'), value: 'en' },
    ],
    [t],
  );

  const dropdownThemeData = useMemo(
    () => [
      { label: t('settings.themeAuto'), value: 'auto' },
      { label: t('settings.themeLight'), value: 'light' },
      { label: t('settings.themeDark'), value: 'dark' },
    ],
    [t],
  );

  const dropdownAudioMixingData = useMemo<{ label: string; value: AudioMixingMode }[]>(
    () => [
      { label: t('settings.audioAuto'), value: 'auto' },
      { label: t('settings.audioDoNotMix'), value: 'doNotMix' },
      { label: t('settings.audioMix'), value: 'mixWithOthers' },
      { label: t('settings.audioDuck'), value: 'duckOthers' },
    ],
    [t],
  );

  const backupData = useCallback(async () => {
    try {
      const needsLegacyWritePermission = Number(Platform.Version) < 29;
      if (needsLegacyWritePermission) {
        const isGranted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
        );
        if (!isGranted) {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
          );
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
            DialogManager.alert(
              t('settings.accessDeniedTitle'),
              t('settings.backupPermissionDenied'),
            );
            return;
          }
        }
      }

      const fileuri = 'NaoFlix_backup_' + moment().format('YYYY-MM-DD_HH-mm-ss') + '.naoflix.txt';
      modalText.set(t('settings.backingUpModal'));
      setModalVisible(true);

      let encoded = '';
      let offlineCount = 0;
      try {
        const backupPayload = await DatabaseManager.getDataForBackup();
        offlineCount = safeParseArray(backupPayload.offlineAnimeList).length;
        encoded = Buffer.from(JSON.stringify(backupPayload), 'utf8').toString('base64');
      } finally {
        setModalVisible(false);
      }

      const backupFile = await createDocument(encoded, {
        initialName: fileuri,
        mimeType: 'text/plain',
      });
      if (backupFile) {
        DialogManager.alert(
          t('common.success'),
          t('settings.backupSuccess', { count: offlineCount }),
        );
      }
    } catch (e: any) {
      DialogManager.alert(
        t('common.error'),
        t('settings.backupFailed', { message: e?.message || t('common.unknown') }),
      );
    }
  }, [modalText, t]);

  const restoreHistoryOrWatchLater = useCallback(
    async (
      restoreDataFromBackup: (HistoryJSON | watchLaterJSON)[],
      target: 'history' | 'watchLater',
    ) => {
      if (!Array.isArray(restoreDataFromBackup)) return;
      const backupSnapshot = await DatabaseManager.getDataForBackup();
      const currentData = safeParseArray<HistoryJSON | watchLaterJSON>(backupSnapshot[target]);

      for (const result of restoreDataFromBackup) {
        if (!result || typeof result !== 'object' || typeof result.title !== 'string') {
          continue;
        }
        const dataINDEX = currentData.findIndex(
          val =>
            val.title?.trim() === result.title?.trim() &&
            val.isComics === result.isComics &&
            val.isMovie === result.isMovie,
        );

        if (dataINDEX >= 0) {
          if ((currentData[dataINDEX].date || 0) > (result.date || 0)) {
            continue;
          }
          currentData.splice(dataINDEX, 1);
        }
        currentData.push(result);
      }
      currentData.sort((a, b) => (b.date || 0) - (a.date || 0));
      if (target === 'history') {
        await DANGER_MIGRATE_OLD_HISTORY(currentData as HistoryJSON[]);
      } else {
        await DatabaseManager.set('watchLater', JSON.stringify(currentData));
      }
    },
    [],
  );

  const restoreSearchHistory = useCallback(async (restoreItems: string[]) => {
    if (!Array.isArray(restoreItems)) return;
    const rawCurrent = (await DatabaseManager.get('searchHistory')) ?? '[]';
    const currentSearchHistory = safeParseArray<string>(rawCurrent);
    [...restoreItems].reverse().forEach(val => {
      if (typeof val === 'string' && val.trim() && !currentSearchHistory.includes(val)) {
        currentSearchHistory.unshift(val);
      }
    });
    await DatabaseManager.set('searchHistory', JSON.stringify(currentSearchHistory));
  }, []);

  const restoreData = useCallback(async () => {
    let pickedUri: string | undefined;
    try {
      const doc = await DocumentPicker.getDocumentAsync({
        type: ['text/plain', 'application/octet-stream', '*/*'],
        copyToCacheDirectory: true,
      });

      if (!doc.assets || doc.assets.length === 0) return;
      pickedUri = doc.assets[0].uri;

      const rawEncoded = await RNFetchBlob.fs.readFile(pickedUri, 'utf8');
      let backupDataJSON: BackupJSON | null = null;
      try {
        const decoded = Buffer.from(rawEncoded, 'base64').toString('utf8');
        const parsed = JSON.parse(decoded);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          backupDataJSON = parsed as BackupJSON;
        }
      } catch {
        backupDataJSON = null;
      }

      if (!backupDataJSON) {
        DialogManager.alert(t('common.error'), t('settings.restoreInvalid'));
        return;
      }

      modalText.set(t('settings.restoringModal'));
      setModalVisible(true);

      let offlineKept = 0;
      let offlineDropped = 0;
      let hadOfflineInBackup = false;
      let restoredExtensions = false;

      for (const value of Object.keys(backupDataJSON) as (keyof BackupJSON)[]) {
        if (!defaultDatabaseValueKeys.includes(value) && value !== 'history') {
          continue;
        }

        const rawField = backupDataJSON[value];
        if (typeof rawField !== 'string') {
          continue;
        }

        modalText.set(t('settings.restoreKeyModal', { key: value }));

        if (value === 'history' || value === 'watchLater') {
          const items = safeParseArray(rawField);
          await restoreHistoryOrWatchLater(items, value);
        } else if (value === 'searchHistory') {
          const searchItems = safeParseArray<string>(rawField);
          await restoreSearchHistory(searchItems);
        } else if (value === 'colorScheme') {
          Appearance.setColorScheme(
            rawField === 'auto' ? undefined : (rawField as ColorSchemeName),
          );
          await DatabaseManager.set('colorScheme', rawField);
        } else if (value === 'language') {
          const targetLang: AppLanguage = rawField === 'en' ? 'en' : 'id';
          await setLanguage(targetLang);
        } else if (value === 'offlineAnimeList') {
          const backupOfflineItems = safeParseArray<any>(rawField);
          hadOfflineInBackup = backupOfflineItems.length > 0;
          const existingCurrent = offlineDownloadManager.getOfflineAnimeList();
          const mergedMap = new Map<string, any>();

          for (const cur of existingCurrent) {
            if (cur && typeof cur.filePath === 'string' && cur.id) {
              const exists = await RNFetchBlob.fs.exists(cur.filePath).catch(() => false);
              if (exists) {
                mergedMap.set(cur.id, cur);
              }
            }
          }

          for (const item of backupOfflineItems) {
            if (
              !item ||
              typeof item !== 'object' ||
              typeof item.filePath !== 'string' ||
              !item.id
            ) {
              offlineDropped++;
              continue;
            }
            const exists = await RNFetchBlob.fs.exists(item.filePath).catch(() => false);
            if (exists) {
              const prev = mergedMap.get(item.id);
              mergedMap.set(
                item.id,
                prev
                  ? {
                      ...item,
                      lastPositionSeconds: Math.max(
                        Number(prev.lastPositionSeconds) || 0,
                        Number(item.lastPositionSeconds) || 0,
                      ),
                      downloadedAt: Math.max(
                        Number(prev.downloadedAt) || 0,
                        Number(item.downloadedAt) || 0,
                      ),
                    }
                  : item,
              );
              offlineKept++;
            } else {
              offlineDropped++;
            }
          }

          await DatabaseManager.set(
            'offlineAnimeList',
            JSON.stringify(Array.from(mergedMap.values())),
          );
        } else if (value === 'pausedDownloads') {
          const backupPaused = safeParseArray<any>(rawField).filter(
            entry =>
              entry &&
              typeof entry === 'object' &&
              typeof entry.id === 'string' &&
              typeof entry.filePath === 'string',
          );
          await DatabaseManager.set('pausedDownloads', JSON.stringify(backupPaused));
        } else {
          if (value === 'extensionPreferences') {
            restoredExtensions = true;
          }
          await DatabaseManager.set(value, rawField);
        }
      }

      HistoryDatabaseCache.clear();
      clearMyListsHistoryCache();
      if (restoredExtensions) {
        invalidateSourceCache();
      }
      await offlineDownloadManager.reloadFromStorage();

      const msg = hadOfflineInBackup
        ? `${t('settings.restoreSuccess')}\n\n${t('settings.restoreOfflineRevalidated', {
            kept: offlineKept,
            dropped: offlineDropped,
          })}`
        : t('settings.restoreSuccess');
      DialogManager.alert(t('common.success'), msg);
    } catch (e: any) {
      const errMessage =
        e?.message === 'Network Error'
          ? t('settings.errorNetwork')
          : t('settings.restoreFailed', { message: e?.message || t('common.unknown') });
      DialogManager.alert(t('common.error'), errMessage);
    } finally {
      setModalVisible(false);
      if (pickedUri) {
        await RNFetchBlob.fs.unlink(pickedUri).catch(() => {});
      }
    }
  }, [modalText, restoreHistoryOrWatchLater, restoreSearchHistory, setLanguage, t]);

  const clearHistory = useCallback(() => {
    DialogManager.alert(t('settings.clearHistoryTitle'), t('settings.clearHistoryConfirm'), [
      {
        text: t('common.cancel'),
      },
      {
        text: t('common.delete'),
        onPress: async () => {
          modalText.set(t('settings.clearingModal'));
          setModalVisible(true);
          await new Promise<void>(res => setTimeout(() => res(), 10));
          try {
            const keyOrder = safeParseArray<HistoryItemKey>(
              DatabaseManager.getSync('historyKeyCollectionsOrder') ?? '[]',
            );
            for (const key of keyOrder) {
              if (typeof key !== 'string') continue;
              const title = key.split(':').slice(1, -2).join(':');
              modalText.set(t('settings.clearingKeyModal', { title }));
              await DatabaseManager.delete(key);
            }
            await DatabaseManager.set('historyKeyCollectionsOrder', '[]');
            HistoryDatabaseCache.clear();
            clearMyListsHistoryCache();
            DialogManager.alert(t('common.success'), t('settings.clearHistorySuccess'));
          } catch (e: any) {
            DialogManager.alert(
              t('settings.clearHistoryFailed'),
              e?.message || t('common.unknown'),
            );
          } finally {
            setModalVisible(false);
          }
        },
      },
    ]);
  }, [modalText, t]);

  const languageLabel = dropdownLanguageData.find(d => d.value === language)?.label || language;
  const themeLabel = dropdownThemeData.find(d => d.value === appThemeValue)?.label || appThemeValue;
  const audioLabel =
    dropdownAudioMixingData.find(d => d.value === audioMixingMode)?.label ||
    dropdownAudioMixingData[0].label;

  const renderRow = (
    key: string,
    props: {
      title: string;
      description?: string;
      icon: string;
      onPress?: () => void;
      trailing?: React.ReactNode;
      destructive?: boolean;
      showChevron?: boolean;
      style?: object;
    },
  ) => <ListRow key={key} {...props} />;

  const renderSwitch = (value: boolean, onValueChange: (v: boolean) => void) => (
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: colors.surface3, true: colors.accent }}
      thumbColor="#FFFFFF"
    />
  );

  const valueTrailing = (label: string) => (
    <AppText variant="meta" color="secondary" numberOfLines={1} style={{ maxWidth: 130 }}>
      {label}
    </AppText>
  );

  const renderSection = (title: string, rows: React.ReactNode) => (
    <View style={{ marginTop: spacing.xl }}>
      <AppText
        variant="overline"
        color="muted"
        style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm }}>
        {title}
      </AppText>
      <Surface radius="lg" style={{ marginHorizontal: spacing.lg, overflow: 'hidden' }}>
        {rows}
      </Surface>
    </View>
  );

  const pickerItems =
    picker === 'language'
      ? dropdownLanguageData.map(d => ({ label: d.label, value: d.value as string }))
      : picker === 'theme'
        ? dropdownThemeData.map(d => ({ label: d.label, value: d.value as string }))
        : dropdownAudioMixingData.map(d => ({ label: d.label, value: d.value as string }));

  const pickerValue =
    picker === 'language'
      ? language
      : picker === 'theme'
        ? appThemeValue
        : audioMixingMode || 'auto';

  const handlePick = (value: string) => {
    if (picker === 'language') {
      setLanguage(value as AppLanguage);
    } else if (picker === 'theme') {
      Appearance.setColorScheme(value === 'auto' ? undefined : (value as ColorSchemeName));
      DatabaseManager.set('colorScheme', value);
    } else if (picker === 'audio') {
      DatabaseManager.set('audioMixingMode', value);
    }
    setPicker(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Portal>
        <Modal
          visible={modalVisible}
          contentContainerStyle={{
            backgroundColor: colors.surface1,
            margin: 20,
            padding: 24,
            borderRadius: 16,
            alignItems: 'center',
          }}>
          <ActivityIndicator size={24} style={{ marginBottom: 16 }} color={colors.accent} />
          <ReText
            style={{ color: colors.textPrimary, textAlign: 'center', fontWeight: 'bold' }}
            text={modalText}
          />
        </Modal>
      </Portal>

      <AppBar title={t('settings.title')} showBack onBack={() => _props.navigation.goBack()} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}>
        <UserStatsDash />

        {renderSection(
          t('settings.sectionAppearance'),
          <>
            {renderRow('language', {
              icon: 'translate',
              title: t('settings.languageLabel'),
              description: t('settings.languageDesc'),
              trailing: valueTrailing(languageLabel),
              onPress: () => setPicker('language'),
              showChevron: true,
            })}
            {renderRow('theme', {
              icon: 'theme-light-dark',
              title: t('settings.colorSchemeLabel'),
              description: t('settings.colorSchemeDesc'),
              trailing: valueTrailing(themeLabel),
              onPress: () => setPicker('theme'),
              showChevron: true,
              style: { borderBottomWidth: 0 },
            })}
          </>,
        )}

        {renderSection(
          t('settings.sectionPlayer'),
          <>
            {renderRow('audio', {
              icon: 'music-note',
              title: t('settings.audioMixingLabel'),
              description: t('settings.audioMixingDesc'),
              trailing: valueTrailing(audioLabel),
              onPress: () => setPicker('audio'),
              showChevron: true,
            })}
            {renderRow('battery', {
              icon: 'battery-medium',
              title: t('settings.batteryTimeLabel'),
              description: t('settings.batteryTimeDesc'),
              trailing: renderSwitch(batteryTimeInfoSwitch, batteryTimeSwitchHandler),
            })}
            {renderRow('nowPlaying', {
              icon: 'bell-outline',
              title: t('settings.nowPlayingLabel'),
              description: t('settings.nowPlayingDesc'),
              trailing: renderSwitch(
                nowPlayingNotificationSwitch,
                nowPlayingNotificationSwitchHandler,
              ),
            })}
            {renderRow('forumChat', {
              icon: 'forum-outline',
              title: t('settings.forumChatLabel'),
              description: t('settings.forumChatDesc'),
              trailing: renderSwitch(forumChatSwitch, forumChatSwitchHandler),
              style: { borderBottomWidth: 0 },
            })}
          </>,
        )}

        {renderSection(
          t('settings.sectionBackup'),
          <>
            {renderRow('backup', {
              icon: 'cloud-upload-outline',
              title: t('settings.backupBtn'),
              description: t('settings.backupDesc'),
              onPress: backupData,
              showChevron: true,
            })}
            {renderRow('restore', {
              icon: 'history',
              title: t('settings.restoreBtn'),
              description: t('settings.restoreDesc'),
              onPress: restoreData,
              showChevron: true,
            })}
            {renderRow('clearHistory', {
              icon: 'trash-can-outline',
              title: t('settings.clearHistoryBtn'),
              description: t('settings.clearHistoryDesc'),
              onPress: clearHistory,
              destructive: true,
              style: { borderBottomWidth: 0 },
            })}
            <View
              style={{
                marginHorizontal: spacing.lg,
                marginBottom: spacing.lg,
                padding: spacing.md,
                borderRadius: 12,
                backgroundColor: colors.surface2,
                gap: 6,
              }}>
              <AppText variant="meta" style={{ fontWeight: '600' }}>
                {t('settings.storageInfoTitle')}
              </AppText>
              {[
                'settings.storageInfoUpdate',
                'settings.storageInfoClearData',
                'settings.storageInfoBackup',
              ].map(k => (
                <AppText key={k} variant="caption" color="secondary" style={{ lineHeight: 17 }}>
                  {t(k as any)}
                </AppText>
              ))}
            </View>
          </>,
        )}

        {renderSection(
          t('settings.sectionSystem'),
          <>
            {renderRow('homePrefs', {
              icon: 'home-variant-outline',
              title: t('settings.homePrefsBtn'),
              description: t('settings.homePrefsDesc'),
              onPress: () => _props.navigation.navigate('HomePreferences'),
              showChevron: true,
            })}
            {renderRow('sourcePrefs', {
              icon: 'tune-variant',
              title: t('settings.sourcePrefsBtn'),
              description: t('settings.sourcePrefsDesc'),
              onPress: () => _props.navigation.navigate('ExtensionManager'),
              showChevron: true,
            })}
            {renderRow('reload', {
              icon: 'refresh',
              title: t('settings.reloadBtn'),
              description: t('settings.reloadDesc'),
              onPress: () =>
                DialogManager.alert(t('settings.reloadTitle'), t('settings.reloadConfirm'), [
                  { text: t('common.cancel') },
                  { text: t('common.ok'), onPress: () => reloadAppAsync('setting.restart') },
                ]),
              showChevron: true,
            })}
            {renderRow('donate', {
              icon: 'heart-outline',
              title: t('settings.donateTitle'),
              description: t('settings.donateDesc'),
              onPress: () => Linking.openURL('https://saweria.co/naotica'),
              showChevron: true,
            })}
            {renderRow('about', {
              icon: 'information-outline',
              title: t('settings.aboutBtnTitle'),
              description: t('settings.aboutBtnDesc'),
              onPress: () => _props.navigation.navigate('About'),
              showChevron: true,
            })}
            {renderRow('changelog', {
              icon: 'format-list-bulleted',
              title: t('settings.changelogBtn'),
              description: t('settings.changelogDesc'),
              onPress: () => _props.navigation.navigate('Changelog'),
              showChevron: true,
              style: { borderBottomWidth: 0 },
            })}
          </>,
        )}
      </ScrollView>

      <Sheet
        visible={picker !== null}
        onClose={() => setPicker(null)}
        title={
          picker === 'language'
            ? t('settings.languageLabel')
            : picker === 'theme'
              ? t('settings.colorSchemeLabel')
              : t('settings.audioMixingLabel')
        }>
        {pickerItems.map(item => {
          const selected = item.value === pickerValue;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => handlePick(item.value)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingHorizontal: 12,
                paddingVertical: 12,
                borderRadius: 10,
                backgroundColor: selected ? colors.accentSoft : 'transparent',
                opacity: pressed ? 0.8 : 1,
              })}>
              <MDIcon
                name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                size={18}
                color={selected ? colors.accentText : colors.textMuted}
              />
              <AppText
                style={{
                  fontSize: 14,
                  lineHeight: 20,
                  flex: 1,
                  fontWeight: selected ? '600' : '400',
                }}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </Sheet>
    </View>
  );
}

export default memo(Setting);
