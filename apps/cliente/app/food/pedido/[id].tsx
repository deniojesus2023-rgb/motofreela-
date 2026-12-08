import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import {
  AuthLayout,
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
import { SumRow } from '../../../src/FoodUI';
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
          : 'Um entregador MotoFreela leva até você',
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
      <View style={styles.headRow}>
        <View style={styles.flex}>
          <Text style={styles.title}>
            {ended
              ? (FOOD_STATUS[o.status]?.label ?? o.status)
              : rank === 0
                ? 'Aguardando a loja aceitar'
                : rank === 1
                  ? 'Preparando seu pedido'
                  : rank === 2
                    ? 'A caminho de você'
                    : 'Entregue'}
          </Text>
          <Text style={styles.sub}>
            {o.restaurant.name}
            {!ended && eta ? ` · chega por volta de ${hhmm(eta.toISOString())}` : ''}
          </Text>
        </View>
        {!ended && eta && rank < 3 ? (
          <View style={styles.eta}>
            <Text style={styles.etaNum}>
              {Math.max(1, Math.round((eta.getTime() - now) / 60000))}
            </Text>
            <Text style={styles.etaMin}>min</Text>
          </View>
        ) : null}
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
        <View>
          <View style={styles.bars} accessibilityLabel={`${rank + 1} de 4 etapas`}>
            {STEPS.map((k, i) => (
              <View
                key={k}
                style={[styles.bar, { backgroundColor: i <= rank ? '#8DB600' : '#EBEEE8' }]}
              />
            ))}
          </View>
          <View style={styles.labels}>
            {['Recebido', 'Preparando', 'A caminho', 'Entregue'].map((l, i) => (
              <Text key={l} style={[styles.label, i === rank && styles.labelOn]}>
                {l}
              </Text>
            ))}
          </View>
          <Text style={styles.detail}>{steps[Math.min(rank, 3)]?.detail}</Text>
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

      <View style={styles.card}>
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

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Conversar com ${o.restaurant.name}`}
        onPress={() => router.push({ pathname: '/food/chat/[id]', params: { id: o.id } })}
        style={styles.chat}
      >
        <Text style={styles.chatText}>Falar com o restaurante</Text>
        <Icon name="MessageCircle" size={20} color="#3B463C" />
      </Pressable>
      {o.status === 'novo' || o.status === 'aceito' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar pedido"
          onPress={() => setCancel(true)}
          style={styles.cancel}
        >
          <Text style={styles.cancelText}>Cancelar pedido</Text>
        </Pressable>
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
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fontFamily.display, fontSize: 24, lineHeight: 30, color: '#3B463C' },
  sub: { fontSize: 14, color: '#687269', marginTop: 2 },
  eta: {
    minWidth: 56,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#F5F7F3',
    alignItems: 'center',
  },
  etaNum: { fontFamily: fontFamily.display, fontSize: 22, color: '#3B463C' },
  etaMin: { fontSize: 12, color: '#3B463C' },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 99 },
  labels: { flexDirection: 'row', marginTop: 10 },
  label: { flex: 1, fontSize: 12.5, color: '#687269' },
  labelOn: { color: '#3B463C', fontWeight: '600' },
  detail: { fontSize: 13, color: '#687269', marginTop: 8 },
  chat: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: '#F5F7F3',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chatText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: '#3B463C' },
  cancel: { alignItems: 'center', paddingVertical: 8 },
  cancelText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: '#D93025' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  timeline: { gap: 0, paddingHorizontal: 4 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 24 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: 22 },
  stepText: { paddingBottom: 16, gap: 2 },
  card: { borderRadius: 20, padding: 14, gap: 8, borderWidth: 1, borderColor: '#EBEEE8' },
  itemRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  divider: { height: 1, marginVertical: 4 },
});
