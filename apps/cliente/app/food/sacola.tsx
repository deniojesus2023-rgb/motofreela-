import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  EmptyState,
  FormError,
  Icon,
  Modal,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import {
  bagItems,
  bagStore,
  bagSubtotal,
  brl,
  etaLabel,
  foodCheckoutIntent,
  useBag,
  type FoodQuote,
} from '../../src/food';
import { FoodPhoto, QtyPill, SumRow } from '../../src/FoodUI';

/** 23b · Sacola: itens, observação, cupom e resumo. */
export default function Sacola() {
  const { client, status } = useAuth();
  const { colors } = useTheme();
  const bag = useBag();
  const [quote, setQuote] = useState<FoodQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [couponOpen, setCouponOpen] = useState(false);
  const [code, setCode] = useState(bag.coupon);
  const [clear, setClear] = useState(false);
  const logged = status === 'logado';
  const key = JSON.stringify([
    bag.lines.map((l) => [l.key, l.qty]),
    bag.coupon,
    bag.dropoff?.lat,
    bag.dropoff?.lng,
  ]);

  useEffect(() => {
    if (!logged || !bag.restaurant || !bag.lines.length) return setQuote(null);
    let alive = true;
    void client
      .rpc('food_quote', {
        p_restaurant: bag.restaurant.id,
        p_items: bagItems(bag),
        p_dropoff: bag.dropoff
          ? bag.dropoff.address_id
            ? { address_id: bag.dropoff.address_id }
            : { lat: bag.dropoff.lat, lng: bag.dropoff.lng }
          : undefined,
        p_coupon: bag.coupon || undefined,
      })
      .then(({ data, error: e }) => {
        if (!alive) return;
        if (e) {
          setError(rpcMessage(e));
          setQuote(null);
        } else {
          setError(null);
          setQuote(data as unknown as FoodQuote);
        }
      });
    return () => {
      alive = false;
    };
  }, [client, logged, key]);

  if (!bag.restaurant || !bag.lines.length) {
    return (
      <AuthLayout onBack={() => router.back()} headerTitle="Sacola">
        <EmptyState
          icon="ShoppingBag"
          title="Sua sacola está vazia"
          description="Escolha uma loja no Food e adicione os pratos."
          actionLabel="Ver lojas"
          onAction={() => router.replace('/(tabs)/food')}
        />
      </AuthLayout>
    );
  }

  const r = bag.restaurant;
  const sub = quote?.subtotal ?? bagSubtotal(bag);
  const go = () => {
    if (!logged) {
      foodCheckoutIntent.set();
      router.push('/(auth)');
      return;
    }
    router.push('/food/finalizar');
  };
  const couponOk = quote?.coupon?.code && !quote.coupon.error;

  return (
    <AuthLayout
      onBack={() => router.back()}
      headerTitle="Sacola"
      headerRight={
        <Pressable accessibilityRole="button" onPress={() => setClear(true)} hitSlop={8}>
          <Text variant="small" color={colors.error} style={styles.bold}>
            Limpar
          </Text>
        </Pressable>
      }
      footer={
        <Pressable
          accessibilityRole="button"
          disabled={!!quote?.below_min}
          onPress={go}
          style={[styles.cta, quote?.below_min && styles.dim]}
        >
          <Text variant="bodyStrong" color={palette.graphite}>
            {logged ? 'Continuar' : 'Entrar para pedir'}
          </Text>
          <Text variant="bodyStrong" color={palette.graphite}>
            {brl(quote?.total ?? sub)}
          </Text>
        </Pressable>
      }
    >
      <View style={styles.storeRow}>
        <FoodPhoto path={r.logo_path} style={styles.storeLogo} radius={20} icon="Store" />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{r.name}</Text>
          <Text variant="caption" tone="secondary">
            Entrega em {etaLabel(quote?.eta_min ?? r.prep_time_min + 15)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/food/${r.slug}`)}
          hitSlop={8}
        >
          <Text variant="small" style={styles.bold}>
            + Adicionar itens
          </Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        {bag.lines.map((l, i) => (
          <View
            key={l.key}
            style={[styles.line, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
          >
            <FoodPhoto path={l.photo_path} style={styles.linePhoto} radius={12} />
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {l.name}
              </Text>
              {l.options_label || l.notes ? (
                <Text variant="caption" tone="secondary" numberOfLines={2}>
                  {[l.options_label, l.notes].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
              <Text variant="small" style={styles.bold}>
                {brl(l.unit_price * l.qty)}
              </Text>
            </View>
            <QtyPill qty={l.qty} label={l.name} onChange={(q) => bagStore.setQty(l.key, q)} />
          </View>
        ))}
      </View>

      <View style={[styles.field, { backgroundColor: colors.surface }]}>
        <Icon name="NotebookPen" size={18} color={colors.textSecondary} />
        <TextInput
          value={bag.notes}
          onChangeText={(t) => bagStore.set({ notes: t })}
          maxLength={300}
          placeholder="Observação para o restaurante"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Observação para o restaurante"
          style={[styles.input, { color: colors.text }]}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setCouponOpen(true)}
        style={[styles.field, { backgroundColor: colors.surface }]}
      >
        <Icon name="TicketPercent" size={18} color={colors.textSecondary} />
        <Text style={styles.flex}>Cupom</Text>
        {bag.coupon ? (
          <Text
            variant="small"
            color={couponOk ? colors.success : colors.error}
            style={styles.bold}
          >
            {couponOk ? `${bag.coupon} aplicado` : (quote?.coupon?.error ?? bag.coupon)}
          </Text>
        ) : (
          <Icon name="ChevronRight" size={16} color={colors.textSecondary} />
        )}
      </Pressable>

      <View style={[styles.card, styles.sum, { backgroundColor: colors.surface }]}>
        {logged && !quote && !error ? (
          <Skeleton height={90} rounded={12} />
        ) : (
          <>
            <SumRow label="Subtotal" value={brl(sub)} />
            <SumRow
              label="Entrega · motoboy parceiro"
              value={
                quote?.delivery_fee == null
                  ? bag.dropoff
                    ? '—'
                    : 'escolha o endereço'
                  : quote.delivery_fee === 0
                    ? 'Grátis'
                    : brl(quote.delivery_fee)
              }
            />
            {quote?.delivery_discount ? (
              <SumRow
                tone="success"
                label="Entrega grátis (cupom)"
                value={`− ${brl(quote.delivery_discount)}`}
              />
            ) : null}
            {quote?.discount_coupon ? (
              <SumRow tone="success" label="Cupom" value={`− ${brl(quote.discount_coupon)}`} />
            ) : null}
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <SumRow
              strong
              label="Total"
              value={quote?.total != null ? brl(quote.total) : brl(sub)}
            />
          </>
        )}
      </View>
      {quote?.below_min ? (
        <FormError
          message={`Pedido mínimo desta loja: ${brl(quote.min_order)}. Faltam ${brl(quote.min_order - quote.subtotal)}.`}
        />
      ) : null}
      {!logged ? (
        <Text variant="small" tone="secondary">
          Você entra na conta só para confirmar o pedido. A sacola fica guardada.
        </Text>
      ) : null}
      <FormError message={error} />

      <Modal
        visible={couponOpen}
        onClose={() => setCouponOpen(false)}
        icon="TicketPercent"
        title="Cupom de desconto"
        confirmLabel={code.trim() ? 'Aplicar' : 'Remover cupom'}
        onConfirm={() => {
          bagStore.set({ coupon: code.trim().toUpperCase() });
          setCouponOpen(false);
        }}
      >
        <TextInput
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          autoCapitalize="characters"
          placeholder="Ex.: PRIMEIRA10"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Código do cupom"
          style={[styles.couponInput, { borderColor: colors.inputBorder, color: colors.text }]}
        />
      </Modal>
      <Modal
        visible={clear}
        onClose={() => setClear(false)}
        icon="Trash2"
        tone="danger"
        title="Limpar a sacola?"
        confirmLabel="Limpar"
        onConfirm={() => {
          setClear(false);
          bagStore.clear();
        }}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  dim: { opacity: 0.5 },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  storeLogo: { width: 40, height: 40 },
  card: { borderRadius: 18, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  linePhoto: { width: 54, height: 54 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  input: { flex: 1, fontSize: 15, height: 52 },
  sum: { padding: 14, gap: 8 },
  sumRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  divider: { height: 1, marginVertical: 4 },
  cta: {
    height: 56,
    borderRadius: 16,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  couponInput: {
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    letterSpacing: 1,
  },
});
