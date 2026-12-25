/**
 * NaoFlix Design System — "Cinematic Black"
 *
 * Arah visual: streaming app premium (true-black OLED, artwork full-bleed,
 * tipografi besar & tegas, chrome minimal). Aksen tetap biru NaoFlix yang
 * dipertajam (#2F6BFF dark / #1D4ED8 light) — bukan warna asing.
 */

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  giant: 48,
} as const;

export const radius = {
  xs: 4,
  sm: 8,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

export const weight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  heavy: '800' as const,
};

export const type = {
  hero: { fontSize: 30, lineHeight: 34, fontWeight: weight.heavy, letterSpacing: -0.6 },
  display: { fontSize: 28, lineHeight: 33, fontWeight: weight.heavy, letterSpacing: -0.5 },
  title1: { fontSize: 24, lineHeight: 29, fontWeight: weight.heavy, letterSpacing: -0.4 },
  title2: { fontSize: 19, lineHeight: 25, fontWeight: weight.bold, letterSpacing: -0.2 },
  section: { fontSize: 17, lineHeight: 23, fontWeight: weight.bold, letterSpacing: -0.1 },
  body: { fontSize: 14, lineHeight: 20, fontWeight: weight.regular, letterSpacing: 0 },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontWeight: weight.medium, letterSpacing: 0 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: weight.semibold, letterSpacing: 0 },
  meta: { fontSize: 12, lineHeight: 16, fontWeight: weight.regular, letterSpacing: 0.1 },
  caption: { fontSize: 11, lineHeight: 14, fontWeight: weight.medium, letterSpacing: 0.2 },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: weight.semibold, letterSpacing: 1 },
} as const;

export type TypeVariant = keyof typeof type;

export const layout = {
  screenPadding: 16,
  railGutter: 16,
  cardGap: 12,
  sectionGap: 26,
  maxContentWidth: 720,
  topBarHeight: 54,
  bottomNavHeight: 58,
  touchTarget: 44,
} as const;

export const motion = {
  press: 90,
  fast: 140,
  base: 180,
  enter: 240,
  sheet: 280,
} as const;

export interface ThemeColors {
  canvas: string;
  surface1: string;
  surface2: string;
  surface3: string;
  hairline: string;
  overlay: string;

  textPrimary: string;
  textSecondary: string;
  textMuted: string;

  accent: string;
  accentText: string;
  accentSoft: string;
  onAccent: string;

  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
}

/** True-black OLED cinematic palette */
export const darkColors: ThemeColors = {
  canvas: '#050608',
  surface1: '#0E1014',
  surface2: '#16181F',
  surface3: '#1F222B',
  hairline: '#22252E',
  overlay: 'rgba(0,0,0,0.72)',

  textPrimary: '#F5F7FA',
  textSecondary: '#A7AEBB',
  textMuted: '#7F8796',

  accent: '#2F6BFF',
  accentText: '#7FB0FF',
  accentSoft: 'rgba(47,107,255,0.18)',
  onAccent: '#FFFFFF',

  success: '#34D399',
  successSoft: 'rgba(52,211,153,0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251,191,36,0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(248,113,113,0.14)',
};

/** Light mode: bersih, kontras tinggi, tetap terasa premium */
export const lightColors: ThemeColors = {
  canvas: '#F7F8FA',
  surface1: '#FFFFFF',
  surface2: '#EEF0F4',
  surface3: '#E3E6EC',
  hairline: '#DEE2E8',
  overlay: 'rgba(0,0,0,0.5)',

  textPrimary: '#08090C',
  textSecondary: '#4F5663',
  textMuted: '#6B7280',

  accent: '#1D4ED8',
  accentText: '#1D4ED8',
  accentSoft: '#E7EDFF',
  onAccent: '#FFFFFF',

  success: '#059669',
  successSoft: '#D1FAE5',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
};

export function colorsFor(isDark: boolean | null | undefined): ThemeColors {
  return isDark ? darkColors : lightColors;
}

export const shadows = {
  none: {},
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  floating: {
    shadowColor: '#000',
    shadowOpacity: 0.34,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
} as const;
