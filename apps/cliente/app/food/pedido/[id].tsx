import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Badge,
  Button,
  FormError,
  Icon,
  Modal,
  SecurityCodeCard,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { brl, FOOD_STATUS } from '../../../src/food';
import { FoodPhoto, SumRow } from '../../../src/FoodUI';
import { goBack } from '../../../src/nav';

interface FoodOrder {
  id: string;
  code: string;
  status: string;
  items: {
    name: string;
    qty: number;
    line_total: number;
    options: { name: string }[];
    notes: string | null;
    photo_path: string | null;
  }[];
  subtotal: number;
  delivery_fee: number;
  delivery_discount: number;
  discount_coupon: number;
  discount_points: number;
  points_used: number;
  tier_free_delivery: boolean;
  redemption_id: string | null;
  total: number;
  points_earned: number;
  payment_method: string;
  payment_status: string;
  notes: string | null;
  accept_deadline: string;
  accepted_at: string | null;
  ready_at: string | null;
  prep_minutes: number | null;
  delivery_order_id: string | null;
  delivered_by: string;
  cancel_reason: string | null;
  created_at: string;
  restaurant: { name: string; slug: string; logo_path: string | null };
}
interface Ev {
  status: string;
  created_at: string;
  note: string | null;
}

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const STEPS = ['novo', 'em_preparo', 'em_transito', 'entregue'] as const;
const RANK: Record<string, number> = {
  novo: 0,
  aceito: 1,
  em_preparo: 1,
  pronto: 2,
  coletado: 2,
  em_transito: 2,
  entregue: 3,
};

/** 23d · Acompanhamento do pedido do Food (atualiza ao vivo). */
export default function AcompanharFood() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const [o, setO] = useState<FoodOrder | null | undefined>(undefined);
  const [events, setEvents] = useState<Ev[]>([]);
  const [now, setNow] = useState(Date.now());
  const [cancel, setCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secCode, setSecCode] = useState<string | null>(null);
  const deliveryId = o?.delivered_by === 'motoboy' ? o.delivery_order_id : null;

  useEffect(() => {
    if (!deliveryId) return;
    void client
      .rpc('get_security_code', { p_order_id: deliveryId })
      .then(({ data }) => setSecCode(data ?? null));
  }, [client, deliveryId]);

  const load = useCallback(async () => {
    const [f, e] = await Promise.all([
      client
        .from('food_orders')
        .select(
          'id, code, status, items, subtotal, delivery_fee, delivery_discount, discount_coupon, discount_points, points_used, tier_free_delivery, redemption_id, total, payment_method, payment_status, notes, accept_deadline, accepted_at, ready_at, prep_minutes, points_earned, delivery_order_id, delivered_by, cancel_reason, created_at, restaurant:restaurants(name, slug, logo_path)',
        )
        .eq('id', id)
        .maybeSingle(),
      client
        .from('food_order_events')
        .select('status, created_at, note')
        .eq('food_order_id', id)
        .order('created_at'),
    ]);
    setO((f.data as unknown as FoodOrder) ?? null);
    setEvents((e.data as Ev[]) ?? []);
  }, [client, id]);

  useEffect(() => {
    void load();
    const ch = client
      .channel(`food-${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_orders', filter: `id=eq.${id}` },
        () => void load(),
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'food_order_events',
          filter: `food_order_id=eq.${id}`,
        },
        () => void load(),
      )
      .subscribe();
    const t = setInterval(() => setNow(Date.now()), 1000);
    // Reserva: se o tempo real cair, a tela continua andando (validação do piloto, D4).
    const poll = setInterval(() => void load(), 15_000);
    return () => {
      clearInterval(t);
      clearInterval(poll);
      void client.removeChannel(ch);
    };
  }, [client, id, load]);

  if (o === undefined) {
    return (
      <AuthLayout onBack={() => goBack('/(tabs)/food')} headerTitle="Pedido">
        <Skeleton height={220} rounded={18} />
      </AuthLayout>
    );
  }
  if (!o) {
    return (
      <AuthLayout onBack={() => router.replace('/(tabs)/food')} headerTitle="Pedido">
        <Text tone="secondary">Pedido não encontrado.</Text>
      </AuthLayout>
    );
  }

  const ended = o.status === 'recusado' || o.status === 'cancelado';
  const rank = RANK[o.status] ?? 0;
  const left = Math.max(0, Math.round((new Date(o.accept_deadline).getTime() - now) / 1000));
  const at = (s: string) => events.find((e) => e.status === s)?.created_at;
  const eta = o.ready_at ? new Date(new Date(o.ready_at).getTime() + 15 * 60_000) : null;

  const steps: { title: string; detail: string }[] = [
    {
      title: rank >= 1 ? 'Pedido confirmado' : 'Aguardando a loja aceitar',
      detail:
        rank >= 1 && o.accepted_at
          ? `${o.restaurant.name} aceitou às ${hhmm(o.accepted_at)}`
          : left > 0
            ? `A loja tem ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} para responder`
            : 'Confirmando com a loja…',
    },
    {
      title: 'Em preparo',
      detail: o.ready_at
        ? `Pronto às ${hhmm(o.ready_at)}`
        : o.prep_minutes
          ? `Cerca de ${o.prep_minutes} min`
          : 'A cozinha começa assim que aceitar',
    },
    {
      title: 'Saiu para entrega',
      detail:
        o.delivered_by === 'loja'
          ? 'Entrega feita pela própria loja'
          : 'Um motoboy parceiro leva até você',
    },
    { title: 'Entregue', detail: 'Informe o código de entrega ao motoboy' },
  ];

  const doCancel = async () => {
    setCancel(false);
    setError(null);
    const { error: e } = await client.rpc('food_order_cancel', { p_order: o.id });
    if (e) return setError(rpcMessage(e));
    await load();
  };

  return (
    <AuthLayout
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/food'))}
      headerTitle={`#${o.code}`}
    >
      <View style={[styles.hero, { backgroundColor: colors.surface }]}>
        <FoodPhoto path={o.restaurant.logo_path} style={styles.logo} radius={14} icon="Store" />
        <View style={styles.flex}>
          <Text variant="caption" tone="secondary">
            {ended ? 'Pedido' : eta ? 'Chega às' : 'Pedido em'}
          </Text>
          <Text variant="title1">
            {ended
              ? FOOD_STATUS[o.status]?.label
              : eta
                ? hhmm(eta.toISOString())
                : o.restaurant.name}
          </Text>
        </View>
        <Badge
          label={FOOD_STATUS[o.status]?.label ?? o.status}
          tone={FOOD_STATUS[o.status]?.tone ?? 'neutral'}
        />
      </View>

      {ended ? (
        <View style={[styles.note, { backgroundColor: colors.fill }]}>
          <Icon name="Info" size={16} color={colors.textSecondary} />
          <Text variant="small" tone="secondary" style={styles.flex}>
            {o.status === 'recusado'
              ? 'A loja não pôde aceitar agora.'
              : (o.cancel_reason ?? 'Pedido cancelado.')}
            {o.payment_status === 'estornado' ? ' O valor foi estornado.' : ''}
          </Text>
        </View>
      ) : (
        <View style={styles.timeline}>
          {steps.map((s, i) => {
            const done = i < rank || (i === rank && i === STEPS.length - 1);
            const current = i === rank && !done;
            return (
              <View key={s.title} style={styles.step}>
                <View style={styles.rail}>
                  <View
                    style={[
                      styles.dot,
                      done
                        ? { backgroundColor: palette.graphite }
                        : current
                          ? {
                              backgroundColor: palette.lime,
                              borderColor: palette.graphite,
                              borderWidth: 2,
                            }
                          : { backgroundColor: colors.fill },
                    ]}
                  >
                    {done ? <Icon name="Check" size={12} color={palette.lime} /> : null}
                  </View>
                  {i < steps.length - 1 ? (
                    <View
                      style={[
                        styles.line,
                        { backgroundColor: i < rank ? palette.graphite : colors.fill },
                      ]}
                    />
                  ) : null}
                </View>
                <View style={[styles.flex, styles.stepText]}>
                  <Text variant="bodyStrong" tone={!done && !current ? 'secondary' : undefined}>
                    {s.title}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    {s.detail}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {deliveryId && secCode && ['pronto', 'coletado', 'em_transito'].includes(o.status) ? (
        <SecurityCodeCard code={secCode} />
      ) : null}

      {deliveryId && !ended && o.status !== 'entregue' ? (
        <Button
          label="Acompanhar o motoboy no mapa"
          iconLeft="Map"
          variant="outline"
          onPress={() => router.push(`/pedido/${deliveryId}`)}
        />
      ) : null}

      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        {o.items.map((it, i) => (
          <View key={i} style={styles.itemRow}>
            <Text variant="bodyStrong">{it.qty}×</Text>
            <View style={styles.flex}>
              <Text>{it.name}</Text>
              {it.options.length || it.notes ? (
                <Text variant="caption" tone="secondary">
                  {[it.options.map((x) => x.name).join(' · '), it.notes]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
            </View>
            <Text>{brl(it.line_total)}</Text>
          </View>
        ))}
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <SumRow label="Subtotal" value={brl(o.subtotal)} />
        <SumRow
          label="Entrega"
          value={Number(o.delivery_fee) === 0 ? 'Grátis' : brl(o.delivery_fee)}
        />
        {Number(o.delivery_discount) ? (
          <SumRow
            tone="success"
            label={
              o.tier_free_delivery
                ? 'Entrega grátis (nível)'
                : o.redemption_id
                  ? 'Entrega grátis (prêmio)'
                  : 'Entrega grátis (cupom)'
            }
            value={`− ${brl(o.delivery_discount)}`}
          />
        ) : null}
        {Number(o.discount_points) ? (
          <SumRow
            tone="success"
            label={`Pontos (${o.points_used.toLocaleString('pt-BR')} pts)`}
            value={`− ${brl(o.discount_points)}`}
          />
        ) : null}
        {Number(o.discount_coupon) ? (
          <SumRow
            tone="success"
            label={o.redemption_id ? 'Prêmio do Rewards' : 'Cupom'}
            value={`− ${brl(o.discount_coupon)}`}
          />
        ) : null}
        <SumRow strong label="Total" value={brl(o.total)} />
        {o.points_earned > 0 && !ended ? (
          <SumRow
            tone="success"
            label={
              o.status === 'entregue'
                ? 'Rewards · pontos recebidos'
                : 'Rewards · pendentes até a entrega'
            }
            value={`+ ${o.points_earned.toLocaleString('pt-BR')} pts`}
          />
        ) : null}
        <Text variant="caption" tone="secondary">
          {o.payment_method === 'pix'
            ? 'Pix'
            : o.payment_method === 'cartao'
              ? 'Cartão'
              : 'Dinheiro na entrega'}{' '}
          ·{' '}
          {o.payment_status === 'pago'
            ? 'pago'
            : o.payment_status === 'estornado'
              ? 'estornado'
              : 'a pagar'}
          {at('novo') ? ` · feito às ${hhmm(at('novo')!)}` : ''}
        </Text>
      </View>

      <Button
        label={`Conversar com ${o.restaurant.name}`}
        variant="outline"
        iconLeft="MessageCircle"
        onPress={() => router.push({ pathname: '/food/chat/[id]', params: { id: o.id } })}
      />
      {o.status === 'novo' || o.status === 'aceito' ? (
        <Button label="Cancelar pedido" variant="ghost" onPress={() => setCancel(true)} />
      ) : null}
      {ended ? (
        <Button label="Voltar ao Food" onPress={() => router.replace('/(tabs)/food')} />
      ) : null}
      <FormError message={error} />
      <Modal
        visible={cancel}
        onClose={() => setCancel(false)}
        icon="TriangleAlert"
        tone="danger"
        title="Cancelar o pedido?"
        description="A loja ainda não começou o preparo. Tudo que foi pago volta para você."
        confirmLabel="Cancelar pedido"
        cancelLabel="Manter"
        onConfirm={() => void doCancel()}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 },
  logo: { width: 48, height: 48 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  timeline: { gap: 0, paddingHorizontal: 4 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 24 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: 22 },
  stepText: { paddingBottom: 16, gap: 2 },
  card: { borderRadius: 18, padding: 14, gap: 8 },
  itemRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  divider: { height: 1, marginVertical: 4 },
});
