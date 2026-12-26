import { Appearance } from 'react-native';

export type AppColorScheme = 'light' | 'dark';
export type ThemePreference = 'light' | 'dark' | 'auto';

// NaoFlix sekarang hanya memakai satu tema resmi: Cinematic Black (dark).
const OFFICIAL_SCHEME: AppColorScheme = 'dark';

export function initThemeStore(): void {
  try {
    Appearance.setColorScheme('dark');
  } catch {}
}

/** Dipertahankan untuk kompatibilitas backup/setting; selalu memaksa tema resmi. */
export function setThemePreference(_value: ThemePreference): void {
  try {
    Appearance.setColorScheme('dark');
  } catch {}
}

export function getThemePreference(): ThemePreference {
  return 'dark';
}

export function getThemeScheme(): AppColorScheme {
  return OFFICIAL_SCHEME;
}

export function useAppColorScheme(): AppColorScheme {
  return OFFICIAL_SCHEME;
}
