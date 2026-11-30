import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fontFamily, palette, sizes, tabBarLayout, tabBarShadow } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface TabItem<K extends string = string> {
  key: K;
  label: string;
  icon: IconName;
  /** Ponto vermelho de 8px para novidades. */
  badge?: boolean;
}

export interface TabBarProps<K extends string> {
  items: TabItem<K>[];
  active: K;
  onChange: (key: K) => void;
}

/** Fundo translúcido da barra: deixa o conteúdo aparecer desfocado por trás. */
const GLASS = { light: 'rgba(255,255,255,0.72)', dark: 'rgba(26,31,26,0.72)' };
const SPRING = { damping: 18, stiffness: 220, mass: 0.9 };

function TabButton({
  item,
  on,
  onPress,
  onLayout,
}: {
  item: TabItem;
  on: boolean;
  onPress: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
}) {
  const { colors } = useTheme();
  const label = useRef(new Animated.Value(on ? 1 : 0)).current;
  const press = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(label, {
      toValue: on ? 1 : 0,
      duration: on ? 260 : 120,
      delay: on ? 60 : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [on, label]);
  const bounce = (to: number) =>
    Animated.spring(press, {
      toValue: to,
      ...SPRING,
      useNativeDriver: Platform.OS !== 'web',
    }).start();

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={item.badge && !on ? `${item.label}, há novidades` : item.label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      onPressIn={() => bounce(0.92)}
      onPressOut={() => bounce(1)}
      onLayout={onLayout}
      style={[styles.item, on ? styles.itemOn : null]}
    >
      <Animated.View style={[styles.itemInner, { transform: [{ scale: press }] }]}>
        <View>
          <Icon name={item.icon} size={20} color={on ? palette.graphite : colors.textSecondary} />
          {item.badge && !on ? (
            <View style={[styles.dot, { borderColor: colors.surface }]} />
          ) : null}
        </View>
        {on ? (
          <Animated.View
            style={{
              opacity: label,
              transform: [
                { translateX: label.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) },
              ],
            }}
          >
            <Text style={styles.label} numberOfLines={1}>
              {item.label}
            </Text>
          </Animated.View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Barra inferior padrão 2a: pílula flutuante translúcida com blur, 58px de altura,
 * 20px das laterais e 24px do fundo. A pílula verde-limão desliza até a aba ativa (mola).
 */
export function TabBar<K extends string>({ items, active, onChange }: TabBarProps<K>) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(tabBarLayout.bottomInset, insets.bottom + 8);
  const [layouts, setLayouts] = useState<Partial<Record<K, { x: number; width: number }>>>({});
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const ready = useRef(false);

  const target = layouts[active];
  useEffect(() => {
    if (!target) return;
    if (!ready.current) {
      // Primeira medida: posiciona sem animar.
      x.setValue(target.x);
      width.setValue(target.width);
      ready.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(x, { toValue: target.x, ...SPRING, useNativeDriver: false }),
      Animated.spring(width, { toValue: target.width, ...SPRING, useNativeDriver: false }),
    ]).start();
  }, [target?.x, target?.width, x, width, target]);

  const glass = scheme === 'dark' ? GLASS.dark : GLASS.light;
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        tabBarShadow.native,
        {
          bottom,
          borderColor: colors.border,
          backgroundColor:
            Platform.OS === 'ios' ? 'transparent' : Platform.OS === 'web' ? glass : colors.tabBar,
        },
        Platform.OS === 'web' ? webBlur : null,
      ]}
    >
      {Platform.OS === 'ios' ? (
        <BlurView
          intensity={60}
          tint={scheme === 'dark' ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, styles.blur, { backgroundColor: glass }]}
        />
      ) : null}
      {target ? (
        <Animated.View pointerEvents="none" style={[styles.pill, { left: x, width }]} />
      ) : null}
      {items.map((it) => (
        <TabButton
          key={it.key}
          item={it}
          on={it.key === active}
          onPress={() => onChange(it.key)}
          onLayout={(e) => {
            const { x: lx, width: lw } = e.nativeEvent.layout;
            setLayouts((l) =>
              l[it.key]?.x === lx && l[it.key]?.width === lw
                ? l
                : { ...l, [it.key]: { x: lx, width: lw } },
            );
          }}
        />
      ))}
    </View>
  );
}

// No web o blur vem do CSS (RN Web repassa propriedades desconhecidas ao estilo); o prefixo -webkit é para o Safari.
const webBlur = {
  backdropFilter: `saturate(180%) blur(${tabBarLayout.blur}px)`,
  WebkitBackdropFilter: `saturate(180%) blur(${tabBarLayout.blur}px)`,
  transitionProperty: 'background-color',
  transitionDuration: '200ms',
} as object;

/** Espaço a reservar no fim das listas para não ficar atrás da barra. */
export const TAB_BAR_CLEARANCE = sizes.tabBar + tabBarLayout.bottomInset + 24;

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: tabBarLayout.sideInset,
    right: tabBarLayout.sideInset,
    height: sizes.tabBar,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  blur: { borderRadius: 999, overflow: 'hidden' },
  pill: {
    position: 'absolute',
    top: (sizes.tabBar - 2 - sizes.tabItem) / 2,
    height: sizes.tabItem,
    borderRadius: 999,
    backgroundColor: palette.lime,
  },
  item: {
    height: sizes.tabItem,
    minWidth: sizes.tabItem,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemOn: { paddingLeft: 12, paddingRight: 16 },
  itemInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  label: { fontFamily: fontFamily.bodySemibold, fontSize: 13, color: palette.graphite },
  dot: {
    position: 'absolute',
    top: -1,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: palette.error,
    borderWidth: 2,
  },
});
