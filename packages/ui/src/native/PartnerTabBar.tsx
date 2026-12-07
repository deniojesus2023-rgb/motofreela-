import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '../tokens';
import { Icon } from './Icon';
import { LogoSymbol } from './Logo';
import type { TabItem } from './TabBar';
import { Text } from './Text';
import { useTheme } from './theme';

/** Cores da barra 52b (pílula flutuante). */
const BAR = {
  light: {
    surface: 'rgba(255,255,255,0.97)',
    line: 'rgba(19,23,19,0.07)',
    text: '#131713',
    weak: '#6A706B',
    shadow: '0 10px 30px rgba(19,23,19,0.14)',
    nativeShadow: 'rgba(19,23,19,0.14)',
  },
  dark: {
    surface: 'rgba(21,25,21,0.96)',
    line: 'rgba(255,255,255,0.10)',
    text: '#F4F6F2',
    weak: '#9AA09A',
    shadow: '0 10px 30px rgba(0,0,0,0.55)',
    nativeShadow: 'rgba(0,0,0,0.55)',
  },
};

const PILL_H = 64;
const PILL_BOTTOM = 26;
/** Espaço a reservar no fim das telas (pílula, botão central e folga). */
export const PARTNER_TAB_BAR_CLEARANCE = 118;
/** Mesmo valor, com o nome usado no app do cliente. */
export const FLOATING_TAB_BAR_CLEARANCE = PARTNER_TAB_BAR_CLEARANCE;

/**
 * Barra inferior 52b: pílula flutuante (64 px, raio 26, a 16 px das laterais e 26 px do fundo),
 * só com ícones e um ponto verde-limão sob a aba ativa. O Início fica no botão central
 * (60 px, raio 22, verde-limão, símbolo de 28 px), elevado acima da pílula.
 * Usada no app Parceiro e no app do cliente; `center` é a aba do botão central.
 */
export function PartnerTabBar<K extends string>({
  items,
  center,
  active,
  onChange,
  labels = false,
}: {
  items: TabItem<K>[];
  center: K;
  active: K;
  onChange: (key: K) => void;
  /** Mostra o nome da aba sob o ícone (pílula de 66, cantos totalmente redondos). */
  labels?: boolean;
}) {
  const { scheme } = useTheme();
  const t = BAR[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const mid = items.find((i) => i.key === center);
  const sides = items.filter((i) => i.key !== center);
  const half = Math.ceil(sides.length / 2);

  const side = (it: TabItem<K>) => {
    const on = it.key === active;
    return (
      <Pressable
        key={it.key}
        accessibilityRole="tab"
        accessibilityLabel={it.badge && !on ? `${it.label}, há novidades` : it.label}
        accessibilityState={{ selected: on }}
        hitSlop={10}
        onPress={() => onChange(it.key)}
        style={[styles.item, labels && { gap: 2 }]}
      >
        <View>
          <Icon name={it.icon} size={21} color={on ? t.text : t.weak} strokeWidth={on ? 2 : 1.7} />
          {it.badge && !on ? <View style={[styles.badge, { borderColor: t.surface }]} /> : null}
        </View>
        {labels ? (
          <Text
            style={[styles.label, { color: on ? t.text : t.weak, fontWeight: on ? '600' : '500' }]}
          >
            {it.label}
          </Text>
        ) : (
          <View style={[styles.dot, { backgroundColor: on ? palette.lime : 'transparent' }]} />
        )}
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.pill,
        {
          bottom: Math.max(labels ? 22 : PILL_BOTTOM, insets.bottom),
          height: labels ? 66 : PILL_H,
          borderRadius: labels ? 99 : 26,
          backgroundColor: t.surface,
          borderColor: t.line,
        },
        Platform.OS === 'web'
          ? ({ boxShadow: t.shadow, backdropFilter: 'blur(20px)' } as object)
          : { shadowColor: t.nativeShadow, ...styles.nativeShadow },
      ]}
    >
      {sides.slice(0, half).map(side)}
      {mid ? (
        <View style={styles.centerSlot}>
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={mid.label}
            accessibilityState={{ selected: active === mid.key }}
            onPress={() => onChange(mid.key)}
            style={[
              styles.center,
              Platform.OS === 'web'
                ? ({ boxShadow: '0 8px 22px rgba(203,250,56,0.5)' } as object)
                : styles.centerShadow,
            ]}
          >
            <LogoSymbol size={28} on="limao" />
          </Pressable>
        </View>
      ) : null}
      {sides.slice(half).map(side)}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: PILL_H,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  nativeShadow: {
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 30,
    elevation: 12,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 48 },
  label: { fontSize: 11, lineHeight: 14 },
  dot: { width: 5, height: 5, borderRadius: 999 },
  badge: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: palette.error,
    borderWidth: 2,
  },
  centerSlot: { width: 66, alignItems: 'center', alignSelf: 'stretch' },
  center: {
    position: 'absolute',
    top: -14,
    width: 60,
    height: 60,
    borderRadius: 22,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerShadow: {
    shadowColor: palette.lime,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 22,
    elevation: 10,
  },
});
