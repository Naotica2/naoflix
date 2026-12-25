import React, { memo, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  ToastAndroid,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import MaterialIcons from '@react-native-vector-icons/material-icons';
import * as DocumentPicker from 'expo-document-picker';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../misc/AuthContext';
import { tSync, useLanguage } from '../misc/LanguageContext';
import { uploadAvatar, uploadBanner } from '../utils/profileStorage';
import { useTheme } from '../ui';

const AVATAR_SIZE = 96;

function EditProfileScreen() {
  const { profile, user, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const navigation = useNavigation();
  const { colors, radius, spacing, type, weight } = useTheme();
  const { width } = useWindowDimensions();
  const bannerHeight = Math.min(Math.round(width * (9 / 16)), 230);

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUri, setAvatarUri] = useState<string | null>(profile?.avatar_url || null);
  const [bannerUri, setBannerUri] = useState<string | null>(profile?.banner_url || null);

  const [isSaving, setIsSaving] = useState(false);
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [bannerChanged, setBannerChanged] = useState(false);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.hairline,
        },
        backBtn: { padding: 4, width: 44 },
        headerTitle: {
          fontSize: type.section.fontSize,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        saveBtn: {
          paddingHorizontal: 12,
          paddingVertical: 6,
          minWidth: 44,
          alignItems: 'flex-end',
        },
        saveBtnText: {
          color: colors.accent,
          fontWeight: weight.medium,
          fontSize: type.section.fontSize,
        },
        content: { padding: spacing.lg, paddingBottom: 40 },
        section: { marginBottom: spacing.xxl },
        label: {
          fontSize: type.meta.fontSize,
          fontWeight: weight.medium,
          color: colors.textSecondary,
          marginBottom: spacing.sm,
        },
        bannerContainer: {
          width: '100%',
          height: bannerHeight,
          borderRadius: radius.md,
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
          backgroundColor: colors.surface2,
        },
        bannerImg: { width: '100%', height: '100%', resizeMode: 'cover' },
        avatarContainer: {
          width: AVATAR_SIZE,
          height: AVATAR_SIZE,
          borderRadius: AVATAR_SIZE / 2,
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
          backgroundColor: colors.surface2,
        },
        avatarImg: { width: '100%', height: '100%', resizeMode: 'cover' },
        avatarPlaceholderText: {
          fontSize: 36,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        editOverlay: {
          position: 'absolute',
          bottom: '10%',
          right: '10%',
          backgroundColor: 'rgba(0,0,0,0.6)',
          width: 28,
          height: 28,
          borderRadius: 14,
          justifyContent: 'center',
          alignItems: 'center',
        },
        input: {
          width: '100%',
          borderRadius: radius.sm,
          backgroundColor: colors.surface2,
          paddingHorizontal: spacing.lg,
          paddingVertical: 12,
          fontSize: type.section.fontSize,
          color: colors.textPrimary,
        },
        bioInput: { height: 100, paddingTop: 12, textAlignVertical: 'top' },
        charCount: {
          alignSelf: 'flex-end',
          fontSize: type.meta.fontSize,
          marginTop: 4,
          color: colors.textMuted,
        },
      }),
    [colors, radius, spacing, type, weight, bannerHeight],
  );

  const pickImage = async (kind: 'avatar' | 'banner') => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const fileUri = result.assets[0].uri;
      const fileSize = result.assets[0].size || 0;
      const sizeInMB = fileSize / (1024 * 1024);

      if (kind === 'avatar') {
        if (sizeInMB > 4) {
          ToastAndroid.show(tSync('auth.avatarMaxSize'), ToastAndroid.LONG);
          return;
        }
        setAvatarUri(fileUri);
        setAvatarChanged(true);
      } else {
        if (sizeInMB > 6) {
          ToastAndroid.show(tSync('auth.bannerMaxSize'), ToastAndroid.LONG);
          return;
        }
        setBannerUri(fileUri);
        setBannerChanged(true);
      }
    } catch (err) {
      console.warn('Error picking image:', err);
    }
  };

  const handleSave = useCallback(async () => {
    if (!user) return;
    setIsSaving(true);

    try {
      let finalAvatarUrl = profile?.avatar_url;
      let finalBannerUrl = profile?.banner_url;

      if (avatarChanged && avatarUri) {
        const { url, error } = await uploadAvatar(user.id, avatarUri);
        if (error) throw new Error(error);
        if (url) finalAvatarUrl = url;
      }

      if (bannerChanged && bannerUri) {
        const { url, error } = await uploadBanner(user.id, bannerUri);
        if (error) throw new Error(error);
        if (url) finalBannerUrl = url;
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: displayName.trim() || null,
          bio: bio.trim() || '',
          avatar_url: finalAvatarUrl,
          banner_url: finalBannerUrl,
        })
        .eq('id', user.id);

      if (error) throw error;

      await refreshProfile();
      ToastAndroid.show(tSync('auth.profileUpdated'), ToastAndroid.SHORT);
      navigation.goBack();
    } catch (e: any) {
      ToastAndroid.show(
        tSync('auth.profileUpdateFailed', {
          message: e?.message || tSync('common.unknown'),
        }),
        ToastAndroid.LONG,
      );
    } finally {
      setIsSaving(false);
    }
  }, [
    user,
    profile,
    avatarUri,
    bannerUri,
    avatarChanged,
    bannerChanged,
    displayName,
    bio,
    navigation,
    refreshProfile,
  ]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialIcons name="close" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('auth.editProfileTitle')}</Text>
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={isSaving}>
          {isSaving ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Text style={styles.saveBtnText}>{t('common.save')}</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.section}>
          <Text style={styles.label}>
            {t('auth.bannerLabel')} ({t('auth.bannerMaxSize')})
          </Text>
          <TouchableOpacity
            style={styles.bannerContainer}
            activeOpacity={0.8}
            onPress={() => pickImage('banner')}>
            {bannerUri ? (
              <Image source={{ uri: bannerUri }} style={styles.bannerImg} />
            ) : (
              <MaterialIcons name="add-photo-alternate" size={40} color={colors.textMuted} />
            )}
            <View style={styles.editOverlay}>
              <MaterialIcons name="edit" size={16} color="#fff" />
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>
            {t('auth.avatarLabel')} ({t('auth.avatarMaxSize')})
          </Text>
          <TouchableOpacity
            style={styles.avatarContainer}
            activeOpacity={0.8}
            onPress={() => pickImage('avatar')}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarPlaceholderText}>
                {(displayName || profile?.username || '?').charAt(0).toUpperCase()}
              </Text>
            )}
            <View style={styles.editOverlay}>
              <MaterialIcons name="edit" size={16} color="#fff" />
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>{t('auth.displayNameLabel')}</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder={t('auth.displayNameInputPlaceholder')}
            placeholderTextColor={colors.textMuted}
            maxLength={30}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>{t('auth.bioLabelMax', { max: 160 })}</Text>
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            placeholder={t('auth.bioPlaceholder')}
            placeholderTextColor={colors.textMuted}
            maxLength={160}
            multiline
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{bio.length}/160</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default memo(EditProfileScreen);
