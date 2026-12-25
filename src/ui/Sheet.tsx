import React, { memo, ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';
import IconButton from './IconButton';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children?: ReactNode;
}

function Sheet({ visible, onClose, title, children }: SheetProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          onPress={() => {}}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface1,
              borderTopLeftRadius: R.lg,
              borderTopRightRadius: R.lg,
              paddingHorizontal: spacing.lg,
              paddingBottom: Math.max(insets.bottom, 16),
              borderTopWidth: StyleSheet.hairlineWidth,
              borderColor: colors.hairline,
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: colors.surface3 }]} />
          {title ? (
            <View style={styles.titleRow}>
              <AppText variant="title2" numberOfLines={1} style={{ flex: 1 }}>
                {title}
              </AppText>
              <IconButton
                icon="close"
                size={40}
                iconSize={20}
                color={colors.textSecondary}
                onPress={onClose}
                accessibilityLabel="Tutup"
              />
            </View>
          ) : null}
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { paddingTop: 8, maxHeight: '88%' },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
});

export default memo(Sheet);
