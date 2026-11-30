import { Platform, Pressable, StyleSheet, View } from 'react-native';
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

/**
 * Barra inferior padrão 2a: pílula flutuante branca 94% com blur, 58px de altura,
 * 20px das laterais e 24px do fundo. Item ativo vira pílula verde-limão com ícone + rótulo.
 */
export function TabBar<K extends string>({ items, active, onChange }: TabBarProps<K>) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(tabBarLayout.bottomInset, insets.bottom + 8);
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        tabBarShadow.native,
        {
          bottom,
          borderColor: colors.border,
          backgroundColor: Platform.OS === 'ios' ? 'transparent' : colors.tabBar,
        },
        Platform.OS === 'web' ? webBlur : null,
      ]}
    >
      {Platform.OS === 'ios' ? (
        <BlurView
          intensity={40}
          tint={scheme === 'dark' ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, styles.blur, { backgroundColor: colors.tabBar }]}
        />
      ) : null}
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="tab"
            accessibilityLabel={it.badge && !on ? `${it.label}, há novidades` : it.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(it.key)}
            style={[
              styles.item,
              on ? { backgroundColor: palette.lime, paddingLeft: 12, paddingRight: 16 } : null,
            ]}
          >
            <View>
              <Icon name={it.icon} size={20} color={on ? palette.graphite : colors.textSecondary} />
              {it.badge && !on ? (
                <View style={[styles.dot, { borderColor: colors.surface }]} />
              ) : null}
            </View>
            {on ? <Text style={styles.label}>{it.label}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// No web o blur vem do CSS (RN Web repassa propriedades desconhecidas ao estilo).
const webBlur = { backdropFilter: `blur(${tabBarLayout.blur}px)` } as object;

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
  item: {
    height: sizes.tabItem,
    minWidth: sizes.tabItem,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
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
