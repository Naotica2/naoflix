import MaterialIcons from '@react-native-vector-icons/material-icons';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  InteractionManager,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  ToastAndroid,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ForumImageLightbox from '../component/Forum/ForumImageLightbox';
import ForumReportModal from '../component/Forum/ForumReportModal';
import { AppBar, Button, EmptyState, IconButton, SearchField } from '../ui';
import PostCard from '../component/Forum/PostCard';
import { useAuth } from '../misc/AuthContext';
import { useLanguage } from '../misc/LanguageContext';
import {
  BlockedUserProfile,
  ForumFilterCategory,
  ForumMediaItem,
  ForumPost,
  ForumSort,
} from '../types/forum';
import { HomeNavigator } from '../types/navigation';
import {
  fetchBlockedUsers,
  fetchForumFeed,
  getForumBlurNsfwPref,
  getForumCacheGeneration,
  parseFriendlyForumError,
  peekForumFeedCache,
  setForumBlurNsfwPref,
  softDeleteForumPost,
  toggleForumBookmark,
  toggleUserBlock,
  voteForumPoll,
  voteForumPost,
} from '../utils/forumApi';
import { useAppColorScheme } from '../misc/themeStore';

type Props = BottomTabScreenProps<HomeNavigator, 'ForumPage'>;

const CATEGORIES: { key: ForumFilterCategory; labelKey: string; color: string }[] = [
  { key: 'all', labelKey: 'forumFeed.catAll', color: '#2F6BFF' },
  { key: 'general', labelKey: 'forumFeed.catGeneral', color: '#8B93A3' },
  { key: 'anime', labelKey: 'forumFeed.catAnime', color: '#2F6BFF' },
  { key: 'film', labelKey: 'forumFeed.catFilm', color: '#F5A524' },
  { key: 'comics', labelKey: 'forumFeed.catComics', color: '#10B981' },
  { key: 'review', labelKey: 'forumFeed.catReview', color: '#EAB308' },
  { key: 'nobar', labelKey: 'forumFeed.catNobar', color: '#F472B6' },
];

const SORTS: { key: ForumSort; labelKey: string; icon: string }[] = [
  { key: 'hot', labelKey: 'forumFeed.sortHot', icon: 'local-fire-department' },
  { key: 'new', labelKey: 'forumFeed.sortNew', icon: 'schedule' },
  { key: 'top', labelKey: 'forumFeed.sortTop', icon: 'trending-up' },
];

const PAGE_SIZE = 15;

function ForumSkeletonCard({ isDark, width }: { isDark: boolean; width: number }) {
  const bg = isDark ? '#18181f' : '#DEE2E8';
  const cardBg = isDark ? '#050608' : '#F7F8FA';
  const border = isDark ? '#0E1014' : '#DEE2E8';
  return (
    <View
      style={{
        width: '100%',
        maxWidth: 680,
        alignSelf: 'center',
        backgroundColor: cardBg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderRadius: width >= 720 ? 12 : 0,
        borderColor: border,
        paddingHorizontal: 14,
        paddingVertical: 14,
        marginBottom: width >= 720 ? 10 : 0,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: bg }} />
        <View style={{ width: 110, height: 12, borderRadius: 6, backgroundColor: bg }} />
      </View>
      <View
        style={{ width: '86%', height: 16, borderRadius: 6, backgroundColor: bg, marginBottom: 8 }}
      />
      <View
        style={{ width: '62%', height: 12, borderRadius: 6, backgroundColor: bg, marginBottom: 12 }}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ width: 76, height: 28, borderRadius: 14, backgroundColor: bg }} />
        <View style={{ width: 58, height: 28, borderRadius: 14, backgroundColor: bg }} />
      </View>
    </View>
  );
}

function ForumPage({ navigation, route }: Props) {
  const { t } = useLanguage();
  const { user, profile } = useAuth();
  const isDark = useAppColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const isTablet = width >= 720;

  const [category, setCategory] = useState<ForumFilterCategory>('all');
  const [sort, setSort] = useState<ForumSort>('hot');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [filterMedia, setFilterMedia] = useState<{ key: string; title: string } | null>(null);

  const feedKey = `${category}:${sort}:${activeSearch}:${filterMedia?.key || ''}:${savedOnly}`;

  const [initialCachedPosts] = useState<ForumPost[] | null>(() =>
    peekForumFeedCache({
      category: 'all',
      sort: 'hot',
      limit: PAGE_SIZE,
    }),
  );

  const [posts, setPosts] = useState<ForumPost[]>(() => initialCachedPosts ?? []);
  const [loading, setLoading] = useState(() => initialCachedPosts === null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(() =>
    initialCachedPosts ? initialCachedPosts.length >= PAGE_SIZE : true,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [blurNsfw, setBlurNsfw] = useState(() => getForumBlurNsfwPref());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserProfile[]>([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);

  const [lightbox, setLightbox] = useState<{
    visible: boolean;
    images: ForumMediaItem[];
    index: number;
  }>({ visible: false, images: [], index: 0 });
  const [reportPostId, setReportPostId] = useState<string | null>(null);

  const loadingMoreRef = useRef(false);
  const requestSeqRef = useRef(0);
  const postsRef = useRef<ForumPost[]>(posts);
  const hasMoreRef = useRef(hasMore);
  const loadedKeyRef = useRef<string | null>(
    initialCachedPosts !== null ? 'all:hot:::false' : null,
  );
  const loadedGenRef = useRef<number>(initialCachedPosts !== null ? getForumCacheGeneration() : -1);

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  // Sync deep-link filter parameters pushed from MediaForumSection
  useEffect(() => {
    const params = route.params;
    if (!params) return;
    if (params.filterMediaKey) {
      setFilterMedia({
        key: params.filterMediaKey,
        title: params.filterMediaTitle || params.filterMediaKey,
      });
      setCategory('all');
    }
    if (params.initialCategory) {
      setCategory(params.initialCategory);
    }
  }, [route.params]);

  const loadFeed = useCallback(
    async (opts?: { forceRefresh?: boolean; append?: boolean }) => {
      const append = Boolean(opts?.append);
      const forceRefresh = Boolean(opts?.forceRefresh);
      if (append && (loadingMoreRef.current || !hasMoreRef.current)) return;

      const seq = ++requestSeqRef.current;
      if (append) {
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        hasMoreRef.current = true;
        setHasMore(true);
        if (!forceRefresh) {
          setLoading(true);
          setErrorMsg(null);
        }
      }

      try {
        const currentPosts = postsRef.current;
        const lastPost =
          append && currentPosts.length > 0 ? currentPosts[currentPosts.length - 1] : null;
        const cursor = lastPost
          ? {
              isPinned: lastPost.is_pinned,
              numCursor:
                sort === 'top' ? lastPost.score : sort === 'hot' ? lastPost.hot_score : null,
              tsCursor: sort === 'new' ? lastPost.created_at : null,
              id: lastPost.id,
            }
          : null;

        const fetched = await fetchForumFeed({
          category,
          sort,
          search: activeSearch || null,
          mediaKey: filterMedia?.key || null,
          bookmarkedOnly: savedOnly,
          limit: PAGE_SIZE,
          cursor,
          forceRefresh: forceRefresh && !append,
        });

        if (seq !== requestSeqRef.current) return;

        const nextHasMore = fetched.length >= PAGE_SIZE;
        hasMoreRef.current = nextHasMore;
        setHasMore(nextHasMore);
        setErrorMsg(null);
        loadedKeyRef.current = feedKey;
        loadedGenRef.current = getForumCacheGeneration();

        if (append) {
          setPosts(prev => {
            const seen = new Set(prev.map(p => p.id));
            const extra = fetched.filter(p => !seen.has(p.id));
            return [...prev, ...extra];
          });
        } else {
          setPosts(fetched);
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (!append) {
          setErrorMsg(parseFriendlyForumError(err));
        } else {
          ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    },
    [activeSearch, category, feedKey, filterMedia?.key, savedOnly, sort],
  );

  // Sync only when filters/sort change or cache was invalidated elsewhere
  useFocusEffect(
    useCallback(() => {
      const nextBlur = getForumBlurNsfwPref();
      setBlurNsfw(prev => (prev === nextBlur ? prev : nextBlur));

      const currentGen = getForumCacheGeneration();
      if (loadedKeyRef.current === feedKey && loadedGenRef.current === currentGen) {
        return;
      }

      const cached = peekForumFeedCache({
        category,
        sort,
        search: activeSearch || null,
        mediaKey: filterMedia?.key || null,
        bookmarkedOnly: savedOnly,
        limit: PAGE_SIZE,
      });

      if (cached !== null) {
        loadedKeyRef.current = feedKey;
        loadedGenRef.current = currentGen;
        const nextHasMore = cached.length >= PAGE_SIZE;
        hasMoreRef.current = nextHasMore;
        setHasMore(nextHasMore);
        setPosts(prev => (prev === cached ? prev : cached));
        setLoading(false);
        return;
      }

      let cancelled = false;
      const task = InteractionManager.runAfterInteractions(() => {
        if (!cancelled) {
          loadFeed({ forceRefresh: false, append: false });
        }
      });
      return () => {
        cancelled = true;
        task.cancel();
      };
    }, [activeSearch, category, feedKey, filterMedia?.key, loadFeed, savedOnly, sort]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setHasMore(true);
    loadFeed({ forceRefresh: true, append: false });
  }, [loadFeed]);

  const requireAuth = useCallback(() => {
    if (user && profile) return true;
    ToastAndroid.show(t('forumFeed.loginToVote'), ToastAndroid.SHORT);
    (navigation as any).navigate(user ? 'UsernameSetupScreen' : 'LoginScreen');
    return false;
  }, [navigation, profile, t, user]);

  const handleVotePost = useCallback(
    async (postId: string, nextValue: -1 | 0 | 1) => {
      if (!requireAuth()) return;

      const snapshot = postsRef.current;
      setPosts(prev =>
        prev.map(p => {
          if (p.id !== postId) return p;
          const oldVote = p.my_vote || 0;
          const diff = nextValue - oldVote;
          return {
            ...p,
            my_vote: nextValue,
            score: p.score + diff,
            upvotes_count: p.upvotes_count + (nextValue === 1 ? 1 : 0) - (oldVote === 1 ? 1 : 0),
            downvotes_count:
              p.downvotes_count + (nextValue === -1 ? 1 : 0) - (oldVote === -1 ? 1 : 0),
          };
        }),
      );

      try {
        const res = await voteForumPost(postId, nextValue);
        loadedGenRef.current = getForumCacheGeneration();
        setPosts(prev =>
          prev.map(p =>
            p.id === postId
              ? {
                  ...p,
                  score: res.score,
                  upvotes_count: res.upvotes_count,
                  downvotes_count: res.downvotes_count,
                  my_vote: res.my_vote,
                }
              : p,
          ),
        );
      } catch (err) {
        setPosts(snapshot);
        ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
      }
    },
    [requireAuth],
  );

  const handleVotePoll = useCallback(
    async (postId: string, optionIndex: number) => {
      if (!requireAuth()) return;
      try {
        const res = await voteForumPoll(postId, optionIndex);
        loadedGenRef.current = getForumCacheGeneration();
        setPosts(prev =>
          prev.map(p =>
            p.id === postId
              ? {
                  ...p,
                  poll_tallies: res.poll_tallies,
                  my_poll_option: res.my_poll_option,
                }
              : p,
          ),
        );
      } catch (err) {
        ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
      }
    },
    [requireAuth],
  );

  const handleToggleBookmark = useCallback(
    async (postId: string) => {
      if (!requireAuth()) return;
      const snapshot = postsRef.current;
      setPosts(prev =>
        prev.map(p => (p.id === postId ? { ...p, is_bookmarked: !p.is_bookmarked } : p)),
      );
      try {
        const saved = await toggleForumBookmark(postId);
        loadedGenRef.current = getForumCacheGeneration();
        setPosts(prev => {
          const next = prev.map(p => (p.id === postId ? { ...p, is_bookmarked: saved } : p));
          return savedOnly ? next.filter(p => p.is_bookmarked) : next;
        });
      } catch (err) {
        setPosts(snapshot);
        ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
      }
    },
    [requireAuth, savedOnly],
  );

  const handleBlockAuthor = useCallback(
    (authorId: string, username: string) => {
      if (!requireAuth()) return;
      Alert.alert(t('forumFeed.blockConfirmTitle', { username }), t('forumFeed.blockConfirmDesc'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('forumFeed.menuBlockUser', { username }),
          style: 'destructive',
          onPress: async () => {
            try {
              await toggleUserBlock(authorId);
              loadedGenRef.current = getForumCacheGeneration();
              setPosts(prev => prev.filter(p => p.author_id !== authorId));
              ToastAndroid.show(t('forumFeed.blockedToast', { username }), ToastAndroid.SHORT);
            } catch (err) {
              ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
            }
          },
        },
      ]);
    },
    [requireAuth, t],
  );

  const handleDeletePost = useCallback(
    (post: ForumPost) => {
      Alert.alert(t('forumFeed.menuDelete'), t('forumFeed.deletePostConfirm'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await softDeleteForumPost(post.id);
              loadedGenRef.current = getForumCacheGeneration();
              setPosts(prev => prev.filter(p => p.id !== post.id));
            } catch (err) {
              ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
            }
          },
        },
      ]);
    },
    [t],
  );

  const handleOpenSettings = useCallback(async () => {
    setSettingsOpen(true);
    if (!user) {
      setBlockedUsers([]);
      return;
    }
    setLoadingBlocked(true);
    try {
      const list = await fetchBlockedUsers();
      setBlockedUsers(list);
    } catch {
      setBlockedUsers([]);
    } finally {
      setLoadingBlocked(false);
    }
  }, [user]);

  const handleToggleBlurPref = useCallback(async (val: boolean) => {
    setBlurNsfw(val);
    await setForumBlurNsfwPref(val);
  }, []);

  const handleUnblockUser = useCallback(
    async (target: BlockedUserProfile) => {
      try {
        await toggleUserBlock(target.id);
        setBlockedUsers(prev => prev.filter(u => u.id !== target.id));
        ToastAndroid.show(
          t('forumFeed.unblockedToast', { username: target.username }),
          ToastAndroid.SHORT,
        );
        loadFeed({ forceRefresh: true, append: false });
      } catch (err) {
        ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
      }
    },
    [loadFeed, t],
  );

  const handleOpenComposer = useCallback(() => {
    if (!requireAuth()) return;
    const matchedLinkedMedia = filterMedia
      ? postsRef.current.find(p => p.linked_media?.media_key === filterMedia.key)?.linked_media
      : undefined;
    (navigation as any).navigate('ForumComposer', {
      linkedMedia: matchedLinkedMedia,
      defaultCategory: category === 'all' ? 'general' : category,
    });
  }, [category, filterMedia, navigation, requireAuth]);

  const handlePressPost = useCallback(
    (post: ForumPost) => {
      (navigation as any).navigate('ForumPostDetail', {
        postId: post.id,
        initialPost: post,
      });
    },
    [navigation],
  );

  const handleOpenLightbox = useCallback((images: ForumMediaItem[], index: number) => {
    setLightbox({ visible: true, images, index });
  }, []);

  const handleCloseLightbox = useCallback(() => {
    setLightbox(prev => ({ ...prev, visible: false }));
  }, []);

  const handleReportPost = useCallback(
    (postId: string) => {
      if (!requireAuth()) return;
      setReportPostId(postId);
    },
    [requireAuth],
  );

  const handleCloseReport = useCallback(() => {
    setReportPostId(null);
  }, []);

  const handleFilterMedia = useCallback((mediaKey: string, title: string) => {
    setFilterMedia({ key: mediaKey, title });
    setCategory('all');
  }, []);

  const keyExtractor = useCallback((item: ForumPost) => item.id, []);

  const handleEndReached = useCallback(() => {
    if (!loading && !refreshing && hasMore) {
      loadFeed({ append: true });
    }
  }, [hasMore, loadFeed, loading, refreshing]);

  const renderPost = useCallback(
    ({ item }: { item: ForumPost }) => (
      <PostCard
        post={item}
        currentUserId={user?.id}
        blurNsfw={blurNsfw}
        isDark={isDark}
        isTablet={isTablet}
        navigation={navigation}
        onPressPost={handlePressPost}
        onVotePost={handleVotePost}
        onVotePoll={handleVotePoll}
        onToggleBookmark={handleToggleBookmark}
        onOpenLightbox={handleOpenLightbox}
        onReportPost={handleReportPost}
        onBlockAuthor={handleBlockAuthor}
        onDeletePost={handleDeletePost}
        onFilterMedia={handleFilterMedia}
      />
    ),
    [
      blurNsfw,
      handleBlockAuthor,
      handleDeletePost,
      handleFilterMedia,
      handleOpenLightbox,
      handlePressPost,
      handleReportPost,
      handleToggleBookmark,
      handleVotePoll,
      handleVotePost,
      isDark,
      isTablet,
      navigation,
      user?.id,
    ],
  );

  const headerChromeBg = isDark ? '#050608' : '#F7F8FA';
  const surfaceBg = isDark ? '#050608' : '#F7F8FA';
  const borderCol = isDark ? '#22252E' : '#DEE2E8';

  const ListHeader = useMemo(
    () => (
      <View
        style={{
          width: '100%',
          maxWidth: 680,
          alignSelf: 'center',
          paddingTop: 6,
          paddingBottom: 6,
        }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 14,
            gap: 7,
            paddingBottom: 8,
          }}>
          {CATEGORIES.map(cat => {
            const active = category === cat.key && !savedOnly;
            return (
              <TouchableOpacity
                key={cat.key}
                activeOpacity={0.75}
                onPress={() => {
                  setSavedOnly(false);
                  setCategory(cat.key);
                }}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: active ? '#2F6BFF' : isDark ? '#141419' : '#FFFFFF',
                    borderColor: active ? '#2F6BFF' : borderCol,
                  },
                ]}>
                {!active && <View style={[styles.catDot, { backgroundColor: cat.color }]} />}
                <Text
                  maxFontSizeMultiplier={1.15}
                  style={{
                    fontSize: isCompact ? 11.5 : 12.5,
                    fontWeight: active ? '700' : '600',
                    color: active ? '#ffffff' : isDark ? '#A7AEBB' : '#4F5663',
                  }}>
                  {t(cat.labelKey as any)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View
          style={[
            styles.sortBar,
            {
              backgroundColor: surfaceBg,
              borderTopColor: borderCol,
              borderBottomColor: borderCol,
              borderRadius: width >= 720 ? 10 : 0,
              borderLeftWidth: width >= 720 ? StyleSheet.hairlineWidth : 0,
              borderRightWidth: width >= 720 ? StyleSheet.hairlineWidth : 0,
            },
          ]}>
          <View style={styles.sortLeftGroup}>
            {SORTS.map(s => {
              const active = sort === s.key;
              return (
                <TouchableOpacity
                  key={s.key}
                  activeOpacity={0.75}
                  onPress={() => setSort(s.key)}
                  style={[
                    styles.sortBtn,
                    active && {
                      backgroundColor: isDark ? 'rgba(47,107,255,0.16)' : 'rgba(47,107,255,0.1)',
                    },
                  ]}>
                  <MaterialIcons
                    name={s.icon as any}
                    size={15}
                    color={active ? '#2F6BFF' : isDark ? '#7F8796' : '#4F5663'}
                  />
                  <Text
                    maxFontSizeMultiplier={1.15}
                    style={{
                      fontSize: 12.5,
                      fontWeight: active ? '700' : '600',
                      color: active ? '#2F6BFF' : isDark ? '#A7AEBB' : '#4F5663',
                    }}>
                    {t(s.labelKey as any)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              if (!savedOnly && !requireAuth()) return;
              setSavedOnly(prev => !prev);
            }}
            style={[
              styles.savedBtn,
              {
                borderColor: savedOnly ? '#2F6BFF' : borderCol,
                backgroundColor: savedOnly
                  ? isDark
                    ? 'rgba(47,107,255,0.16)'
                    : 'rgba(47,107,255,0.1)'
                  : 'transparent',
              },
            ]}>
            <MaterialIcons
              name={savedOnly ? 'bookmark' : 'bookmark-border'}
              size={15}
              color={savedOnly ? '#2F6BFF' : isDark ? '#A7AEBB' : '#4F5663'}
            />
            <Text
              maxFontSizeMultiplier={1.1}
              style={{
                fontSize: 12,
                fontWeight: '600',
                color: savedOnly ? '#2F6BFF' : isDark ? '#A7AEBB' : '#4F5663',
              }}>
              {t('forumFeed.savedOnly')}
            </Text>
          </TouchableOpacity>
        </View>

        {filterMedia && (
          <View
            style={[
              styles.filterBanner,
              {
                backgroundColor: isDark ? 'rgba(47,107,255,0.12)' : '#E7EDFF',
                borderColor: isDark ? 'rgba(47,107,255,0.35)' : '#C7D7FF',
              },
            ]}>
            <MaterialIcons name="filter-list" size={16} color="#2F6BFF" />
            <Text
              style={{
                flex: 1,
                fontSize: 12.5,
                fontWeight: '600',
                color: isDark ? '#7FB0FF' : '#1e40af',
              }}
              numberOfLines={1}>
              {t('forumFeed.filteredByTitle', { title: filterMedia.title })}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setFilterMedia(null);
                (navigation as any).setParams({
                  filterMediaKey: undefined,
                  filterMediaTitle: undefined,
                });
              }}
              style={styles.filterResetBtn}>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#2F6BFF' }}>
                {t('forumFeed.clearFilter')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    ),
    [
      borderCol,
      category,
      filterMedia,
      isCompact,
      isDark,
      navigation,
      requireAuth,
      savedOnly,
      sort,
      surfaceBg,
      t,
      width,
    ],
  );

  return (
    <View style={[styles.container, { backgroundColor: headerChromeBg }]}>
      <AppBar
        title={t('forumFeed.title')}
        right={
          <>
            <IconButton
              icon={searchOpen ? 'close' : 'magnify'}
              accessibilityLabel={t('common.search')}
              onPress={() => {
                if (searchOpen && activeSearch) {
                  setSearchDraft('');
                  setActiveSearch('');
                }
                setSearchOpen(prev => !prev);
              }}
            />
            <IconButton
              icon="tune"
              accessibilityLabel={t('forumFeed.title')}
              onPress={handleOpenSettings}
            />
          </>
        }
      />
      {searchOpen && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 16,
            paddingBottom: 8,
          }}>
          <View style={{ flex: 1 }}>
            <SearchField
              value={searchDraft}
              onChangeText={setSearchDraft}
              onSubmit={() => setActiveSearch(searchDraft.trim())}
              onClear={() => {
                setSearchDraft('');
                setActiveSearch('');
              }}
              placeholder={t('forumFeed.searchPlaceholder')}
              autoFocus
            />
          </View>
          <Button
            title={t('common.search')}
            size="sm"
            onPress={() => setActiveSearch(searchDraft.trim())}
          />
        </View>
      )}

      {loading && posts.length === 0 ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
          {ListHeader}
          <ForumSkeletonCard isDark={isDark} width={width} />
          <ForumSkeletonCard isDark={isDark} width={width} />
          <ForumSkeletonCard isDark={isDark} width={width} />
        </ScrollView>
      ) : (
        <FlashList
          data={posts}
          keyExtractor={keyExtractor}
          extraData={`${isDark}-${blurNsfw}-${isTablet}`}
          renderItem={renderPost}
          ListHeaderComponent={ListHeader}
          drawDistance={450}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.45}
          contentContainerStyle={{
            paddingBottom: insets.bottom + 84,
            paddingHorizontal: isTablet ? 14 : 0,
          }}
          ListEmptyComponent={
            <EmptyState
              icon={errorMsg ? 'wifi-off' : 'forum-outline'}
              title={errorMsg ? t('common.error') : t('forumFeed.emptyTitle')}
              message={
                errorMsg
                  ? t('forumFeed.errorLoad')
                  : filterMedia
                    ? t('forumFeed.emptyFilterDesc', { title: filterMedia.title })
                    : t('forumFeed.emptyDesc')
              }
              actionLabel={errorMsg ? t('common.retry') : t('forumFeed.composerTitle')}
              onAction={errorMsg ? handleRefresh : handleOpenComposer}
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: 18, alignItems: 'center' }}>
                <ActivityIndicator size="small" color="#2F6BFF" />
              </View>
            ) : null
          }
        />
      )}

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={handleOpenComposer}
        style={[
          styles.composeFab,
          {
            bottom: 14,
            right: 16,
          },
        ]}>
        <MaterialIcons name="edit" size={18} color="#ffffff" />
        <Text maxFontSizeMultiplier={1.1} style={styles.composeFabText}>
          {t('forumFeed.newPost')}
        </Text>
      </TouchableOpacity>

      {settingsOpen && (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setSettingsOpen(false)}>
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setSettingsOpen(false)}
            style={styles.modalBackdrop}>
            <TouchableOpacity
              activeOpacity={1}
              style={[styles.modalCard, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: isDark ? '#F5F7FA' : '#08090C' }]}>
                  {t('forumFeed.title')}
                </Text>
                <TouchableOpacity onPress={() => setSettingsOpen(false)} hitSlop={10}>
                  <MaterialIcons name="close" size={20} color="#7F8796" />
                </TouchableOpacity>
              </View>

              <View style={[styles.settingRow, { borderColor: borderCol }]}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '600',
                      color: isDark ? '#F5F7FA' : '#08090C',
                    }}>
                    {blurNsfw ? t('forumFeed.blurNsfwOn') : t('forumFeed.blurNsfwOff')}
                  </Text>
                  <Text style={{ fontSize: 12, color: '#7F8796', marginTop: 2 }}>
                    {t('forumFeed.nsfwRevealHint')}
                  </Text>
                </View>
                <Switch
                  value={blurNsfw}
                  onValueChange={handleToggleBlurPref}
                  trackColor={{ false: '#3f3f46', true: '#2F6BFF' }}
                  thumbColor="#ffffff"
                />
              </View>

              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '600',
                  color: isDark ? '#A7AEBB' : '#4F5663',
                  marginTop: 14,
                  marginBottom: 8,
                }}>
                {t('forumFeed.blockedUsersBtn', { count: blockedUsers.length })}
              </Text>

              {loadingBlocked ? (
                <ActivityIndicator size="small" color="#2F6BFF" style={{ marginVertical: 14 }} />
              ) : blockedUsers.length === 0 ? (
                <Text style={{ fontSize: 12.5, color: '#7F8796', paddingVertical: 8 }}>
                  {t('forumFeed.blockedUsersEmpty')}
                </Text>
              ) : (
                <ScrollView style={{ maxHeight: 210 }}>
                  {blockedUsers.map(u => (
                    <View key={u.id} style={[styles.blockedRow, { borderBottomColor: borderCol }]}>
                      <Text
                        style={{ flex: 1, fontSize: 13.5, color: isDark ? '#F5F7FA' : '#08090C' }}
                        numberOfLines={1}>
                        @{u.username}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleUnblockUser(u)}
                        style={styles.unblockBtn}>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#2F6BFF' }}>
                          {t('forumFeed.unblockBtn')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      )}

      {lightbox.visible && (
        <ForumImageLightbox
          visible
          images={lightbox.images}
          initialIndex={lightbox.index}
          onClose={handleCloseLightbox}
        />
      )}

      {Boolean(reportPostId) && (
        <ForumReportModal
          visible
          targetType="post"
          targetId={reportPostId}
          onClose={handleCloseReport}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  topBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  headerTitle: {
    fontWeight: '600',
    letterSpacing: 0,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  searchInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    height: 40,
    gap: 7,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  searchSubmitBtn: {
    backgroundColor: '#2F6BFF',
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  catDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sortLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  savedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginTop: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  filterResetBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  emptyActionBtn: {
    marginTop: 14,
    backgroundColor: '#2F6BFF',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
  },
  composeFab: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2F6BFF',
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 21,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  composeFabText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  blockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  unblockBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(47,107,255,0.12)',
  },
});

export default memo(ForumPage);
