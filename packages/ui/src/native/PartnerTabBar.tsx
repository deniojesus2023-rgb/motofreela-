import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PARTNER_THEME } from '../../maps';
import { fontFamily, palette } from '../tokens';
import { Icon } from './Icon';
import { LogoSymbol } from './Logo';
import type { TabItem } from './TabBar';
import { Text } from './Text';
import { useTheme } from './theme';

/** Altura da barra 41 sem a área do indicador de início (110 px com 34 px de indicador). */
const BAR_BODY = 76;
/** Espaço a reservar no fim das telas do parceiro (barra, botão elevado e pílula online). */
export const PARTNER_TAB_BAR_CLEARANCE = 190;

/**
 * Barra inferior do parceiro (41a/41b): 110 px, raio 30 no topo, quatro itens com nome embaixo
 * e o botão Início no centro (84 × 84, limão, elevado 26 px, com o símbolo oficial).
 * `center` é a aba do botão central; as outras ficam nas laterais na ordem dada.
 * `centerNode` troca o botão central por outro elemento (ex.: o liga/desliga do parceiro).
 */
export function PartnerTabBar<K extends string>({
  items,
  center,
  centerNode,
  active,
  onChange,
}: {
  items: TabItem<K>[];
  center?: K;
  centerNode?: ReactNode;
  active: K;
  onChange: (key: K) => void;
}) {
  const { scheme } = useTheme();
  const t = PARTNER_THEME[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const height = BAR_BODY + Math.max(insets.bottom, 34);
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
        onPress={() => onChange(it.key)}
        style={styles.item}
      >
        <View>
          <Icon
            name={it.icon}
            size={22}
            color={on ? t.text : t.secondary}
            strokeWidth={on ? 2.1 : 1.7}
          />
          {it.badge && !on ? <View style={[styles.dot, { borderColor: t.bar }]} /> : null}
        </View>
        <Text
          style={[
            styles.label,
            {
              color: on ? t.text : t.secondary,
              fontFamily: on ? fontFamily.bodyBold : fontFamily.bodyMedium,
            },
          ]}
          numberOfLines={1}
        >
          {it.label}
        </Text>
        {on ? <View style={styles.activeMark} /> : null}
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          height,
          backgroundColor: t.bar,
          borderTopColor: t.border,
        },
        Platform.OS === 'web' ? ({ boxShadow: t.barShadow } as object) : styles.nativeShadow,
      ]}
    >
      {sides.slice(0, half).map(side)}
      {centerNode ? (
        <View style={styles.centerSlot}>{centerNode}</View>
      ) : mid ? (
        <View style={styles.centerSlot}>
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={mid.label}
            accessibilityState={{ selected: active === mid.key }}
            onPress={() => onChange(mid.key)}
            style={[
              styles.center,
              Platform.OS === 'web'
                ? ({
                    boxShadow: `0 0 0 6px ${t.bar}, 0 8px 28px rgba(203,250,56,.55)`,
                  } as object)
                : { borderWidth: 6, borderColor: t.bar },
            ]}
          >
            <LogoSymbol size={34} on="limao" />
            <Text style={styles.centerLabel}>{mid.label}</Text>
          </Pressable>
        </View>
      ) : null}
      {sides.slice(half).map(side)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 14,
    paddingHorizontal: 10,
  },
  nativeShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  item: { flex: 1, alignItems: 'center', gap: 5, paddingTop: 6, minHeight: 56 },
  label: { fontSize: 12 },
  activeMark: { width: 18, height: 3, borderRadius: 2, backgroundColor: palette.lime },
  dot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: palette.error,
    borderWidth: 2,
  },
  centerSlot: { width: 90, alignItems: 'center' },
  center: {
    position: 'absolute',
    top: -40,
    width: 84,
    height: 84,
    borderRadius: 24,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  centerLabel: { fontFamily: fontFamily.displayExtrabold, fontSize: 13, color: palette.graphite },
});
