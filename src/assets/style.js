import { StyleSheet, useColorScheme } from 'react-native';
import { darkColors, lightColors } from '../ui/tokens';

export const darkText = darkColors.textPrimary;
export const lightText = lightColors.textPrimary;

const darkStyles = StyleSheet.create({
  text: { color: darkColors.textPrimary },
  textSecondary: { color: darkColors.textSecondary },
  textMuted: { color: darkColors.textMuted },
});

const lightStyles = StyleSheet.create({
  text: { color: lightColors.textPrimary },
  textSecondary: { color: lightColors.textSecondary },
  textMuted: { color: lightColors.textMuted },
});

export default function useGlobalStyles() {
  const colorScheme = useColorScheme();
  return colorScheme === 'dark' ? darkStyles : lightStyles;
}
