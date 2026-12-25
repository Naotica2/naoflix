import React, { memo, useState, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import MaterialIcons from '@react-native-vector-icons/material-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackNavigator } from '../types/navigation';
import { supabase } from '../config/supabaseClient';
import { getLevelColor } from '../utils/LevelSystem';
import { useLanguage } from '../misc/LanguageContext';
import ForumImage from '../component/Forum/ForumImage';
import { EmptyState, SearchField, useTheme } from '../ui';

interface UserSearchResult {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  level: number;
}

function SearchUsersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackNavigator>>();
  const { t } = useLanguage();
  const { colors, spacing, type, weight } = useTheme();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      searchUsers(trimmed);
    }, 500);

    return () => clearTimeout(timer);
  }, [query]);

  const searchUsers = async (searchTerm: string) => {
    if (searchTerm.trim().length < 2) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, level')
        .or(`username.ilike.%${searchTerm}%,display_name.ilike.%${searchTerm}%`)
        .limit(20);

      if (error) throw error;
      setResults(data || []);
    } catch (e) {
      console.warn('Failed to search users:', e);
    } finally {
      setLoading(false);
    }
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
        searchWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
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

  const keyExtractor = useCallback((item: UserSearchResult) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: UserSearchResult }) => {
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
      <View style={styles.searchWrap}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={12}
            style={{ width: 36, height: 44, justifyContent: 'center', alignItems: 'center' }}>
            <MaterialIcons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <SearchField
              value={query}
              onChangeText={setQuery}
              onClear={() => setQuery('')}
              placeholder={t('profile.searchUsersPlaceholder')}
              autoFocus
            />
          </View>
        </View>
      </View>

      {loading && results.length === 0 ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={
            query.trim().length === 1 && !loading ? (
              <EmptyState icon="account-search-outline" title={t('profile.searchUsersPrompt')} />
            ) : query.trim().length >= 2 && !loading ? (
              <EmptyState icon="account-search-outline" title={t('profile.searchUsersEmpty')} />
            ) : null
          }
        />
      )}
    </View>
  );
}

export default memo(SearchUsersScreen);
