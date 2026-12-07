/** Peças visuais 42a usadas em Ganhos, Indica e Promoções. */
import type { ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { palette } from '@motofreela/ui';
import {
  Icon,
  LogoSymbol,
  Text,
  useCardShadow,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';

/** Segmentado compacto (Hoje · Semana · Mês): ativo grafite no claro, limão no escuro. */
export function PillSegment<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[styles.seg, { backgroundColor: dark ? colors.surface : colors.fill }]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[
              styles.segItem,
              on && { backgroundColor: dark ? palette.lime : '#FFFFFF' },
              on && !dark && Platform.OS === 'web'
                ? ({ boxShadow: '0 1px 3px rgba(59,70,60,.12)' } as object)
                : null,
            ]}
          >
            <Text
              style={[
                styles.segText,
                {
                  color: on ? (dark ? palette.graphite : colors.text) : colors.textSecondary,
                  fontWeight: on ? '700' : '500',
                },
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Cartão grafite com o símbolo da marca em marca-d'água. */
export function InkCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.ink, { backgroundColor: colors.fill, borderColor: colors.fill }, style]}>
      <View style={styles.mark} pointerEvents="none">
        <LogoSymbol size={190} color="rgba(59,70,60,0.04)" dot={false} />
      </View>
      {children}
    </View>
  );
}

/** Cartão de superfície 42a (raio 24, borda fina e sombra). */
export function SurfaceCard({
  children,
  style,
  onPress,
  label,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  label?: string;
}) {
  const { colors } = useTheme();
  const shadow = useCardShadow();
  const s = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.border },
    shadow,
    style,
  ];
  if (!onPress) return <View style={s}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s, { opacity: pressed ? 0.9 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** Quadrado de ícone 38 px, raio 13. */
export function Tile({
  icon,
  tone = 'soft',
}: {
  icon: IconName;
  tone?: 'soft' | 'lime' | 'limeSoft';
}) {
  const { colors, scheme } = useTheme();
  const bg =
    tone === 'lime'
      ? palette.lime
      : tone === 'limeSoft'
        ? colors.primarySoft
        : scheme === 'dark'
          ? colors.fill
          : '#F3F4F1';
  const fg =
    tone === 'lime'
      ? palette.graphite
      : tone === 'limeSoft'
        ? (colors.onPrimarySoft ?? colors.text)
        : colors.text;
  return (
    <View style={[styles.tile, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={fg} />
    </View>
  );
}

/** Etiqueta pequena (Pendente, Food, Indicação, Pago). */
export function Tag({
  label,
  tone,
}: {
  label: string;
  tone: 'lime' | 'limeSoft' | 'warning' | 'success';
}) {
  const { colors } = useTheme();
  const c = {
    lime: { bg: palette.lime, fg: palette.graphite },
    limeSoft: { bg: colors.primarySoft, fg: colors.onPrimarySoft ?? colors.text },
    warning: { bg: '#FEF3C7', fg: '#92400E' },
    success: { bg: '#DCFCE7', fg: '#166534' },
  }[tone];
  return (
    <View style={[styles.tag, { backgroundColor: c.bg }]}>
      <Text style={[styles.tagText, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

/** Cabeçalho com voltar, título e ação à direita (ex.: Regras). */
export function BackHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { colors } = useTheme();
  const shadow = useCardShadow();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/ganhos'))}
        style={[
          styles.back,
          { backgroundColor: colors.surface, borderColor: colors.border },
          shadow,
        ]}
      >
        <Icon name="ArrowLeft" size={20} color={colors.text} />
      </Pressable>
      <Text
        style={[styles.headerTitle, { color: colors.text }]}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {right}
    </View>
  );
}

/** Botão verde-limão grande (Sacar, Compartilhar). */
export function LimeButton({
  label,
  icon,
  onPress,
  disabled,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.lime,
        { backgroundColor: disabled ? colors.fill : palette.lime, opacity: pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {icon ? (
        <Icon name={icon} size={19} color={disabled ? colors.textSecondary : palette.graphite} />
      ) : null}
      <Text
        style={[styles.limeText, { color: disabled ? colors.textSecondary : palette.graphite }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Botão secundário (fundo #F3F4F1). */
export function SoftButton({
  label,
  icon,
  onPress,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.lime,
        {
          backgroundColor: colors.fill,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={colors.text} /> : null}
      <Text style={[styles.limeText, { color: colors.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', borderRadius: 999, padding: 4, gap: 2 },
  segItem: { height: 34, paddingHorizontal: 13, borderRadius: 999, justifyContent: 'center' },
  segText: { fontSize: 13 },
  ink: { borderRadius: 26, padding: 18, overflow: 'hidden', borderWidth: 1 },
  mark: { position: 'absolute', right: -42, top: -36, opacity: 0.06 },
  card: { borderRadius: 24, borderWidth: 1, padding: 16 },
  tile: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tag: {
    height: 22,
    borderRadius: 7,
    paddingHorizontal: 7,
    justifyContent: 'center',
    alignSelf: 'flex-end',
  },
  tagText: { fontSize: 11, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', letterSpacing: -0.5 },
  lime: {
    height: 54,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  limeText: { fontSize: 15, fontWeight: '700' },
});
