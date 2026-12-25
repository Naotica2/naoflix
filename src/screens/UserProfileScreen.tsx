import React, { memo, useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  InteractionManager,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from '@react-native-vector-icons/material-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackNavigator } from '../types/navigation';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../misc/AuthContext';
import { tSync, useLanguage } from '../misc/LanguageContext';
import { getLevelColor, getLevelBgColor, getLevelLabel } from '../utils/LevelSystem';
import {
  getFollowCounts,
  isFollowing,
  followUser,
  unfollowUser,
  FollowCounts,
} from '../utils/followSystem';
import { LinearGradient } from 'expo-linear-gradient';
import ForumImage from '../component/Forum/ForumImage';
import WatchHistoryGrid from '../component/Profile/WatchHistoryGrid';
import { ActionRow, AppBar, EmptyState, SectionHeader, useTheme } from '../ui';

type UserProfileRouteProp = RouteProp<RootStackNavigator, 'UserProfile'>;

interface ProfileData {
  id: string;
  username: string;
  display_name: string | null;
  bio: string;
  avatar_url: string | null;
  banner_url: string | null;
  level: number;
}

function UserProfileScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackNavigator>>();
  const route = useRoute<UserProfileRouteProp>();
  const targetUserId = route.params.userId;
  const { colors, spacing, radius, type, weight } = useTheme();
  const insets = useSafeAreaInsets();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  const [followStats, setFollowStats] = useState<FollowCounts>({ followers: 0, following: 0 });
  const [isFollowedByMe, setIsFollowedByMe] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [msgLoading, setMsgLoading] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);

  const fetchProfileData = useCallback(
    async (forceRefresh = false, isCancelled?: () => boolean) => {
      if (!forceRefresh) setLoading(true);
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, username, display_name, bio, avatar_url, banner_url, level')
          .eq('id', targetUserId)
          .single();

        if (isCancelled?.()) return;
        if (error) throw error;
        setProfile(data);

        const counts = await getFollowCounts(targetUserId, forceRefresh);
        if (isCancelled?.()) return;
        setFollowStats(prev =>
          prev.followers === counts.followers && prev.following === counts.following
            ? prev
            : counts,
        );

        if (user) {
          const following = await isFollowing(user.id, targetUserId);
          if (!isCancelled?.()) {
            setIsFollowedByMe(following);
          }
        }
      } catch (e) {
        if (!isCancelled?.()) {
          console.warn('Failed to fetch user profile:', e);
        }
      } finally {
        if (!isCancelled?.()) {
          setLoading(false);
        }
      }
    },
    [targetUserId, user],
  );

  useEffect(() => {
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      setHistoryReady(true);
      fetchProfileData(false, () => cancelled);
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [fetchProfileData, navigation, targetUserId, user]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchProfileData(true);
    setRefreshing(false);
  }, [fetchProfileData]);

  const handleFollowToggle = async () => {
    if (!user) {
      navigation.navigate('LoginScreen');
      return;
    }

    setFollowLoading(true);
    try {
      if (isFollowedByMe) {
        const success = await unfollowUser(user.id, targetUserId);
        if (success) {
          setIsFollowedByMe(false);
          setFollowStats(prev => ({ ...prev, followers: Math.max(0, prev.followers - 1) }));
        }
      } else {
        const success = await followUser(user.id, targetUserId);
        if (success) {
          setIsFollowedByMe(true);
          setFollowStats(prev => ({ ...prev, followers: prev.followers + 1 }));
        }
      }
    } finally {
      setFollowLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!user) {
      navigation.navigate('LoginScreen');
      return;
    }
    setMsgLoading(true);
    try {
      const { data, error } = await supabase
        .from('dm_channels')
        .select('id, status')
        .or(
          `and(sender_id.eq.${user.id},receiver_id.eq.${targetUserId}),and(sender_id.eq.${targetUserId},receiver_id.eq.${user.id})`,
        )
        .maybeSingle();

      if (error && error.code !== 'PGRST116') throw error;

      if (data) {
        navigation.navigate('DMChat', {
          channelId: data.id,
          receiverId: targetUserId,
          username: profile?.display_name || profile?.username || tSync('common.user'),
          partnerAvatar: profile?.avatar_url,
        });
      } else {
        const { data: newChannel, error: insertError } = await supabase
          .from('dm_channels')
          .insert({
            sender_id: user.id,
            receiver_id: targetUserId,
            status: 'pending',
          })
          .select('id')
          .single();

        if (insertError) throw insertError;

        navigation.navigate('DMChat', {
          channelId: newChannel.id,
          receiverId: targetUserId,
          username: profile?.display_name || profile?.username || tSync('common.user'),
          partnerAvatar: profile?.avatar_url,
        });
      }
    } catch (e) {
      console.warn('Error starting DM:', e);
    } finally {
      setMsgLoading(false);
    }
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
        centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
        bannerWrap: {
          height: 148,
          marginHorizontal: spacing.lg,
          borderRadius: radius.lg,
          overflow: 'hidden',
          backgroundColor: colors.surface1,
        },
        bannerImg: { width: '100%', height: '100%' },
        header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
        avatarRow: { flexDirection: 'row', alignItems: 'center' },
        avatar: {
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: colors.surface2,
        },
        avatarPlaceholder: { justifyContent: 'center', alignItems: 'center' },
        avatarText: {
          fontSize: 28,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        identity: { flex: 1, marginLeft: spacing.md },
        displayName: {
          fontSize: type.title1.fontSize,
          lineHeight: type.title1.lineHeight,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        username: {
          fontSize: type.meta.fontSize,
          color: colors.textSecondary,
          marginTop: 2,
        },
        bio: {
          fontSize: type.body.fontSize,
          lineHeight: type.body.lineHeight,
          color: colors.textSecondary,
          marginTop: spacing.sm,
        },
        levelBadge: {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          paddingHorizontal: spacing.sm,
          paddingVertical: 4,
          borderRadius: radius.pill,
          gap: 6,
          marginTop: spacing.sm,
        },
        levelDot: { width: 8, height: 8, borderRadius: 4 },
        levelBadgeText: { fontSize: type.meta.fontSize, fontWeight: weight.medium },
        historySection: { paddingHorizontal: spacing.lg },
        loadingWrap: { paddingVertical: 28, alignItems: 'center' },
        backBtn: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
        },
        backText: { color: colors.accent, fontSize: type.body.fontSize, fontWeight: weight.medium },
      }),
    [colors, spacing, radius, type, weight],
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.container}>
        <AppBar showBack onBack={() => navigation.goBack()} />
        <View style={styles.centered}>
          <EmptyState icon="alert-circle-outline" title={t('profile.userNotFound')} />
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <MaterialIcons name="arrow-back" size={18} color={colors.accent} />
            <Text style={styles.backText}>{t('common.back')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const levelColor = getLevelColor(profile.level);
  const levelBgColor = getLevelBgColor(profile.level);

  return (
    <View style={styles.container}>
      <AppBar
        showBack
        onBack={() => navigation.goBack()}
        title={profile.display_name || profile.username}
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 100 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }>
        <View style={styles.bannerWrap}>
          {profile.banner_url ? (
            <ForumImage
              uri={profile.banner_url}
              recyclingKey={profile.banner_url}
              style={styles.bannerImg}
            />
          ) : (
            <LinearGradient
              colors={['#12213D', '#0B1220', '#050608']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          <LinearGradient
            colors={['rgba(5,6,8,0.05)', 'rgba(5,6,8,0.45)', 'rgba(5,6,8,0.82)']}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        </View>
        <View style={styles.header}>
          <View style={styles.avatarRow}>
            {profile.avatar_url ? (
              <ForumImage
                uri={profile.avatar_url}
                recyclingKey={profile.avatar_url}
                style={styles.avatar}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Text style={styles.avatarText}>
                  {(profile.display_name || profile.username || '?').charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.identity}>
              <Text style={styles.displayName} numberOfLines={1}>
                {profile.display_name || profile.username}
              </Text>
              <Text style={styles.username}>@{profile.username}</Text>
              <View style={[styles.levelBadge, { backgroundColor: levelBgColor }]}>
                <View style={[styles.levelDot, { backgroundColor: levelColor }]} />
                <Text style={[styles.levelBadgeText, { color: levelColor }]}>
                  Lv. {profile.level} {getLevelLabel(profile.level)}
                </Text>
              </View>
            </View>
          </View>

          {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
        </View>

        <ActionRow
          actions={[
            {
              key: 'follow',
              icon: isFollowedByMe ? 'check' : 'account-plus-outline',
              label: isFollowedByMe ? t('profile.following') : t('profile.follow'),
              active: isFollowedByMe,
              onPress: followLoading ? undefined : handleFollowToggle,
            },
            ...(isFollowedByMe
              ? [
                  {
                    key: 'message',
                    icon: 'chat',
                    label: t('tabs.messages'),
                    onPress: msgLoading ? undefined : handleSendMessage,
                  },
                ]
              : []),
            {
              key: 'following',
              icon: 'account-plus-outline',
              label: `${followStats.following} ${t('account.following')}`,
              onPress: () =>
                navigation.navigate('FollowList', {
                  userId: profile.id,
                  initialTab: 'Following',
                }),
            },
            {
              key: 'followers',
              icon: 'account-group-outline',
              label: `${followStats.followers} ${t('account.followers')}`,
              onPress: () =>
                navigation.navigate('FollowList', {
                  userId: profile.id,
                  initialTab: 'Followers',
                }),
            },
            {
              key: 'posts',
              icon: 'forum',
              label: t('forumFeed.accountMyPosts'),
              onPress: () =>
                navigation.navigate('ForumUserFeed', {
                  mode: 'user_posts',
                  userId: profile.id,
                  username: profile.username,
                }),
            },
          ]}
        />

        <SectionHeader title={t('profile.recentWatch')} />
        <View style={styles.historySection}>
          {historyReady ? (
            <WatchHistoryGrid userId={profile.id} refreshTrigger={refreshing} />
          ) : (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

export default memo(UserProfileScreen);
