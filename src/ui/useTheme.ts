import {
  colorsFor,
  spacing,
  radius,
  type,
  weight,
  layout,
  motion,
  shadows,
  ThemeColors,
} from './tokens';
import { useAppColorScheme } from '../misc/themeStore';

export function useTheme() {
  const isDark = useAppColorScheme() === 'dark';
  const colors: ThemeColors = colorsFor(isDark);
  return { isDark, colors, spacing, radius, type, weight, layout, motion, shadows } as const;
}

export default useTheme;
