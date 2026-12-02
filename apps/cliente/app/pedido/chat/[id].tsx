import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { channelName, fetchOrder, type OrderRow } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import { Icon, Text, type IconName } from '@motofreela/ui/native';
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
import { goBack } from '../../../src/nav';
import { fetchCourier, type CourierInfo } from '../../../src/orders';

const DONE = ['entregue', 'cancelada', 'sem_profissionais'];
const EVENT: Record<string, [IconName, (n: string) => string]> = {
  aceita: ['CircleCheck', (n) => `${n} aceitou sua entrega`],
  a_caminho_retirada: ['Bike', (n) => `${n} está indo para a retirada`],
  coletado: ['Package', (n) => `${n} chegou na retirada e coletou`],
  em_transito: ['Navigation', (n) => `${n} está a caminho do destino`],
  entregue: ['PackageCheck', () => 'Entrega concluída'],
  cancelada: ['CircleX', () => 'Pedido cancelado'],
};

/** Respostas rápidas conforme a etapa. */
function replies(o: OrderRow | null): string[] {
  if (!o) return [];
  switch (o.status) {
    case 'aceita':
    case 'a_caminho_retirada':
      return ['Estou no local', 'Pode demorar uns minutos', 'Obrigado!'];
    case 'coletado':
    case 'em_transito': {
      const apto = o.dropoff?.complement?.trim();
      return [...(apto ? [apto] : []), 'Estou descendo', 'Pode deixar na portaria'];
    }
    case 'entregue':
      return ['Obrigado!', 'Chegou certinho!'];
    default:
      return [];
  }
}

/** 28b · Conversa com o motoboy: pedido e código fixos no topo, eventos e respostas rápidas. */
export default function ChatMotoboy() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [courier, setCourier] = useState<CourierInfo | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [rawEvents, setRawEvents] = useState<{ id: number; status: string; created_at: string }[]>(
    [],
  );

  const refresh = useCallback(async () => {
    if (!id) return;
    const [o, ev] = await Promise.all([
      fetchOrder(client, id),
      client
        .from('order_events')
        .select('id, status, created_at')
        .eq('order_id', id)
        .order('created_at'),
    ]);
    setOrder(o);
    setRawEvents(ev.data ?? []);
    if (o?.courier_id) setCourier(await fetchCourier(client, o.courier_id));
  }, [client, id]);

  useEffect(() => {
    void refresh();
    if (id)
      void client
        .rpc('get_security_code', { p_order_id: id })
        .then(({ data }) => setCode(data ?? null));
  }, [client, id, refresh]);

  // A etapa e os eventos mudam ao vivo.
  useEffect(() => {
    if (!id) return;
    const ch = client
      .channel(channelName(`chat-pedido-${id}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` },
        () => void refresh(),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_events', filter: `order_id=eq.${id}` },
        () => void refresh(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, id, refresh]);

  const first = courier?.name.split(' ')[0] ?? 'O motoboy';
  const events: ChatEvent[] = useMemo(
    () =>
      rawEvents
        .filter((e) => EVENT[e.status])
        .map((e) => ({
          id: `ev-${e.id}`,
          at: e.created_at,
          icon: EVENT[e.status]![0],
          text: EVENT[e.status]![1](first),
        })),
    [rawEvents, first],
  );

  const stage = orderStage('entrega', order?.status ?? 'buscando');
  const done = order ? DONE.includes(order.status) : false;
  const closedAt = order && done ? (order.delivered_at ?? order.updated_at) : null;
  const readOnly = !!closedAt && Date.now() - new Date(closedAt).getTime() > 24 * 3600_000;
  const minutes =
    order?.status === 'coletado' || order?.status === 'em_transito'
      ? (order.duration_min ?? 10)
      : (order?.duration_min ?? 10) + 8;
  const eta = new Date(Date.now() + minutes * 60_000).toISOString();
  const name = courier?.name ?? 'Motoboy';
  const sub = courier
    ? [
        courier.rating ? `${courier.rating.toFixed(1).replace('.', ',')} ★` : null,
        courier.vehicle,
        courier.plate,
      ]
        .filter(Boolean)
        .join(' · ')
    : order
      ? `Pedido ${order.code}`
      : '';

  return (
    <Conversation
      refId={id}
      kind="order"
      readOnly={readOnly}
      placeholder={`Mensagem para ${first === 'O motoboy' ? 'o motoboy' : first}`}
      quickReplies={replies(order)}
      events={events}
      header={
        <ChatHeader
          onBack={() => goBack('/(tabs)/mensagens')}
          avatar={<ChatAvatar name={name} url={courier?.avatar} tone="escuro" />}
          title={name}
          subtitle={sub}
        />
      }
      context={
        order ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Pedido ${order.code}, ${stage.label}. Abrir acompanhamento`}
            onPress={() => router.push({ pathname: '/pedido/[id]', params: { id: order.id } })}
            style={styles.ctx}
          >
            <StageRing size={44} progress={stage.progress}>
              <Icon name="Bike" size={16} color={CH.ink} />
            </StageRing>
            <View style={styles.ctxText}>
              <Text style={styles.ctxLabel} color={CH.muted} numberOfLines={1}>
                #{order.code} · {stage.label}
              </Text>
              <Text style={styles.ctxTitle} color={CH.ink} numberOfLines={1}>
                {order.status === 'entregue'
                  ? `Entregue às ${hhmm(order.delivered_at ?? order.updated_at)}`
                  : done
                    ? 'Pedido encerrado'
                    : `Chega por volta de ${hhmm(eta)}`}
              </Text>
            </View>
            {code && !done ? (
              <View style={styles.code} accessibilityLabel={`Código de segurança ${code}`}>
                <Text style={styles.codeLabel} color={CH.ink}>
                  CÓDIGO
                </Text>
                <Text style={styles.codeValue} color={CH.ink}>
                  {code}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  ctx: {
    marginTop: 12,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: CH.card,
  },
  ctxText: { flex: 1, minWidth: 0, gap: 2 },
  ctxLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.66 },
  ctxTitle: { fontSize: 14, fontWeight: '600' },
  code: {
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: CH.lime,
  },
  codeLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 0.54 },
  codeValue: { fontFamily: fontFamily.display, fontSize: 15, letterSpacing: 1.8 },
});
