import MaterialIcons from '@react-native-vector-icons/material-icons';
import React, { memo, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLanguage } from '../../misc/LanguageContext';
import {
  formatCompactCount,
  formatRelativeTime,
  ForumCategory,
  ForumLinkedMedia,
  ForumPost,
} from '../../types/forum';
import { fetchForumFeed } from '../../utils/forumApi';
import { useAppColorScheme } from '../../misc/themeStore';

interface Props {
  linkedMedia: ForumLinkedMedia;
  defaultCategory?: ForumCategory;
  navigation: any;
  horizontalMargin?: number;
}

function MediaForumSection({
  linkedMedia,
  defaultCategory = 'general',
  navigation,
  horizontalMargin = 16,
}: Props) {
  const { t, language } = useLanguage();
  const isDark = useAppColorScheme() === 'dark';

  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPreview = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchForumFeed({
        mediaKey: linkedMedia.media_key,
        sort: 'hot',
        limit: 2,
      });
      setPosts(data);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [linkedMedia.media_key]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const handleCreateDiscussion = () => {
    navigation.navigate('ForumComposer', {
      linkedMedia,
      defaultCategory,
    });
  };

  const handleOpenFilteredForum = () => {
    navigation.navigate('Home', {
      screen: 'ForumPage',
      params: {
        filterMediaKey: linkedMedia.media_key,
        filterMediaTitle: linkedMedia.title,
      },
    });
  };

  return (
    <View
      style={[
        styles.card,
        {
          marginHorizontal: horizontalMargin,
          backgroundColor: isDark ? '#0E1014' : '#FFFFFF',
          borderColor: 'transparent',
        },
      ]}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <MaterialIcons name="forum" size={16} color="#2F6BFF" />
          <Text style={[styles.title, { color: isDark ? '#F5F7FA' : '#08090C' }]}>
            {t('forumFeed.detailSectionTitle')}
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleCreateDiscussion}
          style={styles.discussBtn}>
          <MaterialIcons name="add" size={14} color="#ffffff" />
          <Text style={styles.discussBtnText}>{t('forumFeed.detailDiscussBtn')}</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={{ paddingVertical: 14, alignItems: 'center' }}>
          <ActivityIndicator size="small" color="#2F6BFF" />
        </View>
      ) : posts.length === 0 ? (
        <Text style={{ fontSize: 12.5, color: isDark ? '#7F8796' : '#4F5663', marginTop: 4 }}>
          {t('forumFeed.detailNoThreads')}
        </Text>
      ) : (
        <View style={styles.previewList}>
          {posts.map(p => (
            <TouchableOpacity
              key={p.id}
              activeOpacity={0.75}
              onPress={() =>
                navigation.navigate('ForumPostDetail', {
                  postId: p.id,
                  initialPost: p,
                })
              }
              style={[
                styles.previewItem,
                {
                  backgroundColor: isDark ? '#16181F' : '#F7F8FA',
                  borderColor: 'transparent',
                },
              ]}>
              <Text
                style={{ fontSize: 13, fontWeight: '600', color: isDark ? '#F5F7FA' : '#08090C' }}
                numberOfLines={2}>
                {p.title}
              </Text>
              <View style={styles.previewMeta}>
                <Text style={{ fontSize: 11.5, color: '#7F8796' }}>
                  @{p.author_username} {'\u00b7'} {formatRelativeTime(p.created_at, language)}
                </Text>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#2F6BFF' }}>
                  {formatCompactCount(p.score)} pt {'\u00b7'} {p.comments_count}{' '}
                  {t('comments.title').toLowerCase()}
                </Text>
              </View>
            </TouchableOpacity>
          ))}

          <TouchableOpacity onPress={handleOpenFilteredForum} style={styles.viewAllRow}>
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#2F6BFF' }}>
              {t('forumFeed.detailViewAllBtn', { count: posts.length })}
            </Text>
            <MaterialIcons name="chevron-right" size={16} color="#2F6BFF" />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 0,
    padding: 14,
    marginTop: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  title: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  discussBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2F6BFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  discussBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '600',
  },
  previewList: {
    gap: 7,
    marginTop: 10,
  },
  previewItem: {
    padding: 11,
    borderRadius: 10,
    borderWidth: 0,
  },
  previewMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 5,
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingTop: 4,
  },
});

export default memo(MediaForumSection);
