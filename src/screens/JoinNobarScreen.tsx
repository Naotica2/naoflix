import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackNavigator } from '../types/navigation';
import { useAuth } from '../misc/AuthContext';
import { tSync, useLanguage } from '../misc/LanguageContext';
import { supabase } from '../config/supabaseClient';
import AnimeAPI from '../utils/AnimeAPI';
import { fetchLatestAnimeIndoDomain } from '../utils/scrapers/animeindo';
import { AppBar, AppText, EmptyState, useTheme } from '../ui';

type Props = NativeStackScreenProps<RootStackNavigator, 'JoinNobar'>;

function normalizeRoomCode(raw?: string): string {
  const input = (raw || '').trim();
  if (!input) return '';
  const queryMatch = input.match(/[?&](?:room|roomId)=([A-Za-z0-9_-]+)/i);
  if (queryMatch?.[1]) return queryMatch[1].toUpperCase();
  const pathMatch = input.match(/(?:naoflix|aniflix):\/\/nobar\/([A-Za-z0-9_-]+)/i);
  if (pathMatch?.[1]) return pathMatch[1].toUpperCase();
  return input.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase();
}

export default function JoinNobarScreen({ route, navigation }: Props) {
  const resolvedRoomId = useMemo(
    () => normalizeRoomCode(route.params?.roomId || route.params?.room),
    [route.params?.roomId, route.params?.room],
  );
  const { user } = useAuth();
  const { t } = useLanguage();
  const { colors } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const resolvedRef = useRef(false);

  useEffect(() => {
    resolvedRef.current = false;
    setError(null);

    if (!user) {
      setError('auth_required');
      return;
    }

    if (!resolvedRoomId) {
      setError(tSync('nobar.invalidRoomCode'));
      return;
    }

    let isCancelled = false;
    const domainPromise = fetchLatestAnimeIndoDomain().catch(() => {});
    const roomChannel = supabase.channel(`room_${resolvedRoomId}`, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    const timeout = setTimeout(() => {
      if (!resolvedRef.current && !isCancelled) {
        roomChannel.unsubscribe();
        setError(tSync('nobar.roomNotFound'));
      }
    }, 12000);

    roomChannel.on('presence', { event: 'sync' }, async () => {
      if (resolvedRef.current || isCancelled) return;
      const state = roomChannel.presenceState();
      let hostMetadata: any = null;

      Object.keys(state).forEach(key => {
        const presences = state[key] as any[];
        if (presences.length > 0) {
          const host = presences.find(p => p.isHost === true);
          if (host?.metadata) {
            hostMetadata = host.metadata;
          }
        }
      });

      if (hostMetadata) {
        resolvedRef.current = true;
        clearTimeout(timeout);
        roomChannel.unsubscribe();

        if (hostMetadata.type === 'anime') {
          try {
            const linkStr = String(hostMetadata.link || '');
            const isDirectSource =
              linkStr.startsWith('animelovers://') ||
              linkStr.startsWith('al-') ||
              linkStr.includes('animekita.org') ||
              linkStr.startsWith('nimegami://') ||
              linkStr.includes('nimegami.id');
            if (
              !isDirectSource &&
              (linkStr.includes('otakudesu') ||
                linkStr.includes('anime-indo') ||
                linkStr.startsWith('sanka://'))
            ) {
              await domainPromise;
            }
            const data = await AnimeAPI.fromUrl(hostMetadata.link);
            if (isCancelled) return;
            if (!data || data === 'Unsupported' || data.type !== 'animeStreaming') {
              setError(tSync('nobar.roomNotFound'));
              return;
            }
            navigation.replace('Video', {
              data: data as any,
              link: hostMetadata.link,
              roomId: resolvedRoomId,
            });
          } catch (err: any) {
            if (!isCancelled) {
              setError(err?.message || tSync('common.error'));
            }
          }
        } else {
          navigation.replace('FilmPlayer', {
            ...hostMetadata,
            roomId: resolvedRoomId,
            isGuest: true,
          });
        }
      }
    });

    roomChannel.subscribe(status => {
      if (status === 'SUBSCRIBED') {
        roomChannel.track({
          username: user.user_metadata?.username || tSync('common.guest'),
          isHost: false,
          status: 'waiting_metadata',
        });
      }
    });

    return () => {
      isCancelled = true;
      clearTimeout(timeout);
      roomChannel.unsubscribe();
    };
  }, [user, resolvedRoomId, navigation]);

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.replace('connectToServer');
    }
  };

  if (error === 'auth_required') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <AppBar showBack onBack={handleBack} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            icon="lock-outline"
            title={t('auth.loginRequiredTitle')}
            message={t('auth.loginRequiredNobar')}
            actionLabel={t('auth.loginNow')}
            onAction={() => navigation.replace('LoginScreen')}
          />
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <AppBar showBack onBack={handleBack} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            icon="alert-circle-outline"
            title={t('common.error')}
            message={error}
            actionLabel={t('common.back')}
            onAction={handleBack}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar showBack onBack={handleBack} title={t('nobar.joinTitle')} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <ActivityIndicator size="large" color={colors.accent} />
        <AppText variant="section" style={{ marginTop: 16 }}>
          {t('utils.connecting')}
        </AppText>
        <AppText variant="body" color="secondary" style={{ marginTop: 6, textAlign: 'center' }}>
          {t('nobar.roomCodeLabel')}: {resolvedRoomId}
        </AppText>
      </View>
    </View>
  );
}
