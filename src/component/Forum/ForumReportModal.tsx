import MDIcon from '@react-native-vector-icons/material-design-icons';
import React, { memo, useState } from 'react';
import { Pressable, TextInput, ToastAndroid, View } from 'react-native';
import { useLanguage } from '../../misc/LanguageContext';
import { ForumReportReason } from '../../types/forum';
import { parseFriendlyForumError, reportForumItem } from '../../utils/forumApi';
import { AppText, Button, Sheet, useTheme } from '../../ui';

interface Props {
  visible: boolean;
  targetType: 'post' | 'comment';
  targetId: string | null;
  onClose: () => void;
}

const REASONS: { key: ForumReportReason; labelKey: string }[] = [
  { key: 'spoiler', labelKey: 'forumFeed.reportReasonSpoiler' },
  { key: 'nsfw', labelKey: 'forumFeed.reportReasonNsfw' },
  { key: 'spam', labelKey: 'forumFeed.reportReasonSpam' },
  { key: 'harassment', labelKey: 'forumFeed.reportReasonHarassment' },
  { key: 'other', labelKey: 'forumFeed.reportReasonOther' },
];

function ForumReportModal({ visible, targetType, targetId, onClose }: Props) {
  const { t } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const [reason, setReason] = useState<ForumReportReason>('spoiler');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!targetId || submitting) return;
    setSubmitting(true);
    try {
      const outcome = await reportForumItem({
        targetType,
        targetId,
        reason,
        details: details.trim() || undefined,
      });
      ToastAndroid.show(
        outcome === 'already_reported'
          ? t('forumFeed.reportAlready')
          : t('forumFeed.reportSubmitted'),
        ToastAndroid.SHORT,
      );
      setDetails('');
      onClose();
    } catch (err) {
      ToastAndroid.show(parseFriendlyForumError(err), ToastAndroid.SHORT);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('forumFeed.reportTitle')}>
      <AppText variant="body" color="secondary" style={{ marginBottom: spacing.md }}>
        {t('forumFeed.reportSubtitle')}
      </AppText>

      <View style={{ gap: 8 }}>
        {REASONS.map(r => {
          const selected = reason === r.key;
          return (
            <Pressable
              key={r.key}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setReason(r.key)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingHorizontal: 12,
                paddingVertical: 11,
                borderRadius: radius.sm,
                backgroundColor: selected ? colors.accentSoft : colors.surface2,
                borderWidth: 1,
                borderColor: selected ? 'rgba(47,107,255,0.35)' : 'transparent',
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
                  fontWeight: selected ? '600' : '400',
                  flex: 1,
                }}>
                {t(r.labelKey as any)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        value={details}
        onChangeText={setDetails}
        placeholder={t('forumFeed.reportDetailsPlaceholder')}
        placeholderTextColor={colors.textMuted}
        multiline
        maxLength={350}
        style={{
          marginTop: spacing.md,
          minHeight: 88,
          borderRadius: radius.sm,
          backgroundColor: colors.surface2,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          color: colors.textPrimary,
          fontSize: 14,
          textAlignVertical: 'top',
        }}
      />

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          gap: 10,
          marginTop: spacing.lg,
        }}>
        <Button title={t('common.cancel')} variant="ghost" onPress={onClose} />
        <Button
          title={t('forumFeed.reportSubmit')}
          loading={submitting}
          disabled={submitting}
          onPress={handleSubmit}
        />
      </View>
    </Sheet>
  );
}

export default memo(ForumReportModal);
