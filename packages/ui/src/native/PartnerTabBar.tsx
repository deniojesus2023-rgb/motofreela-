import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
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
/** Espaço a reservar no fim das telas do parceiro (barra + botão elevado). */
export const PARTNER_TAB_BAR_CLEARANCE = BAR_BODY + 34 + 24;

/**
 * Barra inferior do parceiro (41a/41b): 110 px, raio 30 no topo, quatro itens com nome embaixo
 * e o botão Início no centro (84 × 84, limão, elevado 26 px, com o símbolo oficial).
 * `center` é a aba do botão central; as outras ficam nas laterais na ordem dada.
 *
 * Vidro fosco: só a camada de fundo desfoca (o mapa aparece borrado por trás); ícones e textos
 * ficam por cima, nítidos. Web: backdrop-filter numa camada própria. iOS: BlurView. Android:
 * fundo quase opaco (desfoque de fundo não é confiável lá).
 */
export function PartnerTabBar<K extends string>({
  items,
  center,
  active,
  onChange,
}: {
  items: TabItem<K>[];
  center: K;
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
          <Icon name={it.icon} size={22} color={on ? t.text : t.secondary} strokeWidth={1.7} />
          {it.badge && !on ? <View style={[styles.dot, { borderColor: t.bar }]} /> : null}
        </View>
        <Text
          style={[
            styles.label,
            {
              color: on ? t.text : t.secondary,
              fontFamily: on ? fontFamily.bodySemibold : fontFamily.bodyMedium,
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

  const dark = scheme === 'dark';
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          height,
          borderColor: t.glassBorder,
          backgroundColor: Platform.OS === 'android' ? t.bar : 'transparent',
        },
        Platform.OS === 'web'
          ? ({ boxShadow: t.glassShadow, ...webLayer } as object)
          : styles.nativeShadow,
      ]}
    >
      {Platform.OS === 'web' ? (
        <View
          pointerEvents="none"
          testID="barra-vidro"
          style={[StyleSheet.absoluteFill, styles.glass, { backgroundColor: t.glass }, webBlur]}
        />
      ) : null}
      {Platform.OS === 'ios' ? (
        <BlurView
          intensity={40}
          tint={dark ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, styles.glass, { backgroundColor: t.glass }]}
        />
      ) : null}
      {sides.slice(0, half).map(side)}
      {mid ? (
        <View style={styles.centerSlot}>
          {/* Anel de 6 px em vidro, com o mesmo desfoque da barra. */}
          <View
            pointerEvents="none"
            style={[
              styles.ring,
              { borderColor: t.glassBorder },
              Platform.OS === 'web'
                ? ({ backgroundColor: t.glass, ...webBlur } as object)
                : { backgroundColor: Platform.OS === 'android' ? t.bar : t.glass },
            ]}
          />
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={mid.label}
            accessibilityState={{ selected: active === mid.key }}
            onPress={() => onChange(mid.key)}
            style={[
              styles.center,
              Platform.OS === 'web'
                ? ({ boxShadow: '0 8px 28px rgba(203,250,56,.55)' } as object)
                : null,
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

/** 12 px: as ruas do mapa (2–7 px) continuam aparecendo, só suavizadas. */
const BLUR = 12;
const webBlur = {
  backdropFilter: `saturate(170%) blur(${BLUR}px)`,
  WebkitBackdropFilter: `saturate(170%) blur(${BLUR}px)`,
} as object;
/** Camada própria de composição: evita o blur "apagar" a tela no Safari. */
const webLayer = { transform: 'translateZ(0)', isolation: 'isolate' } as object;

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 14,
    paddingHorizontal: 10,
  },
  glass: { borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' },
  ring: {
    position: 'absolute',
    top: -46,
    width: 96,
    height: 96,
    borderRadius: 30,
    borderWidth: 1,
  },
  nativeShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  item: { flex: 1, alignItems: 'center', gap: 5, paddingTop: 6, minHeight: 56 },
  label: { fontSize: 12 },
  activeMark: { width: 4, height: 4, borderRadius: 2, backgroundColor: palette.lime },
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
