import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { palette } from '../tokens';
import { Icon } from './Icon';
import type { TabItem } from './TabBar';
import { Text } from './Text';
import { useTheme } from './theme';

const BAR_H = 64;
/** Altura do degradê acima da barra, onde o conteúdo vai sumindo ao rolar. */
const FADE_H = 32;
/** Espaço a reservar no fim das telas com a barra (barra + folga). */
export const BOTTOM_TAB_BAR_CLEARANCE = BAR_H + 24;

const COLORS = {
  light: { bg: '#FFFFFF', on: '#1C2B1F', off: '#6B776C', pill: '#EEF0EC' },
  dark: {
    bg: '#151915',
    on: '#F4F6F2',
    off: '#9AA09A',
    pill: 'rgba(255,255,255,0.10)',
  },
};
const NATIVE = Platform.OS !== 'web';

/**
 * Pílula cinza-clara atrás do ícone da aba ativa. Só existe na aba ativa (nas outras não há
 * nada desenhado) e entra com um leve crescimento, sem mola, para não sobrar resto na tela.
 */
function Pill({ color }: { color: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    }).start();
  }, [v]);
  const scaleX = v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  return (
    <Animated.View
      pointerEvents="none"
      testID="pilula-aba"
      style={[
        StyleSheet.absoluteFill,
        styles.pill,
        { backgroundColor: color, opacity: v, transform: [{ scaleX }] },
      ]}
    />
  );
}

/**
 * Barra inferior dos apps cliente e parceiro (modelo A): fixa no rodapé, fundo branco com degradê em cima (o conteúdo some aos poucos ao rolar),
 * cinco abas com ícone e nome; a ativa ganha uma pílula cinza-clara atrás do ícone.
 */
export function BottomTabBar<K extends string>({
  items,
  active,
  onChange,
}: {
  items: TabItem<K>[];
  active: K;
  onChange: (key: K) => void;
}) {
  const { scheme } = useTheme();
  const c = COLORS[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  // Telas estreitas: nome menor para "Mensagens" caber inteiro.
  const narrow = useWindowDimensions().width < 360;
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: c.bg,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {/* Degradê: o conteúdo que passa por baixo some aos poucos na cor da barra (não bloqueia toques). */}
      <View pointerEvents="none" style={styles.fade} testID="barra-degrade">
        <Svg width="100%" height={FADE_H} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="fadeBar" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.bg} stopOpacity={0} />
              <Stop offset="0.6" stopColor={c.bg} stopOpacity={0.75} />
              <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height={FADE_H} fill="url(#fadeBar)" />
        </Svg>
      </View>
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="tab"
            accessibilityLabel={it.badge && !on ? `${it.label}, há novidades` : it.label}
            accessibilityState={{ selected: on }}
            testID={on ? 'aba-ativa' : undefined}
            onPress={() => onChange(it.key)}
            style={styles.item}
          >
            <View style={[styles.iconWrap, narrow && styles.iconWrapNarrow]}>
              {on ? <Pill color={c.pill} /> : null}
              <View style={styles.icon}>
                <Icon
                  name={it.icon}
                  size={22}
                  color={on ? c.on : c.off}
                  strokeWidth={on ? 2.1 : 1.7}
                />
              </View>
              {it.badge && !on ? <View style={[styles.badge, { borderColor: c.bg }]} /> : null}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                narrow && styles.labelNarrow,
                { color: on ? c.on : c.off, fontWeight: on ? '700' : '500' },
              ]}
            >
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    paddingTop: 8,
    paddingHorizontal: 2,
  },
  fade: { position: 'absolute', left: 0, right: 0, top: -FADE_H, height: FADE_H },
  item: { flex: 1, alignItems: 'center', gap: 4, minHeight: 48 },
  iconWrap: {
    width: 60,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: { borderRadius: 999, zIndex: 0 },
  icon: { zIndex: 1 },
  label: { fontSize: 11.5, lineHeight: 14 },
  labelNarrow: { fontSize: 10, letterSpacing: -0.1 },
  iconWrapNarrow: { width: 52 },
  badge: {
    position: 'absolute',
    top: 3,
    right: 16,
    width: 9,
    height: 9,
    borderRadius: 999,
    backgroundColor: palette.error,
    borderWidth: 2,
    zIndex: 2,
  },
});
