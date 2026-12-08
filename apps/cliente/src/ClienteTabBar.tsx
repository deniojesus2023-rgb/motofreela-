import { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@motofreela/ui';
import { Icon, Text, useTheme, type TabItem } from '@motofreela/ui/native';

const BAR_H = 64;
/** Espaço a reservar no fim das telas com a barra (barra + folga). */
export const CLIENTE_TAB_CLEARANCE = BAR_H + 24;

const COLORS = {
  light: { bg: '#FFFFFF', line: '#E6E9E3', on: '#1C2B1F', off: '#6B776C', pill: '#D9F99D' },
  dark: {
    bg: '#151915',
    line: 'rgba(255,255,255,0.10)',
    on: '#F4F6F2',
    off: '#9AA09A',
    pill: '#3F5212',
  },
};
const NATIVE = Platform.OS !== 'web';

/** Pílula verde-clara atrás do ícone da aba ativa (abre do centro ao trocar de aba). */
function Pill({ on, color }: { on: boolean; color: string }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, {
      toValue: on ? 1 : 0,
      friction: 7,
      tension: 160,
      useNativeDriver: NATIVE,
    }).start();
  }, [on, v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.pill,
        { backgroundColor: color, opacity: v, transform: [{ scaleX: v }] },
      ]}
    />
  );
}

/**
 * Barra inferior do cliente (modelo A): fixa no rodapé, fundo branco com linha fina em cima,
 * cinco abas com ícone e nome; a ativa ganha uma pílula verde-clara atrás do ícone.
 */
export function ClienteTabBar<K extends string>({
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
          borderTopColor: c.line,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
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
              <Pill on={on} color={c.pill} />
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
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 2,
  },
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
