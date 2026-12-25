import React, { memo, useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  InteractionManager,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackNavigator } from '../types/navigation';
import { supabase } from '../config/supabaseClient';
import { getLevelColor } from '../utils/LevelSystem';
import { useLanguage } from '../misc/LanguageContext';
import ForumImage from '../component/Forum/ForumImage';
import { AppBar, EmptyState, SegmentedControl, useTheme } from '../ui';

type FollowListRouteProp = RouteProp<RootStackNavigator, 'FollowList'>;

interface FollowListItem {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  level: number;
}

const FOLLOW_LIST_CACHE_MS = 30_000;
const followListCache = new Map<string, { items: FollowListItem[]; fetchedAt: number }>();

function FollowListScreen() {
  const { t } = useLanguage();
  const { colors, spacing, type, weight } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackNavigator>>();
  const route = useRoute<FollowListRouteProp>();
  const { userId, initialTab } = route.params;

  const [activeTab, setActiveTab] = useState<'Followers' | 'Following'>(initialTab);
  const [initialCached] = useState<FollowListItem[] | null>(() => {
    const cached = followListCache.get(`${userId}:${initialTab}`);
    return cached && Date.now() - cached.fetchedAt < FOLLOW_LIST_CACHE_MS ? cached.items : null;
  });
  const [users, setUsers] = useState<FollowListItem[]>(() => initialCached ?? []);
  const [loading, setLoading] = useState(() => initialCached === null);

  const fetchUsers = useCallback(async () => {
    const cacheKey = `${userId}:${activeTab}`;
    const cached = followListCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < FOLLOW_LIST_CACHE_MS) {
      setUsers(prev => (prev === cached.items ? prev : cached.items));
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      if (activeTab === 'Followers') {
        const { data, error } = await supabase
          .from('follows')
          .select(
            'profiles!follows_follower_id_fkey(id, username, display_name, avatar_url, level)',
          )
          .eq('following_id', userId)
          .limit(100);

        if (error) throw error;
        const items = data?.map((d: any) => d.profiles).filter(Boolean) || [];
        followListCache.set(cacheKey, { items, fetchedAt: Date.now() });
        setUsers(items);
      } else {
        const { data, error } = await supabase
          .from('follows')
          .select(
            'profiles!follows_following_id_fkey(id, username, display_name, avatar_url, level)',
          )
          .eq('follower_id', userId)
          .limit(100);

        if (error) throw error;
        const items = data?.map((d: any) => d.profiles).filter(Boolean) || [];
        followListCache.set(cacheKey, { items, fetchedAt: Date.now() });
        setUsers(items);
      }
    } catch (e) {
      console.warn(`Failed to fetch ${activeTab}:`, e);
    } finally {
      setLoading(false);
    }
  }, [activeTab, userId]);

  useEffect(() => {
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (!cancelled) {
        fetchUsers();
      }
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [fetchUsers]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
        tabsWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
        userCard: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.lg,
          paddingVertical: 12,
        },
        avatar: {
          width: 48,
          height: 48,
          borderRadius: 24,
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
          backgroundColor: colors.surface2,
        },
        avatarImg: { width: '100%', height: '100%' },
        avatarText: {
          fontSize: 20,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        userInfo: { marginLeft: spacing.md, flex: 1 },
        displayName: {
          fontSize: type.section.fontSize,
          fontWeight: weight.medium,
          color: colors.textPrimary,
          marginBottom: 2,
        },
        usernameRow: { flexDirection: 'row', alignItems: 'center' },
        username: {
          fontSize: type.meta.fontSize,
          color: colors.textSecondary,
        },
        dot: {
          width: 3,
          height: 3,
          borderRadius: 1.5,
          backgroundColor: colors.textMuted,
          marginHorizontal: 6,
        },
        level: { fontSize: type.meta.fontSize, fontWeight: weight.medium },
        centerContainer: {
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: spacing.xxl,
        },
      }),
    [colors, spacing, type, weight],
  );

  const keyExtractor = useCallback((item: FollowListItem) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: FollowListItem }) => {
      const levelColor = getLevelColor(item.level);
      return (
        <TouchableOpacity
          style={styles.userCard}
          activeOpacity={0.7}
          onPress={() => navigation.push('UserProfile', { userId: item.id })}>
          <View style={styles.avatar}>
            {item.avatar_url ? (
              <ForumImage
                uri={item.avatar_url}
                recyclingKey={item.avatar_url}
                style={styles.avatarImg}
              />
            ) : (
              <Text style={styles.avatarText}>
                {(item.display_name || item.username || '?').charAt(0).toUpperCase()}
              </Text>
            )}
          </View>

          <View style={styles.userInfo}>
            <Text style={styles.displayName} numberOfLines={1}>
              {item.display_name || item.username}
            </Text>
            <View style={styles.usernameRow}>
              <Text style={styles.username} numberOfLines={1}>
                @{item.username}
              </Text>
              <View style={styles.dot} />
              <Text style={[styles.level, { color: levelColor }]}>Lv. {item.level}</Text>
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [styles, navigation],
  );

  return (
    <View style={styles.container}>
      <AppBar showBack onBack={() => navigation.goBack()} />
      <View style={styles.tabsWrap}>
        <SegmentedControl
          items={[
            { key: 'Followers', label: t('profile.followersTitle') },
            { key: 'Following', label: t('profile.followingTitle') },
          ]}
          value={activeTab}
          onChange={key => setActiveTab(key as 'Followers' | 'Following')}
          scrollable={false}
        />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          removeClippedSubviews
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={
            <EmptyState
              icon="account-group-outline"
              title={t('profile.noUsersMatchTab', {
                tab:
                  activeTab === 'Followers' ? t('profile.followersTab') : t('profile.followingTab'),
              })}
            />
          }
        />
      )}
    </View>
  );
}

export default memo(FollowListScreen);
