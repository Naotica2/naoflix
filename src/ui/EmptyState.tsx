import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { spacing } from './tokens';
import AppText from './AppText';
import Button from './Button';

export interface EmptyStateProps {
  icon?: string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

function EmptyState({
  icon = 'inbox-outline',
  title,
  message,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <MDIcon name={icon as any} size={48} color={colors.textMuted} />
      <AppText variant="section" style={{ marginTop: spacing.md, textAlign: 'center' }}>
        {title}
      </AppText>
      {message ? (
        <AppText variant="body" color="secondary" style={{ marginTop: 6, textAlign: 'center' }}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} style={{ marginTop: spacing.lg }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 32,
  },
});

export default memo(EmptyState);
