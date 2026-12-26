import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from '@react-native-vector-icons/fontawesome';
import { useAppColorScheme } from '../../misc/themeStore';

type EpisodeBoxProps = {
  number: number;
  isActive: boolean;
  isLastWatched: boolean;
  onPress: () => void;
  width: number;
};

const EpisodeBox = memo(({ number, isActive, isLastWatched, onPress, width }: EpisodeBoxProps) => {
  const colorScheme = useAppColorScheme();
  const isDark = colorScheme === 'dark';
  const styles = useStyles(isDark);

  const boxStyle = useMemo(() => {
    if (isActive) {
      return [styles.box, styles.boxActive, { width }];
    }
    if (isLastWatched) {
      return [styles.box, styles.boxLastWatched, { width }];
    }
    return [styles.box, { width }];
  }, [isActive, isLastWatched, width, styles]);

  const textStyle = useMemo(() => {
    if (isActive) return [styles.text, styles.textActive];
    if (isLastWatched) return [styles.text, styles.textLastWatched];
    return styles.text;
  }, [isActive, isLastWatched, styles]);

  return (
    <TouchableOpacity style={boxStyle} onPress={onPress} activeOpacity={0.7}>
      <Text style={textStyle} numberOfLines={1}>
        {number}
      </Text>
      {isLastWatched && !isActive && (
        <View style={styles.playIcon}>
          <Icon name="play" size={8} color="#2F6BFF" />
        </View>
      )}
    </TouchableOpacity>
  );
});

function useStyles(isDark: boolean) {
  return useMemo(
    () =>
      StyleSheet.create({
        box: {
          height: 44,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: isDark ? '#22252E' : '#DEE2E8',
          backgroundColor: isDark ? '#0E1014' : '#FFFFFF',
          justifyContent: 'center',
          alignItems: 'center',
          position: 'relative',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.1,
          shadowRadius: 2,
          elevation: 2,
        },
        boxActive: {
          backgroundColor: '#2F6BFF',
          borderColor: '#2F6BFF',
          shadowColor: '#000000',
          shadowOpacity: 0.4,
          shadowRadius: 8,
          elevation: 6,
        },
        boxLastWatched: {
          borderLeftWidth: 3,
          borderLeftColor: '#2F6BFF',
          backgroundColor: isDark ? '#1e2a3a' : '#eef4ff',
        },
        text: {
          fontSize: 14,
          fontWeight: '600',
          color: isDark ? '#A7AEBB' : '#08090C',
        },
        textActive: {
          color: '#fff',
          fontWeight: '600',
        },
        textLastWatched: {
          color: '#2F6BFF',
          fontWeight: '600',
        },
        playIcon: {
          position: 'absolute',
          top: 3,
          right: 3,
          width: 14,
          height: 14,
          borderRadius: 7,
          backgroundColor: 'rgba(47, 107, 255, 0.15)',
          justifyContent: 'center',
          alignItems: 'center',
        },
      }),
    [isDark],
  );
}

export default EpisodeBox;
