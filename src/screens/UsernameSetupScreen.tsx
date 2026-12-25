import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackNavigator } from '../types/navigation';
import { useAuth } from '../misc/AuthContext';
import { useLanguage } from '../misc/LanguageContext';
import { supabase } from '../config/supabaseClient';
import MaterialIcons from '@react-native-vector-icons/material-icons';
import { useTheme } from '../ui';

const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;

function UsernameSetupScreen() {
  const { user, hasProfile, refreshProfile, signOut } = useAuth();
  const { t } = useLanguage();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackNavigator>>();
  const { colors, radius, spacing, type, weight } = useTheme();
  const [username, setUsername] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (hasProfile) {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.replace('connectToServer');
      }
    }
  }, [hasProfile, navigation]);

  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;
  const fullName = (user?.user_metadata?.full_name as string | undefined) ?? '';

  useEffect(() => {
    setErrorMsg('');
    setIsAvailable(null);

    if (username.length === 0) return;
    if (username.length < 3) {
      setErrorMsg(t('auth.usernameTooShort'));
      return;
    }
    if (username.length > 20) {
      setErrorMsg(t('auth.usernameMaxLen'));
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      setErrorMsg(t('auth.usernameInvalidChars'));
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setIsChecking(true);
      const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username.toLowerCase())
        .maybeSingle();
      setIsAvailable(!data);
      if (data) setErrorMsg(t('auth.usernameTaken'));
      setIsChecking(false);
    }, 500);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [username, t]);

  const handleSubmit = useCallback(async () => {
    if (!user || username.length < 3 || !isAvailable) return;
    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('profiles').insert({
        id: user.id,
        username: username.toLowerCase(),
        avatar_url: avatarUrl ?? null,
        display_name: fullName || null,
      });
      if (error) {
        const msg = error.code === '23505' ? t('auth.usernameTaken') : error.message;
        setErrorMsg(msg);
        ToastAndroid.show(msg, ToastAndroid.LONG);
      } else {
        await refreshProfile();
      }
    } catch {
      ToastAndroid.show(t('common.error'), ToastAndroid.LONG);
    } finally {
      setIsSubmitting(false);
    }
  }, [user, username, isAvailable, avatarUrl, fullName, refreshProfile, t]);

  const canSubmit = username.length >= 3 && isAvailable === true && !isChecking && !errorMsg;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.canvas },
        content: {
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: spacing.xxxl,
        },
        avatar: {
          width: 90,
          height: 90,
          borderRadius: 45,
          marginBottom: spacing.xl,
          backgroundColor: colors.surface2,
        },
        avatarPlaceholder: { justifyContent: 'center', alignItems: 'center' },
        avatarText: {
          fontSize: 36,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
        },
        greeting: {
          fontSize: type.title1.fontSize,
          lineHeight: type.title1.lineHeight,
          fontWeight: weight.semibold,
          color: colors.textPrimary,
          marginBottom: 6,
          textAlign: 'center',
        },
        subtitle: {
          fontSize: type.body.fontSize,
          color: colors.textSecondary,
          marginBottom: 4,
          textAlign: 'center',
        },
        warning: {
          fontSize: type.meta.fontSize,
          color: colors.textMuted,
          marginBottom: spacing.xxxl - 6,
          textAlign: 'center',
        },
        inputContainer: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface2,
          borderRadius: radius.pill,
          paddingHorizontal: spacing.lg,
          width: '100%',
        },
        atSign: {
          fontSize: 18,
          color: colors.textSecondary,
          marginRight: 4,
          fontWeight: weight.medium,
        },
        input: {
          flex: 1,
          fontSize: 18,
          color: colors.textPrimary,
          paddingVertical: 12,
        },
        errorText: {
          color: colors.danger,
          fontSize: type.meta.fontSize,
          marginTop: spacing.sm,
          alignSelf: 'flex-start',
        },
        submitButton: {
          backgroundColor: colors.accent,
          borderRadius: radius.pill,
          paddingVertical: 14,
          width: '100%',
          alignItems: 'center',
          marginTop: spacing.xxl,
        },
        submitDisabled: { opacity: 0.4 },
        submitText: {
          fontSize: type.section.fontSize,
          fontWeight: weight.medium,
          color: colors.onAccent,
        },
        signOutButton: { marginTop: spacing.xl, padding: 10 },
        signOutText: {
          color: colors.textSecondary,
          fontSize: type.meta.fontSize,
        },
      }),
    [colors, radius, spacing, type, weight],
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarText}>{fullName.charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <Text style={styles.greeting}>
          {t('auth.greetingUser', { name: fullName || t('common.user') })}
        </Text>
        <Text style={styles.subtitle}>{t('auth.usernameSetupSubtitle')}</Text>
        <Text style={styles.warning}>{t('auth.usernameImmutable')}</Text>

        <View style={styles.inputContainer}>
          <Text style={styles.atSign}>@</Text>
          <TextInput
            style={styles.input}
            placeholder={t('auth.usernameLabel').toLowerCase()}
            placeholderTextColor={colors.textMuted}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
          />
          {isChecking && <ActivityIndicator size="small" color={colors.textSecondary} />}
          {!isChecking && isAvailable === true && username.length >= 3 && (
            <MaterialIcons name="check-circle" size={20} color={colors.success} />
          )}
        </View>

        {errorMsg !== '' && <Text style={styles.errorText}>{errorMsg}</Text>}

        <TouchableOpacity
          style={[styles.submitButton, !canSubmit && styles.submitDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit || isSubmitting}
          activeOpacity={0.7}>
          {isSubmitting ? (
            <ActivityIndicator color={colors.onAccent} size="small" />
          ) : (
            <Text style={styles.submitText}>{t('auth.saveProfile')}</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={signOut} style={styles.signOutButton}>
          <Text style={styles.signOutText}>{t('auth.useAnotherAccount')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

export default memo(UsernameSetupScreen);
