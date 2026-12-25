import { useColorScheme } from 'react-native';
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

export function useTheme() {
  const isDark = useColorScheme() === 'dark';
  const colors: ThemeColors = colorsFor(isDark);
  return { isDark, colors, spacing, radius, type, weight, layout, motion, shadows } as const;
}

export default useTheme;
