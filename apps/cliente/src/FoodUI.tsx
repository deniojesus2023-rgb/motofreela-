import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { palette } from '@motofreela/ui';
import { Icon, Text, useTheme } from '@motofreela/ui/native';
import { useGift } from './customerRef';
import { bagCount, bagSubtotal, brl, foodPhoto, useBag, type FoodQuote } from './food';

/** Foto do produto/loja; sem foto, um bloco neutro com o ícone de prato. */
export function FoodPhoto({
  path,
  style,
  radius = 14,
  icon = 'UtensilsCrossed',
}: {
  path: string | null | undefined;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  icon?: 'UtensilsCrossed' | 'Store' | 'Image';
}) {
  const { colors } = useTheme();
  const url = foodPhoto(path);
  return (
    <View
      style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: colors.fill }, style]}
    >
      {url ? (
        <Image
          source={{ uri: url }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Icon name={icon} size={22} color={colors.textTertiary} />
        </View>
      )}
    </View>
  );
}

/** Controle de quantidade (pílula grafite com − n +), como na grade 21c e na sacola 23b. */
export function QtyPill({
  qty,
  onChange,
  label,
  compact,
}: {
  qty: number;
  onChange: (q: number) => void;
  label: string;
  compact?: boolean;
}) {
  if (qty <= 0) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Adicionar ${label}`}
        onPress={() => onChange(1)}
        style={[styles.plus, compact && styles.plusCompact]}
        hitSlop={6}
      >
        <Icon name="Plus" size={18} color={palette.graphite} />
      </Pressable>
    );
  }
  return (
    <View
      style={[styles.pill, compact && styles.pillCompact]}
      accessibilityLabel={`${qty} ${label}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tirar um ${label}`}
        onPress={() => onChange(qty - 1)}
        style={styles.pillBtn}
        hitSlop={6}
      >
        <Icon name="Minus" size={16} color="#FFFFFF" />
      </Pressable>
      <Text variant="bodyStrong" color="#FFFFFF" style={styles.qty}>
        {qty}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Mais um ${label}`}
        onPress={() => onChange(Math.min(50, qty + 1))}
        style={styles.pillBtn}
        hitSlop={6}
      >
        <Icon name="Plus" size={16} color={palette.lime} />
      </Pressable>
    </View>
  );
}

/** Linha do resumo (valores). */
export function SumRow({
  label,
  value,
  tone,
  strong,
}: {
  label: string;
  value: string;
  tone?: 'success';
  strong?: boolean;
}) {
  const { colors } = useTheme();
  const color = tone === 'success' ? colors.success : undefined;
  return (
    <View style={styles.sumRow}>
      <Text
        variant={strong ? 'bodyStrong' : 'body'}
        tone={strong || tone ? undefined : 'secondary'}
        color={color}
      >
        {label}
      </Text>
      <Text variant={strong ? 'title3' : 'body'} color={color}>
        {value}
      </Text>
    </View>
  );
}

/** Linhas de desconto do resumo: entrega grátis (cupom, prêmio ou nível), cupom/prêmio e pontos. */
export function DiscountRows({ quote }: { quote: FoodQuote }) {
  const gift = useGift();
  const tier = quote.rewards?.tier_delivery;
  const shipLabel = tier?.applied
    ? `Entrega grátis · nível ${tier.tier}`
    : quote.redemption?.id
      ? 'Entrega grátis (prêmio)'
      : 'Entrega grátis (cupom)';
  const discLabel = quote.redemption?.id
    ? `Prêmio · ${quote.redemption.name}`
    : gift && quote.coupon?.code === gift.code
      ? `Indicação de ${gift.referrer}`
      : 'Cupom';
  const pts = quote.rewards?.points_used ?? 0;
  return (
    <>
      {quote.delivery_discount ? (
        <SumRow tone="success" label={shipLabel} value={`− ${brl(quote.delivery_discount)}`} />
      ) : null}
      {quote.discount_coupon ? (
        <SumRow tone="success" label={discLabel} value={`− ${brl(quote.discount_coupon)}`} />
      ) : null}
      {quote.discount_points ? (
        <SumRow
          tone="success"
          label={`Pontos (${pts.toLocaleString('pt-BR')} pts)`}
          value={`− ${brl(quote.discount_points)}`}
        />
      ) : null}
    </>
  );
}

/** Barra "Ver sacola" fixa embaixo (21c). */
export function BagBar({ bottom = 20 }: { bottom?: number }) {
  const bag = useBag();
  const n = bagCount(bag);
  if (!n) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver sacola, ${n} ${n === 1 ? 'item' : 'itens'}, ${brl(bagSubtotal(bag))}`}
      onPress={() => router.push('/food/sacola')}
      style={[styles.bar, { bottom }]}
    >
      <View style={styles.barCount}>
        <Text variant="bodyStrong" color={palette.lime}>
          {n}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong" color={palette.graphite}>
          Ver sacola
        </Text>
        <Text variant="caption" color={palette.graphite} numberOfLines={1}>
          {bag.restaurant?.name}
        </Text>
      </View>
      <Text variant="title3" color={palette.graphite}>
        {brl(bagSubtotal(bag))}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sumRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  plus: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusCompact: { width: 32, height: 32, borderRadius: 10 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.graphite,
    borderRadius: 12,
    height: 36,
    paddingHorizontal: 4,
  },
  pillCompact: { height: 32 },
  pillBtn: { width: 30, height: 32, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 18, textAlign: 'center' },
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    minHeight: 60,
    borderRadius: 20,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingRight: 16,
    shadowColor: '#131713',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  barCount: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
