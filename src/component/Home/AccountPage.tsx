import MaterialIcons from '@react-native-vector-icons/material-icons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { memo, useMemo, useState, useEffect, useCallback } from 'react';
import {
  ActivityIndicator,
  InteractionManager,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  RefreshControl,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackNavigator } from '../../types/navigation';
import { useAuth } from '../../misc/AuthContext';
import { useLanguage } from '../../misc/LanguageContext';
import { useLevel } from '../../misc/LevelContext';
import { getFollowCounts, FollowCounts } from '../../utils/followSystem';
import { formatExp, getLevelColor, getLevelBgColor, getLevelLabel } from '../../utils/LevelSystem';
import { LinearGradient } from 'expo-linear-gradient';
import ForumImage from '../Forum/ForumImage';
import WatchHistoryGrid from '../Profile/WatchHistoryGrid';
import { ActionRow, AppBar, EmptyState, SectionHeader, useTheme } from '../../ui';

function AccountPage() {
  const { profile, user } = useAuth();
  const { t } = useLanguage();
  const { levelData } = useLevel();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackNavigator>>();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { colors, radius, type, spacing, weight } = useTheme();

  const [followStats, setFollowStats] = useState<FollowCounts>({ followers: 0, following: 0 });
  const [refreshing, setRefreshing] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);

  useEffect(() => {
    if (!isFocused) return;
    if (!historyReady) {
      const task = InteractionManager.runAfterInteractions(() => {
        setHistoryReady(true);
      });
      return () => task.cancel();
    }
  }, [isFocused, historyReady]);

  useEffect(() => {
    if (!user || !isFocused) return;
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (cancelled) return;
      getFollowCounts(user.id).then(next => {
        if (!cancelled) {
          setFollowStats(prev =>
            prev.followers === next.followers && prev.following === next.following ? prev : next,
          );
        }
      });
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [user, isFocused]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (user) {
      await getFollowCounts(user.id, true).then(setFollowStats);
    }
    setRefreshing(false);
  }, [user]);

  const levelColor = getLevelColor(levelData.level);
  const levelBgColor = getLevelBgColor(levelData.level);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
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
        expCard: {
          backgroundColor: colors.surface2,
          borderRadius: radius.md,
          padding: spacing.lg,
          marginHorizontal: spacing.lg,
          marginTop: spacing.lg,
        },
        expHeader: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: spacing.sm,
        },
        expTitle: {
          fontSize: type.body.fontSize,
          fontWeight: weight.medium,
          color: colors.textPrimary,
        },
        expText: {
          fontSize: type.meta.fontSize,
          color: colors.textSecondary,
        },
        expBarContainer: {
          width: '100%',
          height: 6,
          backgroundColor: colors.hairline,
          borderRadius: 3,
          overflow: 'hidden',
        },
        expBarFill: { height: '100%', borderRadius: 3 },
        historySection: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
        centered: {
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: spacing.xxl,
        },
        primaryBtn: {
          marginTop: spacing.xl,
          backgroundColor: colors.accent,
          paddingHorizontal: spacing.xxl,
          paddingVertical: 12,
          borderRadius: radius.pill,
        },
        primaryBtnText: {
          color: colors.onAccent,
          fontSize: type.body.fontSize,
          fontWeight: weight.medium,
        },
        settingsBtn: {
          marginTop: spacing.xl,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.sm,
        },
        settingsText: {
          color: colors.textSecondary,
          fontSize: type.body.fontSize,
        },
        loadingWrap: { paddingVertical: 28, alignItems: 'center' },
      }),
    [colors, radius, spacing, type, weight],
  );

  if (!user) {
    return (
      <View style={styles.container}>
        <AppBar
          title={t('tabs.account')}
          right={
            <TouchableOpacity
              hitSlop={10}
              onPress={() => navigation.navigate('Utils', { screen: 'Setting' })}>
              <MaterialIcons name="settings" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          }
        />
        <View style={styles.centered}>
          <EmptyState
            icon="account-circle"
            title={t('account.notSignedIn')}
            message={t('account.signInToSync')}
          />
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.primaryBtn}
            onPress={() => navigation.navigate('LoginScreen')}>
            <Text style={styles.primaryBtnText}>{t('auth.loginNow')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={() => navigation.navigate('Utils', { screen: 'Setting' })}>
            <MaterialIcons name="settings" size={20} color={colors.textSecondary} />
            <Text style={styles.settingsText}>{t('account.settings')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AppBar
        title={t('tabs.account')}
        right={
          <TouchableOpacity
            hitSlop={10}
            onPress={() => navigation.navigate('Utils', { screen: 'Setting' })}>
            <MaterialIcons name="settings" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
        }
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
          {profile?.banner_url ? (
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
            {profile?.avatar_url ? (
              <ForumImage
                uri={profile.avatar_url}
                recyclingKey={profile.avatar_url}
                style={styles.avatar}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Text style={styles.avatarText}>
                  {(profile?.display_name || profile?.username || '?').charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.identity}>
              <Text style={styles.displayName} numberOfLines={1}>
                {profile?.display_name || profile?.username}
              </Text>
              <Text style={styles.username}>@{profile?.username}</Text>
              <View style={[styles.levelBadge, { backgroundColor: levelBgColor }]}>
                <View style={[styles.levelDot, { backgroundColor: levelColor }]} />
                <Text style={[styles.levelBadgeText, { color: levelColor }]}>
                  Lv. {levelData.level} {getLevelLabel(levelData.level)}
                </Text>
              </View>
            </View>
          </View>

          {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
        </View>

        <ActionRow
          actions={[
            {
              key: 'edit',
              icon: 'pencil',
              label: t('profile.editProfile'),
              active: true,
              onPress: () => navigation.navigate('EditProfile'),
            },
            {
              key: 'posts',
              icon: 'forum',
              label: t('forumFeed.accountMyPosts'),
              onPress: () =>
                navigation.navigate('ForumUserFeed', {
                  mode: 'user_posts',
                  userId: user.id,
                  username: profile?.username,
                }),
            },
            {
              key: 'saved',
              icon: 'bookmark-outline',
              label: t('forumFeed.accountSavedPosts'),
              onPress: () => navigation.navigate('ForumUserFeed', { mode: 'bookmarks' }),
            },
            {
              key: 'following',
              icon: 'account-plus-outline',
              label: `${followStats.following} ${t('account.following')}`,
              onPress: () =>
                navigation.navigate('FollowList', {
                  userId: user.id,
                  initialTab: 'Following',
                }),
            },
            {
              key: 'followers',
              icon: 'account-group-outline',
              label: `${followStats.followers} ${t('account.followers')}`,
              onPress: () =>
                navigation.navigate('FollowList', {
                  userId: user.id,
                  initialTab: 'Followers',
                }),
            },
          ]}
        />

        <View style={styles.expCard}>
          <View style={styles.expHeader}>
            <Text style={styles.expTitle}>{t('account.level', { level: levelData.level })}</Text>
            <Text style={styles.expText}>
              {formatExp(levelData.currentExp)} / {formatExp(levelData.expNeeded)}
            </Text>
          </View>
          <View style={styles.expBarContainer}>
            <View
              style={[
                styles.expBarFill,
                {
                  width: `${levelData.progress * 100}%`,
                  backgroundColor: levelColor,
                },
              ]}
            />
          </View>
        </View>

        <SectionHeader title={t('profile.recentWatch')} />
        <View style={styles.historySection}>
          {historyReady ? (
            <WatchHistoryGrid userId={user.id} refreshTrigger={refreshing} />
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

export default memo(AccountPage);
