import React, { memo, forwardRef } from 'react';
import { StyleSheet, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import IconButton from './IconButton';
import MDIcon from '@react-native-vector-icons/material-design-icons';

export interface SearchFieldProps extends Omit<TextInputProps, 'style'> {
  value: string;
  onChangeText: (text: string) => void;
  onClear?: () => void;
  onSubmit?: () => void;
  placeholder?: string;
  style?: ViewStyle;
  autoFocus?: boolean;
}

const SearchField = forwardRef<TextInput, SearchFieldProps>(function SearchField(
  { value, onChangeText, onClear, onSubmit, placeholder = 'Cari…', style, autoFocus, ...rest },
  ref,
) {
  const { colors, type } = useTheme();
  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: colors.surface2, borderRadius: R.pill, height: 44 },
        style,
      ]}>
      <MDIcon name="magnify" size={20} color={colors.textMuted} style={{ marginLeft: 13 }} />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
        style={[
          styles.input,
          {
            color: colors.textPrimary,
            fontSize: type.body.fontSize,
          },
        ]}
        {...rest}
      />
      {value.length > 0 ? (
        <IconButton
          icon="close"
          size={36}
          iconSize={18}
          color={colors.textSecondary}
          onPress={onClear ? onClear : () => onChangeText('')}
          accessibilityLabel="Hapus pencarian"
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, paddingHorizontal: 10, paddingVertical: 0 },
});

export default memo(SearchField);
