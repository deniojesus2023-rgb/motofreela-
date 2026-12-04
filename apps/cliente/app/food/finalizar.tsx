import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  FormError,
  Icon,
  Segmented,
  Skeleton,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { formatPoint } from '../../src/orders';
import {
  bagItems,
  bagRewardsArgs,
  bagStore,
  brl,
  etaLabel,
  useBag,
  type Bag,
  type FoodQuote,
} from '../../src/food';
import { DiscountRows, SumRow } from '../../src/FoodUI';
import { RewardsCheckout } from '../../src/RewardsUI';
import { giftUsed, useGiftAutoApply } from '../../src/giftApply';
import { goBack } from '../../src/nav';

const PAY: { key: Bag['payment']; icon: IconName; title: string; detail: string; cta: string }[] = [
  { key: 'pix', icon: 'QrCode', title: 'Pix', detail: 'Aprovação na hora', cta: 'Pagar com Pix' },
  {
    key: 'cartao',
    icon: 'CreditCard',
    title: 'Cartão de crédito',
    detail: 'Pago no app',
    cta: 'Pagar com cartão',
  },
  {
    key: 'dinheiro',
    icon: 'Banknote',
    title: 'Dinheiro na entrega',
    detail: 'Avise nas observações se precisa de troco',
    cta: 'Confirmar pedido',
  },
];

/** 23c · Finalizar: endereço, quando e pagamento. */
export default function Finalizar() {
  const { client, session } = useAuth();
  const { colors } = useTheme();
  const bag = useBag();
  const [quote, setQuote] = useState<FoodQuote | null>(null);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const submitting = useRef(false);
  const completed = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify([
    bag.lines.map((l) => [l.key, l.qty]),
    bag.coupon,
    bag.dropoff?.lat,
    bag.dropoff?.lng,
    bag.redemption?.id,
    bag.usePoints,
    bag.tierDelivery,
  ]);

  useEffect(() => {
    if (!bag.restaurant || !bag.lines.length) return;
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
        ...bagRewardsArgs(bag, true),
      })
      .then(({ data, error: e }) => {
        if (!alive) return;
        if (e) setError(rpcMessage(e));
        else setQuote(data as unknown as FoodQuote);
      });
    return () => {
      alive = false;
    };
  }, [client, key]);

  useEffect(() => {
    let alive = true;
    void bagStore.hydrated.then(() => {
      if (alive) setHydrated(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (hydrated && !bag.lines.length && !busy && !completed.current)
      router.replace('/(tabs)/food');
  }, [hydrated, bag.lines.length, busy]);

  const pendingCheckout = !!session && bag.checkout?.customerId === session.user.id;
  useGiftAutoApply(bag, true, quote, pendingCheckout);

  const pay = PAY.find((p) => p.key === bag.payment) ?? PAY[0]!;
  const blocked =
    !bag.dropoff ||
    !quote ||
    quote.total == null ||
    quote.below_min ||
    !!quote.coupon?.error ||
    !!quote.redemption?.error ||
    quote.out_of_area ||
    !quote.open_now;

  const submit = async () => {
    const customerId = session?.user.id;
    if (
      !customerId ||
      !bag.restaurant ||
      !bag.dropoff ||
      (blocked && !pendingCheckout) ||
      submitting.current ||
      completed.current
    )
      return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    const d = bag.dropoff;
    const body = {
      p_restaurant: bag.restaurant.id,
      p_items: bagItems(bag),
      p_dropoff: d.address_id
        ? { address_id: d.address_id }
        : {
            label: d.label ?? null,
            street: d.street,
            number: d.number ?? 's/n',
            district: d.district,
            lat: d.lat,
            lng: d.lng,
          },
      p_payment_method: bag.payment,
      p_notes: bag.notes || undefined,
      p_coupon: bag.coupon || undefined,
      ...bagRewardsArgs(bag, true),
    };
    try {
      const { key: checkoutKey, snapshot } = await bagStore.prepareCheckout(
        customerId,
        body,
        bag,
        !blocked,
      );
      const { data, error: e } = await client.rpc('food_order_create', {
        ...body,
        p_checkout_key: checkoutKey,
      });
      if (e || !data) {
        setError(e ? rpcMessage(e) : 'Não foi possível confirmar o pedido. Tente novamente.');
        return;
      }
      completed.current = true;
      giftUsed(bag.coupon);
      if (bagStore.get() === snapshot) bagStore.clear();
      router.replace(`/food/pedido/${data.id}`);
    } catch {
      setError('Não foi possível confirmar o pedido. Confira a sacola e tente novamente.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      onBack={() => goBack('/(tabs)/food')}
      headerTitle="Finalizar pedido"
      footer={
        <Pressable
          accessibilityRole="button"
          disabled={(blocked && !pendingCheckout) || busy}
          onPress={() => void submit()}
          style={[styles.cta, (blocked || busy) && styles.dim]}
        >
          <Text variant="bodyStrong" color={palette.graphite}>
            {busy ? 'Enviando…' : pay.cta}
          </Text>
          <Text variant="bodyStrong" color={palette.graphite}>
            {quote?.total != null ? brl(quote.total) : '—'}
          </Text>
        </Pressable>
      }
    >
      <Text variant="caption" tone="secondary" style={styles.caps}>
        Entregar em
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Trocar endereço de entrega"
        onPress={() =>
          router.push({
            pathname: '/pedido/endereco',
            params: { alvo: 'dropoff', destino: 'food' },
          })
        }
        style={[styles.box, { backgroundColor: colors.surface }]}
      >
        <View style={[styles.icon, { backgroundColor: colors.fill }]}>
          <Icon name="MapPin" size={18} color={colors.text} />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {bag.dropoff
              ? `${bag.dropoff.label ? `${bag.dropoff.label} · ` : ''}${formatPoint(bag.dropoff)}`
              : 'Escolha o endereço'}
          </Text>
          {bag.dropoff ? (
            <Text variant="caption" tone="secondary">
              {bag.dropoff.district}
            </Text>
          ) : null}
        </View>
        <Text variant="small" style={styles.bold}>
          {bag.dropoff ? 'Trocar' : 'Escolher'}
        </Text>
      </Pressable>

      <Text variant="caption" tone="secondary" style={styles.caps}>
        Quando
      </Text>
      <Segmented<'agora' | 'agendar'>
        accessibilityLabel="Quando entregar"
        size="sm"
        value="agora"
        onChange={() => undefined}
        options={[
          { value: 'agora', label: quote ? `Agora · ${etaLabel(quote.eta_min)}` : 'Agora' },
          { value: 'agendar', label: 'Agendar (em breve)' },
        ]}
      />

      <Text variant="caption" tone="secondary" style={styles.caps}>
        Pagamento
      </Text>
      <View style={[styles.payCard, { backgroundColor: colors.surface }]}>
        {PAY.map((p, i) => {
          const on = bag.payment === p.key;
          return (
            <Pressable
              key={p.key}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => bagStore.set({ payment: p.key })}
              style={[
                styles.payRow,
                i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                on && { backgroundColor: colors.primarySoft },
              ]}
            >
              <View style={[styles.icon, { backgroundColor: on ? palette.lime : colors.fill }]}>
                <Icon name={p.icon} size={18} color={palette.graphite} />
              </View>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{p.title}</Text>
                <Text variant="caption" tone="secondary">
                  {p.detail}
                </Text>
              </View>
              <View style={[styles.radio, { borderColor: on ? colors.text : colors.inputBorder }]}>
                {on ? <View style={[styles.radioDot, { backgroundColor: colors.text }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {quote?.rewards ? <RewardsCheckout quote={quote} /> : null}

      <View style={[styles.sum, { backgroundColor: colors.surface }]}>
        {!quote ? (
          <Skeleton height={80} rounded={12} />
        ) : (
          <>
            <SumRow label="Subtotal" value={brl(quote.subtotal)} />
            <SumRow
              label="Entrega · motoboy parceiro"
              value={
                quote.delivery_fee == null
                  ? '—'
                  : quote.delivery_fee === 0
                    ? 'Grátis'
                    : brl(quote.delivery_fee)
              }
            />
            <DiscountRows quote={quote} />
            <SumRow strong label="Total" value={quote.total != null ? brl(quote.total) : '—'} />
          </>
        )}
      </View>

      <View style={[styles.note, { backgroundColor: colors.primarySoft }]}>
        <Icon name="Bike" size={16} color={colors.text} />
        <Text variant="small" style={styles.flex}>
          O pedido é preparado pelo restaurante e entregue por um motoboy parceiro MotoFreela.
        </Text>
      </View>
      {quote && !quote.open_now ? (
        <FormError message="A loja fechou. Tente de novo quando ela abrir." />
      ) : null}
      {quote?.out_of_area ? (
        <FormError message="Este endereço está fora da área de entrega da loja." />
      ) : null}
      <FormError message={quote?.coupon?.error ?? quote?.redemption?.error ?? null} />
      <FormError message={error} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  dim: { opacity: 0.5 },
  caps: { textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: '600', marginBottom: -4 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18 },
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  payCard: { borderRadius: 18, overflow: 'hidden' },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 64 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  sum: { borderRadius: 18, padding: 14, gap: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14 },
  cta: {
    height: 56,
    borderRadius: 16,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
});
