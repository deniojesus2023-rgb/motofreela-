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

/** Altura da barra sem a área do indicador de início (104 px com 34 px de indicador). */
export const PARTNER_BAR_BODY = 70;
const BAR_BODY = PARTNER_BAR_BODY;
/** Espaço a reservar no fim das telas do parceiro (barra e botão central). */
export const PARTNER_TAB_BAR_CLEARANCE = 140;

/**
 * Barra inferior do parceiro (50a–d): 104 px, fundo sólido e borda de 1 px no topo, quatro itens
 * com nome embaixo e o Início no centro (62 px, raio 22, limão, símbolo de 28 px, anel de 6 px
 * na cor da barra e o nome embaixo).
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
            style={styles.centerPress}
          >
            <View
              style={[
                styles.center,
                Platform.OS === 'web'
                  ? ({ boxShadow: `0 0 0 6px ${t.bar}` } as object)
                  : { borderWidth: 6, borderColor: t.bar },
              ]}
            >
              <LogoSymbol size={28} on="limao" />
            </View>
            <Text
              style={[
                styles.centerLabel,
                {
                  color: active === mid.key ? t.text : t.secondary,
                  fontFamily: active === mid.key ? fontFamily.bodyBold : fontFamily.bodyMedium,
                },
              ]}
            >
              {mid.label}
            </Text>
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
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 10,
    paddingHorizontal: 10,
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
  centerSlot: { width: 78, alignItems: 'center' },
  centerPress: { position: 'absolute', top: -10, alignItems: 'center', gap: 4, width: 78 },
  center: {
    width: 62,
    height: 62,
    borderRadius: 22,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: { fontSize: 12 },
});
