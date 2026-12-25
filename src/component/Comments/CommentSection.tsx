import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from '@react-native-vector-icons/material-design-icons';
import moment from 'moment';
import { useAuth } from '../../misc/AuthContext';
import { useLanguage } from '../../misc/LanguageContext';
import { supabase } from '../../config/supabaseClient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackNavigator } from '../../types/navigation';
import { getLevelColor } from '../../utils/LevelSystem';
import { AppText, Avatar, Button, useTheme } from '../../ui';

interface CommentRow {
  id: string;
  user_id: string;
  text: string;
  created_at: string;
  parent_id: string | null;
  profiles: { username: string; avatar_url: string | null; level: number | null } | null;
}

interface CommentSectionProps {
  contentId: string;
  contentType: 'anime' | 'movie';
}

const COOLDOWN_SECONDS = 30;
const COMMENTS_LIMIT = 50;
const COMMENTS_CACHE_TTL_MS = 30_000;
const commentsCache = new Map<string, { rows: CommentRow[]; fetchedAt: number }>();

function CommentSection({ contentId, contentType }: CommentSectionProps) {
  const { colors } = useTheme();
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackNavigator>>();
  const cacheKey = `${contentType}:${contentId}`;
  const [comments, setComments] = useState<CommentRow[]>(
    () => commentsCache.get(cacheKey)?.rows ?? [],
  );
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null);
  const [loading, setLoading] = useState(() => !commentsCache.has(cacheKey));
  const [sending, setSending] = useState(false);
  const [lastSent, setLastSent] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchComments = useCallback(
    async (force = false) => {
      if (!force) {
        const cached = commentsCache.get(cacheKey);
        if (cached && Date.now() - cached.fetchedAt < COMMENTS_CACHE_TTL_MS) {
          setComments(cached.rows);
          setLoading(false);
          return;
        }
      }

      if (!commentsCache.has(cacheKey)) {
        setLoading(true);
      }
      try {
        const { data } = await supabase
          .from('comments')
          .select('id, user_id, text, created_at, parent_id, profiles(username, avatar_url, level)')
          .eq('content_id', contentId)
          .eq('content_type', contentType)
          .order('created_at', { ascending: false })
          .limit(COMMENTS_LIMIT);
        const rows = (data as unknown as CommentRow[]) ?? [];
        commentsCache.set(cacheKey, { rows, fetchedAt: Date.now() });
        setComments(rows);
      } catch {
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, contentId, contentType],
  );

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  useEffect(() => {
    if (lastSent === 0) return;
    setCooldown(COOLDOWN_SECONDS);
    cooldownRef.current = setInterval(() => {
      const remaining = Math.max(0, COOLDOWN_SECONDS - Math.floor((Date.now() - lastSent) / 1000));
      setCooldown(remaining);
      if (remaining <= 0 && cooldownRef.current) clearInterval(cooldownRef.current);
    }, 1000);
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [lastSent]);

  const handleSend = useCallback(async () => {
    if (!user || !profile || !text.trim() || cooldown > 0) return;
    setSending(true);
    const trimmed = text.trim();
    const parentId = replyTo?.id ?? null;
    try {
      const { data: inserted, error } = await supabase
        .from('comments')
        .insert({
          user_id: user.id,
          content_id: contentId,
          content_type: contentType,
          parent_id: parentId,
          text: trimmed,
        })
        .select('id, user_id, text, created_at, parent_id')
        .single();
      if (error || !inserted) {
        ToastAndroid.show(t('comments.failed'), ToastAndroid.SHORT);
      } else {
        const newRow: CommentRow = {
          id: inserted.id,
          user_id: inserted.user_id,
          text: inserted.text,
          created_at: inserted.created_at,
          parent_id: inserted.parent_id,
          profiles: {
            username: profile.username,
            avatar_url: profile.avatar_url,
            level: profile.level ?? 1,
          },
        };
        setText('');
        setReplyTo(null);
        setLastSent(Date.now());
        setComments(prev => {
          const next = [newRow, ...prev];
          commentsCache.set(cacheKey, { rows: next, fetchedAt: Date.now() });
          return next;
        });
      }
    } catch {
      ToastAndroid.show(t('comments.failed'), ToastAndroid.SHORT);
    } finally {
      setSending(false);
    }
  }, [user, profile, text, cooldown, contentId, contentType, replyTo, cacheKey, t]);

  const handleDelete = useCallback(
    async (commentId: string) => {
      const { error } = await supabase.from('comments').delete().eq('id', commentId);
      if (!error) {
        setComments(prev => {
          const next = prev.filter(c => c.id !== commentId && c.parent_id !== commentId);
          commentsCache.set(cacheKey, { rows: next, fetchedAt: Date.now() });
          return next;
        });
      }
    },
    [cacheKey],
  );

  const topLevel = useMemo(() => comments.filter(c => c.parent_id === null), [comments]);

  const repliesMap = useMemo(() => {
    const map = new Map<string, CommentRow[]>();
    for (const c of comments) {
      if (c.parent_id) {
        const arr = map.get(c.parent_id) ?? [];
        arr.push(c);
        map.set(c.parent_id, arr);
      }
    }
    return map;
  }, [comments]);

  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 20 }}>
      <AppText variant="title2" style={{ marginBottom: 16 }}>
        {t('comments.title')} ({topLevel.length})
      </AppText>

      {!user || !profile ? (
        <Button
          title={t('auth.loginNow')}
          icon="login"
          onPress={() => navigation.navigate('LoginScreen')}
          style={{ alignSelf: 'flex-start', marginBottom: 16 }}
        />
      ) : (
        <>
          {replyTo && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: colors.surface2,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 7,
                marginBottom: 8,
                gap: 8,
              }}>
              <AppText variant="meta" color="secondary" style={{ flex: 1 }}>
                {t('comments.replyingTo', { username: replyTo.username })}
              </AppText>
              <TouchableOpacity onPress={() => setReplyTo(null)} hitSlop={8}>
                <Icon name="close" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginBottom: 12, gap: 8 }}>
            <TextInput
              style={{
                flex: 1,
                backgroundColor: colors.surface2,
                borderRadius: 20,
                paddingHorizontal: 16,
                paddingVertical: 10,
                color: colors.textPrimary,
                fontSize: 14,
                maxHeight: 100,
              }}
              placeholder={replyTo ? t('comments.replyPlaceholder') : t('comments.placeholder')}
              placeholderTextColor={colors.textMuted}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={500}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kirim"
              onPress={handleSend}
              disabled={!text.trim() || cooldown > 0 || sending}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: colors.accent,
                justifyContent: 'center',
                alignItems: 'center',
                opacity: !text.trim() || cooldown > 0 ? 0.4 : 1,
              }}>
              {sending ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : (
                <Icon name="send" size={18} color={colors.onAccent} />
              )}
            </Pressable>
          </View>
          {cooldown > 0 && (
            <AppText variant="caption" color="muted" style={{ marginBottom: 8 }}>
              {t('forum.rateLimit', { seconds: cooldown })}
            </AppText>
          )}
        </>
      )}

      {loading ? (
        <ActivityIndicator style={{ marginVertical: 20 }} color={colors.accent} />
      ) : topLevel.length === 0 ? (
        <AppText variant="body" color="muted" style={{ textAlign: 'center', marginVertical: 20 }}>
          {t('comments.noComments')}
        </AppText>
      ) : (
        topLevel.map(comment => (
          <View key={comment.id} style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => navigation.push('UserProfile', { userId: comment.user_id })}>
                <Avatar
                  size={36}
                  name={comment.profiles?.username}
                  uri={comment.profiles?.avatar_url}
                />
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => navigation.push('UserProfile', { userId: comment.user_id })}>
                  <AppText variant="bodyMedium">@{comment.profiles?.username ?? '?'}</AppText>
                </TouchableOpacity>
                <AppText
                  variant="caption"
                  style={{ color: getLevelColor(comment.profiles?.level || 1) }}>
                  Lv. {comment.profiles?.level || 1}
                </AppText>
              </View>
              <AppText variant="caption" color="muted">
                {moment(comment.created_at).fromNow()}
              </AppText>
            </View>
            <AppText variant="body" color="secondary" style={{ lineHeight: 20, marginLeft: 44 }}>
              {comment.text}
            </AppText>
            <View style={{ flexDirection: 'row', gap: 16, marginLeft: 44, marginTop: 4 }}>
              {user && profile && (
                <TouchableOpacity
                  onPress={() =>
                    setReplyTo({ id: comment.id, username: comment.profiles?.username ?? '?' })
                  }>
                  <AppText variant="meta" color="accentText" style={{ fontWeight: '600' }}>
                    {t('comments.reply')}
                  </AppText>
                </TouchableOpacity>
              )}
              {user && comment.user_id === user.id && (
                <TouchableOpacity onPress={() => handleDelete(comment.id)}>
                  <AppText variant="meta" color="danger" style={{ fontWeight: '600' }}>
                    {t('common.delete')}
                  </AppText>
                </TouchableOpacity>
              )}
            </View>

            {repliesMap.get(comment.id)?.map(reply => (
              <View
                key={reply.id}
                style={{
                  marginLeft: 36,
                  marginTop: 8,
                  paddingLeft: 12,
                  borderLeftWidth: 2,
                  borderLeftColor: colors.hairline,
                }}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => navigation.push('UserProfile', { userId: reply.user_id })}>
                    <Avatar
                      size={32}
                      name={reply.profiles?.username}
                      uri={reply.profiles?.avatar_url}
                    />
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => navigation.push('UserProfile', { userId: reply.user_id })}>
                      <AppText variant="bodyMedium">@{reply.profiles?.username ?? '?'}</AppText>
                    </TouchableOpacity>
                    <AppText
                      variant="caption"
                      style={{ color: getLevelColor(reply.profiles?.level || 1) }}>
                      Lv. {reply.profiles?.level || 1}
                    </AppText>
                  </View>
                  <AppText variant="caption" color="muted">
                    {moment(reply.created_at).fromNow()}
                  </AppText>
                </View>
                <AppText
                  variant="body"
                  color="secondary"
                  style={{ lineHeight: 20, marginLeft: 40 }}>
                  {reply.text}
                </AppText>
                {user && reply.user_id === user.id && (
                  <View style={{ flexDirection: 'row', gap: 16, marginLeft: 40, marginTop: 4 }}>
                    <TouchableOpacity onPress={() => handleDelete(reply.id)}>
                      <AppText variant="meta" color="danger" style={{ fontWeight: '600' }}>
                        {t('common.delete')}
                      </AppText>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))}
          </View>
        ))
      )}
    </View>
  );
}

export default memo(CommentSection);
