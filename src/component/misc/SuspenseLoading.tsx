import { Suspense } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLanguage } from '../../misc/LanguageContext';
import NaoFlixLogo from './NaoFlixLogo';
import { useAppColorScheme } from '../../misc/themeStore';

function Loading() {
  const isDark = useAppColorScheme() === 'dark';
  const { t } = useLanguage();
  return (
    <View style={[styles.root, { backgroundColor: isDark ? '#050608' : '#F7F8FA' }]}>
      <NaoFlixLogo size={54} />
      <Text style={[styles.text, { color: isDark ? '#A7AEBB' : '#4F5663' }]}>
        {t('utils.suspenseLoading')}
      </Text>
      <ActivityIndicator size="small" color="#2F6BFF" style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    marginTop: 14,
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  spinner: {
    marginTop: 14,
    transform: [{ scale: 0.85 }],
  },
});

export default function SuspenseLoading({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Loading />}>{children}</Suspense>;
}
