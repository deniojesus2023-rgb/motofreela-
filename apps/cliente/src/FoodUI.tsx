import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { fontFamily, palette } from '@motofreela/ui';
import { Icon, Text, useTheme } from '@motofreela/ui/native';
import { useGift } from './customerRef';
import { visual } from './visual';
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
  round,
}: {
  qty: number;
  onChange: (q: number) => void;
  label: string;
  compact?: boolean;
  /** Botão redondo (cartões do cardápio). */
  round?: boolean;
}) {
  if (qty <= 0) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Adicionar ${label}`}
        onPress={() => onChange(1)}
        style={[styles.plus, compact && styles.plusCompact, round && styles.plusRound]}
        hitSlop={6}
      >
        <Icon name="Plus" size={18} color={palette.graphite} />
      </Pressable>
    );
  }
  return (
    <View
      style={[styles.pill, compact && styles.pillCompact, round && styles.pillRound]}
      accessibilityLabel={`${qty} ${label}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tirar um ${label}`}
        onPress={() => onChange(qty - 1)}
        style={styles.pillBtn}
        hitSlop={6}
      >
        <Icon name="Minus" size={16} color={visual.ink} />
      </Pressable>
      <Text variant="bodyStrong" color={visual.ink} style={styles.qty}>
        {qty}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Mais um ${label}`}
        onPress={() => onChange(Math.min(50, qty + 1))}
        style={styles.pillBtn}
        hitSlop={6}
      >
        <Icon name="Plus" size={16} color={visual.ink} />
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
      <View style={styles.barIcon}>
        <Icon name="ShoppingBag" size={18} color={visual.ink} />
        <View style={styles.barCount}>
          <Text style={styles.barCountText}>{n}</Text>
        </View>
      </View>
      <View style={styles.flex}>
        <Text style={styles.barTitle}>
          {n} {n === 1 ? 'item' : 'itens'} · {brl(bagSubtotal(bag))}
        </Text>
        <Text style={styles.barSub} numberOfLines={1}>
          {bag.restaurant?.name}
        </Text>
      </View>
      <View style={styles.barGo}>
        <Text style={styles.barGoText}>Ver sacola</Text>
        <Icon name="ChevronRight" size={16} color={visual.ink} />
      </View>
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
  plusRound: { width: 40, height: 40, borderRadius: 20 },
  pillRound: { height: 40, borderRadius: 20 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.lime,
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
    height: 56,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: visual.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 8,
    paddingRight: 6,
    shadowColor: '#5C7046',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  barIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: visual.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barCount: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: visual.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barCountText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  barTitle: { fontFamily: fontFamily.bodyBold, fontSize: 14, lineHeight: 18, color: visual.ink },
  barSub: { fontSize: 12, lineHeight: 16, color: visual.sub },
  barGo: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: visual.lime,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  barGoText: { fontFamily: fontFamily.bodyBold, fontSize: 14, color: visual.ink },
});
