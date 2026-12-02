import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { channelName } from '@motofreela/db';
import { LogoSymbol, Text, type IconName } from '@motofreela/ui/native';
import {
  CH,
  ChatAvatar,
  ChatHeader,
  Conversation,
  StageRing,
  hhmm,
  orderStage,
  type ChatEvent,
} from '../../../src/ChatKit';
import { brl, foodPhoto } from '../../../src/food';
import { goBack } from '../../../src/nav';

interface FoodChatOrder {
  id: string;
  code: string;
  status: string;
  total: number;
  points_earned: number;
  prep_minutes: number | null;
  accepted_at: string | null;
  delivered_at: string | null;
  updated_at: string;
  created_at: string;
  items: { name: string; qty: number }[];
  restaurant: { id: string; name: string; logo_path: string | null; prep_time_min: number | null };
}

const ENDED = ['entregue', 'recusado', 'cancelado'];
const EVENT: Record<string, [IconName, string]> = {
  novo: ['Send', 'Pedido enviado para a loja'],
  aceito: ['CircleCheck', 'A loja aceitou seu pedido'],
  em_preparo: ['ChefHat', 'Seu pedido está em preparo'],
  pronto: ['PackageCheck', 'Pedido pronto'],
  coletado: ['Bike', 'O motoboy coletou seu pedido'],
  em_transito: ['Navigation', 'Saiu para entrega'],
  entregue: ['House', 'Pedido entregue'],
  recusado: ['CircleX', 'A loja recusou o pedido'],
  cancelado: ['CircleX', 'Pedido cancelado'],
};

/** 28c · Conversa com o restaurante: pedido e itens no topo, aviso dos pontos do Rewards. */
export default function ChatRestaurante() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const [o, setO] = useState<FoodChatOrder | null>(null);
  const [rawEvents, setRawEvents] = useState<{ id: number; status: string; created_at: string }[]>(
    [],
  );
  const [reply, setReply] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [f, ev] = await Promise.all([
      client
        .from('food_orders')
        .select(
          'id, code, status, total, points_earned, prep_minutes, accepted_at, delivered_at, updated_at, created_at, items, restaurant:restaurants(id, name, logo_path, prep_time_min)',
        )
        .eq('id', id)
        .maybeSingle(),
      client
        .from('food_order_events')
        .select('id, status, created_at')
        .eq('food_order_id', id)
        .order('created_at'),
    ]);
    setO((f.data as unknown as FoodChatOrder) ?? null);
    setRawEvents(ev.data ?? []);
  }, [client, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const restaurantId = o?.restaurant.id;
  useEffect(() => {
    if (!restaurantId) return;
    void client
      .rpc('chat_reply_minutes', { p_restaurant: restaurantId })
      .then(({ data }) => setReply(typeof data === 'number' ? data : null));
  }, [client, restaurantId]);

  useEffect(() => {
    if (!id) return;
    const ch = client
      .channel(channelName(`chat-food-${id}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'food_orders', filter: `id=eq.${id}` },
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
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, id, load]);

  const events: ChatEvent[] = useMemo(
    () =>
      rawEvents
        .filter((e) => EVENT[e.status])
        .map((e) => ({
          id: `ev-${e.id}`,
          at: e.created_at,
          icon: EVENT[e.status]![0],
          text: EVENT[e.status]![1],
        })),
    [rawEvents],
  );

  const ended = o ? ENDED.includes(o.status) : false;
  const closedAt = o && ended ? (o.delivered_at ?? o.updated_at) : null;
  const readOnly = !!closedAt && Date.now() - new Date(closedAt).getTime() > 24 * 3600_000;
  const stage = orderStage('food', o?.status ?? 'novo');
  const base = o ? new Date(o.accepted_at ?? o.created_at).getTime() : Date.now();
  const prep = o?.prep_minutes ?? o?.restaurant.prep_time_min ?? 25;
  const eta = new Date(base + (prep + 15) * 60_000).toISOString();
  const items = (o?.items ?? []).map((i) => `${i.qty}× ${i.name}`).join(' · ');

  // Aviso dos pontos: uma vez por pedido, logo depois de ele ser feito.
  const extra =
    o && o.points_earned > 0 && o.status !== 'recusado' && o.status !== 'cancelado'
      ? [
          {
            id: 'rewards',
            at: new Date(new Date(o.created_at).getTime() + 1).toISOString(),
            node: (
              <View style={styles.pts}>
                <View style={styles.ptsIcon}>
                  <LogoSymbol size={16} />
                </View>
                <View style={styles.ptsText}>
                  <Text style={styles.ptsTitle} color={CH.ink}>
                    +{o.points_earned.toLocaleString('pt-BR')} pts
                  </Text>
                  <Text style={styles.ptsSub} color={CH.muted}>
                    {o.status === 'entregue'
                      ? 'já entraram na sua conta do Rewards'
                      : 'entram quando o pedido for entregue'}
                  </Text>
                </View>
              </View>
            ),
          },
        ]
      : [];

  const name = o?.restaurant.name ?? 'Restaurante';
  return (
    <Conversation
      refId={id}
      kind="food"
      readOnly={readOnly}
      placeholder={`Mensagem para ${name}`}
      quickReplies={
        ended ? ['Obrigado!'] : ['Obrigado!', 'Quanto tempo falta?', 'Mudar observação']
      }
      events={events}
      extra={extra}
      header={
        <ChatHeader
          onBack={() => goBack('/(tabs)/mensagens')}
          avatar={<ChatAvatar name={name} url={foodPhoto(o?.restaurant.logo_path)} tone="branco" />}
          title={name}
          subtitle={reply ? `Responde em ~${reply} min` : ' '}
          right={
            o ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver pedido"
                onPress={() => router.push({ pathname: '/food/pedido/[id]', params: { id: o.id } })}
                style={styles.orderBtn}
              >
                <Text style={styles.orderBtnText} color={CH.ink}>
                  Pedido
                </Text>
              </Pressable>
            ) : null
          }
        />
      }
      context={
        o ? (
          <View style={styles.ctx}>
            <View style={styles.ctxTop}>
              <StageRing size={44} progress={stage.progress} lime>
                <Text style={styles.ringText} color={CH.ink}>
                  {stage.step}/{stage.total}
                </Text>
              </StageRing>
              <View style={styles.ctxText}>
                <Text style={styles.ctxLabel} color={CH.muted} numberOfLines={1}>
                  #{o.code} · {stage.label}
                </Text>
                <Text style={styles.ctxTitle} color={CH.ink} numberOfLines={1}>
                  {o.status === 'entregue'
                    ? `Entregue às ${hhmm(o.delivered_at ?? o.updated_at)}`
                    : ended
                      ? 'Pedido encerrado'
                      : `Previsão de entrega ${hhmm(eta)}`}
                </Text>
              </View>
              <Text style={styles.total} color={CH.ink}>
                {brl(o.total)}
              </Text>
            </View>
            {items ? (
              <Text style={styles.items} color="#474B47" numberOfLines={1}>
                {items}
              </Text>
            ) : null}
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  orderBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: CH.card,
    justifyContent: 'center',
  },
  orderBtnText: { fontSize: 13, fontWeight: '600' },
  ctx: {
    marginTop: 12,
    marginHorizontal: 16,
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: CH.card,
  },
  ctxTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ringText: { fontSize: 11, fontWeight: '700' },
  ctxText: { flex: 1, minWidth: 0, gap: 2 },
  ctxLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.66 },
  ctxTitle: { fontSize: 14, fontWeight: '600' },
  total: { fontSize: 13, fontWeight: '600' },
  items: { fontSize: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: CH.line },
  pts: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: CH.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C9CEC6',
  },
  ptsIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: CH.limeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ptsText: { gap: 1 },
  ptsTitle: { fontSize: 13, fontWeight: '600' },
  ptsSub: { fontSize: 12 },
});
