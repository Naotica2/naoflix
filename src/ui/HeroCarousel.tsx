import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from '@react-navigation/native';
import MDIcon from '@react-native-vector-icons/material-design-icons';
import { useTheme } from './useTheme';
import { radius as R } from './tokens';
import AppText from './AppText';
import ImageLoading from '../component/misc/ImageLoading';

export interface HeroSlide {
  id: string;
  title: string;
  imageUrl?: string | null;
  badge?: string;
  subtitle?: string;
  primaryLabel: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export interface HeroCarouselProps {
  items: HeroSlide[];
}

const MAX_SLIDES = 5;

/** Hero full-bleed edge-to-edge ala streaming app: artwork besar, scrim ke hitam, judul 30/800. */
function HeroCarousel({ items }: HeroCarouselProps) {
  const { colors } = useTheme();
  const { width: sw } = useWindowDimensions();
  const isFocused = useIsFocused();
  const [isAppActive, setIsAppActive] = useState(() => AppState.currentState === 'active');
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<any>(null);

  const slides = useMemo(() => items.slice(0, MAX_SLIDES), [items]);
  const cardHeight = Math.max(260, Math.min(430, Math.round(sw * 0.76)));

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => setIsAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [items]);

  useEffect(() => {
    if (!isFocused || !isAppActive || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex(prev => {
        const next = (prev + 1) % slides.length;
        listRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 6000);
    return () => clearInterval(timer);
  }, [slides.length, isFocused, isAppActive]);

  const renderItem = useCallback(
    ({ item }: { item: HeroSlide }) => (
      <View style={{ width: sw, height: cardHeight }}>
        {item.imageUrl ? (
          <ImageLoading
            source={{ uri: item.imageUrl }}
            fallbackSearchTitle={item.title}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            displayLoading={false}
          />
        ) : null}
        <LinearGradient
          colors={['rgba(5,6,8,0.08)', 'rgba(5,6,8,0.62)', colors.canvas]}
          locations={[0, 0.58, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.overlay}>
          <View style={styles.badgeRow}>
            {item.badge ? (
              <AppText style={styles.typeBadgeText} numberOfLines={1}>
                {item.badge}
              </AppText>
            ) : null}
            {item.subtitle ? (
              <AppText numberOfLines={1} style={styles.subtitle}>
                {item.subtitle}
              </AppText>
            ) : null}
          </View>
          <AppText numberOfLines={2} style={styles.title}>
            {item.title}
          </AppText>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={item.onPrimary}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
              ]}>
              <MDIcon name="play" size={18} color={colors.onAccent} />
              <AppText style={styles.primaryText} numberOfLines={1}>
                {item.primaryLabel}
              </AppText>
            </Pressable>
            {item.onSecondary ? (
              <Pressable
                accessibilityRole="button"
                onPress={item.onSecondary}
                style={({ pressed }) => [styles.secondaryBtn, { opacity: pressed ? 0.8 : 1 }]}>
                <AppText style={styles.secondaryText} numberOfLines={1}>
                  {item.secondaryLabel || ''}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    ),
    [sw, cardHeight, colors],
  );

  if (slides.length === 0) return null;

  return (
    <View>
      <FlashList
        ref={listRef}
        data={slides}
        horizontal
        pagingEnabled
        drawDistance={sw}
        showsHorizontalScrollIndicator={false}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        onMomentumScrollEnd={e => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / sw);
          setActiveIndex(idx);
        }}
        style={{ height: cardHeight }}
      />
      {slides.length > 1 ? (
        <View style={styles.dots}>
          {slides.map((s, i) => (
            <View
              key={s.id}
              style={[
                styles.dot,
                {
                  width: i === activeIndex ? 22 : 6,
                  backgroundColor: i === activeIndex ? colors.accent : colors.surface3,
                },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: 16, right: 16, bottom: 18 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  typeBadgeText: {
    color: '#7FB0FF',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  subtitle: { color: '#CBD3DF', fontSize: 12, lineHeight: 16, flex: 1 },
  title: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 42,
    paddingHorizontal: 20,
    borderRadius: R.pill,
  },
  primaryText: { color: '#FFFFFF', fontSize: 14, lineHeight: 19, fontWeight: '600' },
  secondaryBtn: {
    minHeight: 42,
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderRadius: R.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  secondaryText: { color: '#FFFFFF', fontSize: 13.5, lineHeight: 18, fontWeight: '600' },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    marginTop: 12,
  },
  dot: { height: 3.5, borderRadius: 2 },
});

export default memo(HeroCarousel);
