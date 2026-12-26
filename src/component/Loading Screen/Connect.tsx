import Icon from '@react-native-vector-icons/fontawesome';
import { StackActions, useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import RNFetchBlob from 'react-native-blob-util';
import Orientation from 'react-native-orientation-locker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { version as appVersion, OTAJSVersion } from '../../../package.json';
import defaultDatabase from '../../misc/defaultDatabaseValue.json';
import { EpisodeBaruHome } from '../../types/anime';
import { SetDatabaseTarget } from '../../types/databaseTarget';
import { RootStackNavigator } from '../../types/navigation';
import AnimeAPI from '../../utils/AnimeAPI';
import { DANGER_MIGRATE_OLD_HISTORY, DatabaseManager } from '../../utils/DatabaseManager';
import deviceUserAgent from '../../utils/deviceUserAgent';
import { fetchLatestDomain } from '../../utils/scrapers/animeSeries';
import { fetchLatestAnimeIndoDomain } from '../../utils/scrapers/animeindo';
import offlineDownloadManager from '../../utils/offlineDownloadManager';
import { useAuth } from '../../misc/AuthContext';
import { TranslationKey, tSync, useLanguage } from '../../misc/LanguageContext';
import { useLevel } from '../../misc/LevelContext';
import { EXP_REWARDS } from '../../utils/LevelSystem';
import NaoFlixLogo from '../misc/NaoFlixLogo';
import { useAppColorScheme } from '../../misc/themeStore';

export const DonasiSaweria = ({
  buttonColor,
  size = 18,
  style,
}: {
  buttonColor?: string;
  size?: number;
  style?: ViewStyle;
}) => {
  const isDark = useAppColorScheme() === 'dark';
  const styles = useStyles(isDark);
  const { t } = useLanguage();
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => Linking.openURL('https://saweria.co/naotica')}
      style={[styles.socialButton, buttonColor ? { backgroundColor: buttonColor } : {}, style]}>
      <Icon
        name="coffee"
        size={size}
        color={buttonColor ? '#ffffff' : isDark ? '#F5F7FA' : '#4F5663'}
      />
      <Text style={[styles.socialButtonText, buttonColor ? { color: '#ffffff' } : {}]}>
        {t('common.donate')}
      </Text>
    </TouchableOpacity>
  );
};

export const Github = ({
  buttonColor,
  size = 18,
  style,
}: {
  buttonColor?: string;
  size?: number;
  style?: ViewStyle;
}) => {
  const isDark = useAppColorScheme() === 'dark';
  const styles = useStyles(isDark);
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => Linking.openURL('https://github.com/Naotica2')}
      style={[styles.socialButton, buttonColor ? { backgroundColor: buttonColor } : {}, style]}>
      <Icon
        name="github"
        size={size}
        color={buttonColor ? '#ffffff' : isDark ? '#F5F7FA' : '#4F5663'}
      />
      <Text style={[styles.socialButtonText, buttonColor ? { color: '#ffffff' } : {}]}>GitHub</Text>
    </TouchableOpacity>
  );
};

const STEP_KEYS = ['prepareDb', 'checkVersion', 'fetchDomain', 'connectServer'] as const;

type StepKey = (typeof STEP_KEYS)[number];
type LoadStatusMap = Record<StepKey, boolean>;

const STEP_LABEL_KEYS: Record<StepKey, TranslationKey> = {
  prepareDb: 'utils.stepPrepareDb',
  checkVersion: 'utils.stepCheckVersion',
  fetchDomain: 'utils.stepFetchDomain',
  connectServer: 'utils.stepConnectServer',
};

type Props = NativeStackScreenProps<RootStackNavigator, 'connectToServer'>;

function Loading(props: Props) {
  const isDark = useAppColorScheme() === 'dark';
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const styles = useStyles(isDark);

  const isCompact = width < 360 || height < 640;
  const logoSize = Math.round(Math.min(96, Math.max(78, width * 0.225)));

  const { user, confirmedNoProfile } = useAuth();
  const { addExp } = useLevel();

  useEffect(() => {
    Orientation.lockToPortrait();
  }, []);

  const [loadStatus, setLoadStatus] = useState<LoadStatusMap>({
    prepareDb: false,
    checkVersion: false,
    fetchDomain: false,
    connectServer: false,
  });

  const progressValueAnimation = useSharedValue(0);

  const fetchAnimeData = useCallback(
    async (signal: AbortSignal, isOfflineHint: boolean = false) => {
      const showAnime = await DatabaseManager.get('homeShowAnime');
      if (showAnime === 'false') {
        return {
          newAnime: [],
          jadwalAnime: [],
        };
      }

      let failed = false;
      const jsondata: EpisodeBaruHome | void = await AnimeAPI.home(signal).catch(() => {
        failed = true;
      });
      setLoadStatus(old => ({
        ...old,
        connectServer: true,
      }));
      if (jsondata === undefined || (failed && !jsondata)) {
        if (!isOfflineHint) {
          ToastAndroid.show(tSync('utils.failedConnectAnimeServer'), ToastAndroid.SHORT);
        }
        return {
          newAnime: [],
          jadwalAnime: [],
        };
      }
      return jsondata;
    },
    [],
  );

  const prepareData = useCallback(async () => {
    const arrOfDefaultData = Object.keys(defaultDatabase) as SetDatabaseTarget[];
    const allKeys = await DatabaseManager.getAllKeys();
    for (const dataKey of arrOfDefaultData) {
      const data = await DatabaseManager.get(dataKey);
      if (data === null || data === undefined) {
        await DatabaseManager.set(dataKey, defaultDatabase[dataKey]);
        continue;
      }
    }
    // @ts-expect-error
    const history = await DatabaseManager.get('history');
    if (history) {
      try {
        const parsedHistory = JSON.parse(history);
        ToastAndroid.show(tSync('utils.optimizingHistory'), ToastAndroid.SHORT);
        await DANGER_MIGRATE_OLD_HISTORY(parsedHistory);
      } catch {}
    }
    const isInDatabase = (key: string): key is SetDatabaseTarget => {
      return (arrOfDefaultData as readonly string[]).includes(key);
    };
    for (const dataKey of allKeys) {
      if (
        !isInDatabase(dataKey) &&
        !dataKey.startsWith('IGNORE_DEFAULT_DB_') &&
        !dataKey.startsWith('historyItem:') &&
        !dataKey.startsWith('sb-') &&
        dataKey !== 'user_time_statistics'
      ) {
        DatabaseManager.delete(dataKey);
      }
    }
  }, []);

  const deleteUnnecessaryUpdate = useCallback(async () => {
    const downloadPath = `${RNFetchBlob.fs.dirs.DownloadDir}/AniFlix-${appVersion}.apk`;
    const isExist = await RNFetchBlob.fs.exists(downloadPath);
    if (isExist) {
      await RNFetchBlob.fs.unlink(downloadPath);
      ToastAndroid.show(tSync('utils.deletingOldUpdate'), ToastAndroid.SHORT);
    }
  }, []);

  const fetchDomain = useCallback(async (signal: AbortSignal) => {
    await Promise.all([
      fetchLatestDomain(signal).catch(() => {}),
      fetchLatestAnimeIndoDomain(signal).catch(() => {}),
    ]).catch(() => {
      ToastAndroid.show(tSync('utils.failedDomainDefault'), ToastAndroid.SHORT);
    });
  }, []);

  const checkNativeAppVersion = useCallback(async (signal: AbortSignal) => {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 8000);
    const onAbort = () => abort.abort();
    signal.addEventListener('abort', onAbort);

    const data = await fetch('https://api.github.com/repos/Naotica2/naoflix/releases?per_page=1', {
      signal: abort.signal,
      headers: {
        'User-Agent': deviceUserAgent,
      },
    })
      .then(d => d.json())
      .catch(() => {});
    clearTimeout(timeout);
    signal.removeEventListener('abort', onAbort);

    if (signal.aborted) return null;

    if (data === undefined) {
      return 'offline' as const;
    } else if (data.message && data.message.includes('Not Found')) {
      return true;
    } else if (data[0] === undefined) {
      return true;
    }

    const remoteVersion = data[0]?.tag_name || '';
    const cleanRemote = remoteVersion.replace(/[^0-9.]/g, '');
    const cleanCurrent = appVersion.replace(/[^0-9.]/g, '');

    const isNewer =
      cleanRemote.localeCompare(cleanCurrent, undefined, { numeric: true, sensitivity: 'base' }) >
      0;

    if (!isNewer) {
      return true;
    }

    return data[0];
  }, []);

  const authRef = useRef({ user, confirmedNoProfile });
  useEffect(() => {
    authRef.current = { user, confirmedNoProfile };
  }, [user, confirmedNoProfile]);

  const connectToServers = useCallback(
    async (signal: AbortSignal, isOfflineHint: boolean = false) => {
      const animeData = await fetchAnimeData(signal, isOfflineHint);
      if (signal.aborted) return;
      if (animeData === undefined) {
        return;
      }

      const showAnimePref = await DatabaseManager.get('homeShowAnime');
      const isHomeEmpty = animeData.newAnime.length === 0 && showAnimePref !== 'false';
      const offlineList = offlineDownloadManager.getOfflineAnimeList();

      if (isOfflineHint && isHomeEmpty) {
        if (offlineList.length > 0) {
          ToastAndroid.show(tSync('utils.offlineOpeningDownloads'), ToastAndroid.LONG);
          props.navigation.dispatch(StackActions.replace('Home', { data: animeData }));
          return;
        }
        props.navigation.dispatch(StackActions.replace('FailedToConnect'));
        return;
      }

      const anime = animeData;
      const { user: currentUser, confirmedNoProfile: noProfile } = authRef.current;

      if (currentUser) {
        AsyncStorage.getItem('last_login_reward_date').then(lastDate => {
          const today = new Date().toDateString();
          if (lastDate !== today) {
            addExp(EXP_REWARDS.LOGIN);
            AsyncStorage.setItem('last_login_reward_date', today);
            ToastAndroid.show(
              tSync('utils.dailyLoginExp', { exp: EXP_REWARDS.LOGIN }),
              ToastAndroid.SHORT,
            );
          }
        });
      }

      if (currentUser && noProfile) {
        props.navigation.dispatch(StackActions.replace('UsernameSetupScreen'));
      } else {
        props.navigation.dispatch(StackActions.replace('Home', { data: anime }));
      }
    },
    [fetchAnimeData, props.navigation, addExp],
  );

  useFocusEffect(
    useCallback(() => {
      const abortController = new AbortController();
      const signal = abortController.signal;

      (async () => {
        setLoadStatus({
          prepareDb: false,
          checkVersion: false,
          fetchDomain: false,
          connectServer: false,
        });
        await prepareData();
        if (signal.aborted) return;

        await deleteUnnecessaryUpdate();
        if (signal.aborted) return;

        setLoadStatus(old => ({
          ...old,
          prepareDb: true,
        }));

        const nativeAppVersion = await checkNativeAppVersion(signal);
        if (signal.aborted) return;

        if (nativeAppVersion === null) {
          const offlineList = offlineDownloadManager.getOfflineAnimeList();
          if (offlineList.length > 0) {
            ToastAndroid.show(tSync('utils.offlineOpeningDownloads'), ToastAndroid.LONG);
            props.navigation.dispatch(
              StackActions.replace('Home', { data: { newAnime: [], jadwalAnime: [] } }),
            );
            return;
          }
          props.navigation.dispatch(StackActions.replace('FailedToConnect'));
        } else if (nativeAppVersion === 'offline' || nativeAppVersion === true || __DEV__) {
          const isOfflineHint = nativeAppVersion === 'offline';
          let isOTADoneExecuted = false;
          async function OTADone() {
            if (isOTADoneExecuted || signal.aborted) return;
            isOTADoneExecuted = true;
            setLoadStatus(old => ({
              ...old,
              checkVersion: true,
            }));
            if (!isOfflineHint) {
              await fetchDomain(signal);
              if (signal.aborted) return;
            }
            setLoadStatus(old => ({
              ...old,
              fetchDomain: true,
            }));
            connectToServers(signal, isOfflineHint);
          }
          await OTADone();
        } else {
          const latestVersion = nativeAppVersion.tag_name;
          const changelog = nativeAppVersion.body;
          const download = nativeAppVersion.assets?.[0]?.browser_download_url || '';

          if (!download) {
            connectToServers(signal, false);
            return;
          }

          props.navigation.dispatch(
            StackActions.replace('NeedUpdate', {
              latestVersion,
              changelog,
              download,
              nativeUpdate: true,
            }),
          );
        }
      })();

      return () => {
        abortController.abort();
      };
    }, [
      prepareData,
      checkNativeAppVersion,
      props.navigation,
      deleteUnnecessaryUpdate,
      fetchDomain,
      connectToServers,
    ]),
  );

  useEffect(() => {
    const completedSteps = STEP_KEYS.filter(key => loadStatus[key]).length;
    const progress = (completedSteps / STEP_KEYS.length) * 100;
    progressValueAnimation.set(withTiming(progress, { duration: 240 }));
  }, [loadStatus, progressValueAnimation]);

  const progressBarStyle = useAnimatedStyle(() => ({
    width: `${progressValueAnimation.get()}%`,
  }));

  const introOpacity = useSharedValue(0);
  const introY = useSharedValue(12);
  const panelOpacity = useSharedValue(0);
  const panelY = useSharedValue(16);

  useEffect(() => {
    introOpacity.set(withTiming(1, { duration: 420 }));
    introY.set(withTiming(0, { duration: 420 }));
    panelOpacity.set(withDelay(120, withTiming(1, { duration: 380 })));
    panelY.set(withDelay(120, withTiming(0, { duration: 380 })));
  }, [introOpacity, introY, panelOpacity, panelY]);

  const introStyle = useAnimatedStyle(() => ({
    opacity: introOpacity.get(),
    transform: [{ translateY: introY.get() }],
  }));
  const panelStyle = useAnimatedStyle(() => ({
    opacity: panelOpacity.get(),
    transform: [{ translateY: panelY.get() }],
  }));

  const completedSteps = STEP_KEYS.filter(key => loadStatus[key]).length;
  const progressPercent = Math.round((completedSteps / STEP_KEYS.length) * 100);
  const currentStepIndex = STEP_KEYS.findIndex(k => !loadStatus[k]);
  const allDone = currentStepIndex === -1;
  const activeStepLabel = allDone
    ? t('utils.openingHome')
    : t(STEP_LABEL_KEYS[STEP_KEYS[currentStepIndex]]);

  const bgColors = isDark
    ? (['#050608', '#070B14', '#050608'] as const)
    : (['#F7F8FA', '#EEF2F8', '#F7F8FA'] as const);

  return (
    <View style={[styles.screenBg, { backgroundColor: isDark ? '#050608' : '#F7F8FA' }]}>
      <LinearGradient colors={bgColors} style={StyleSheet.absoluteFill} />
      <View
        pointerEvents="none"
        style={[
          styles.glow,
          styles.glowTop,
          { backgroundColor: isDark ? 'rgba(47,107,255,0.16)' : 'rgba(47,107,255,0.09)' },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.glow,
          styles.glowBottom,
          { backgroundColor: isDark ? 'rgba(47,107,255,0.07)' : 'rgba(47,107,255,0.05)' },
        ]}
      />

      <ScrollView
        style={styles.scrollFill}
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: insets.top + 14,
            paddingBottom: Math.max(insets.bottom + 16, 22),
            paddingHorizontal: isCompact ? 22 : 30,
          },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        <View style={styles.topBar}>
          <View
            style={[
              styles.versionPill,
              {
                backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                borderColor: isDark ? '#22252E' : '#E2E6EE',
              },
            ]}>
            <View style={styles.versionDot} />
            <Text style={styles.versionText}>
              v{appVersion} · JS_{OTAJSVersion}
            </Text>
          </View>
        </View>

        <View style={styles.centerZone}>
          <Reanimated.View style={[styles.brandBlock, introStyle]}>
            <View style={styles.logoStack}>
              <View
                style={[
                  styles.logoHalo,
                  {
                    width: logoSize * 2.05,
                    height: logoSize * 2.05,
                    borderRadius: logoSize,
                    backgroundColor: isDark ? 'rgba(47,107,255,0.13)' : 'rgba(47,107,255,0.09)',
                  },
                ]}
              />
              <NaoFlixLogo size={logoSize} />
            </View>

            <Text style={[styles.appName, { fontSize: isCompact ? 32 : 38 }]}>NaoFlix</Text>
            <View style={styles.taglineRow}>
              <View
                style={[
                  styles.taglineLine,
                  { backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)' },
                ]}
              />
              <Text style={styles.brandTagline}>{t('utils.connectBrandTagline')}</Text>
              <View
                style={[
                  styles.taglineLine,
                  { backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)' },
                ]}
              />
            </View>
          </Reanimated.View>

          <Reanimated.View
            style={[
              styles.loadPanel,
              {
                backgroundColor: isDark ? 'rgba(14,16,20,0.88)' : 'rgba(255,255,255,0.94)',
                borderColor: isDark ? '#22252E' : '#E2E6EE',
              },
              panelStyle,
            ]}>
            <View style={styles.loadHeader}>
              <Text style={styles.activeStepText} numberOfLines={1}>
                {activeStepLabel}
              </Text>
              <Text style={styles.percentText}>{progressPercent}%</Text>
            </View>
            <View
              style={[
                styles.progressBar,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)' },
              ]}>
              <Reanimated.View style={[styles.progressFill, progressBarStyle]} />
            </View>

            {!isCompact ? (
              <View style={styles.stepsList}>
                {STEP_KEYS.map((key, idx) => {
                  const done = loadStatus[key];
                  const active = idx === currentStepIndex;
                  return (
                    <View key={key} style={styles.stepRow}>
                      {done ? (
                        <MDIcon name="check-circle" size={15} color="#2F6BFF" />
                      ) : active ? (
                        <ActivityIndicator
                          size="small"
                          color="#2F6BFF"
                          style={styles.stepSpinner}
                        />
                      ) : (
                        <View
                          style={[
                            styles.stepPendingDot,
                            { borderColor: isDark ? '#3A404D' : '#C5CCD8' },
                          ]}
                        />
                      )}
                      <Text
                        style={[
                          styles.stepLabel,
                          {
                            color: done
                              ? isDark
                                ? '#A7AEBB'
                                : '#4F5663'
                              : active
                                ? isDark
                                  ? '#F5F7FA'
                                  : '#08090C'
                                : isDark
                                  ? '#5B6472'
                                  : '#9AA2B1',
                            fontWeight: active ? '600' : '400',
                          },
                        ]}
                        numberOfLines={1}>
                        {t(STEP_LABEL_KEYS[key])}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </Reanimated.View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerLinks}>
            <TouchableOpacity
              activeOpacity={0.65}
              hitSlop={10}
              onPress={() => Linking.openURL('https://github.com/Naotica2')}
              style={styles.footerLinkItem}>
              <Icon name="github" size={14} color={isDark ? '#A7AEBB' : '#4F5663'} />
              <Text style={styles.footerLinkText}>GitHub</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.65}
              hitSlop={10}
              onPress={() => Linking.openURL('https://saweria.co/naotica')}
              style={styles.footerLinkItem}>
              <Icon name="coffee" size={13} color={isDark ? '#A7AEBB' : '#4F5663'} />
              <Text style={styles.footerLinkText}>{t('common.donate')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function useStyles(isDark: boolean) {
  return useMemo(
    () =>
      StyleSheet.create({
        screenBg: {
          flex: 1,
          overflow: 'hidden',
        },
        scrollFill: {
          flex: 1,
        },
        container: {
          flexGrow: 1,
          justifyContent: 'space-between',
          alignItems: 'center',
        },
        topSpacer: {
          height: 24,
        },
        centerBlock: {
          width: '100%',
          maxWidth: 320,
          alignItems: 'center',
        },
        logoMargin: {
          marginBottom: 18,
        },
        glow: {
          position: 'absolute',
          borderRadius: 999,
        },
        glowTop: {
          width: 420,
          height: 420,
          top: -190,
          right: -160,
        },
        glowBottom: {
          width: 360,
          height: 360,
          bottom: -170,
          left: -140,
        },
        topBar: {
          width: '100%',
          alignItems: 'flex-end',
        },
        versionPill: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: 999,
          borderWidth: StyleSheet.hairlineWidth,
        },
        versionDot: {
          width: 5,
          height: 5,
          borderRadius: 3,
          backgroundColor: '#2F6BFF',
          marginRight: 6,
        },
        centerZone: {
          width: '100%',
          maxWidth: 360,
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          paddingVertical: 22,
        },
        brandBlock: {
          width: '100%',
          alignItems: 'center',
        },
        logoStack: {
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 18,
        },
        logoHalo: {
          position: 'absolute',
        },
        appName: {
          fontWeight: '800',
          color: isDark ? '#F5F7FA' : '#08090C',
          letterSpacing: -0.8,
        },
        taglineRow: {
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 10,
          marginBottom: 28,
        },
        taglineLine: {
          width: 22,
          height: 1,
        },
        brandTagline: {
          fontSize: 10.5,
          fontWeight: '700',
          color: '#2F6BFF',
          letterSpacing: 2.1,
          marginHorizontal: 10,
        },
        loadPanel: {
          width: '100%',
          borderRadius: 18,
          borderWidth: StyleSheet.hairlineWidth,
          paddingHorizontal: 18,
          paddingVertical: 16,
        },
        loadHeader: {
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: 12,
        },
        activeStepText: {
          flex: 1,
          fontSize: 13.5,
          color: isDark ? '#F5F7FA' : '#08090C',
          fontWeight: '600',
        },
        percentText: {
          fontSize: 12,
          fontVariant: ['tabular-nums'],
          color: '#7FB0FF',
          fontWeight: '700',
          marginLeft: 10,
        },
        progressBar: {
          height: 4,
          width: '100%',
          borderRadius: 999,
          overflow: 'hidden',
        },
        progressFill: {
          height: '100%',
          backgroundColor: '#2F6BFF',
          borderRadius: 999,
        },
        stepsList: {
          marginTop: 16,
          gap: 9,
        },
        stepRow: {
          flexDirection: 'row',
          alignItems: 'center',
        },
        stepSpinner: {
          width: 15,
          height: 15,
          transform: [{ scale: 0.65 }],
          marginHorizontal: -1,
        },
        stepPendingDot: {
          width: 11,
          height: 11,
          borderRadius: 6,
          borderWidth: 1.5,
          marginHorizontal: 2,
        },
        stepLabel: {
          fontSize: 12.5,
          lineHeight: 17,
          marginLeft: 9,
          flex: 1,
        },
        footer: {
          alignItems: 'center',
          paddingTop: 14,
          width: '100%',
        },
        footerLinks: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
        },
        footerLinkItem: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 6,
          paddingHorizontal: 12,
          gap: 6,
          borderRadius: 999,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: isDark ? '#22252E' : '#E2E6EE',
          backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
        },
        footerLinkText: {
          fontSize: 12,
          fontWeight: '600',
          color: isDark ? '#A7AEBB' : '#4F5663',
        },
        footerDot: {
          width: 3,
          height: 3,
          borderRadius: 1.5,
          backgroundColor: isDark ? '#22252E' : '#DEE2E8',
          marginHorizontal: 6,
        },
        socialButton: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: isDark ? '#0E1014' : '#FFFFFF',
          paddingVertical: 7,
          paddingHorizontal: 14,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: isDark ? '#22252E' : '#DEE2E8',
        },
        socialButtonText: {
          fontSize: 12,
          fontWeight: '600',
          color: isDark ? '#A7AEBB' : '#4F5663',
          marginLeft: 7,
        },
        versionText: {
          fontSize: 10.5,
          color: isDark ? '#7F8796' : '#6B7280',
          fontWeight: '600',
          letterSpacing: 0.4,
        },
      }),
    [isDark],
  );
}

export default Loading;
