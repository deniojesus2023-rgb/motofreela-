import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { formatBRL, formatDateTime, toCents } from '@motofreela/core';
import { rpcMessage, channelName } from '@motofreela/db';
import {
  AuthLayout,
  Badge,
  Button,
  Card,
  FormError,
  HeroIcon,
  Input,
  Modal,
  RouteSummary,
  Skeleton,
  Text,
  playSound,
} from '@motofreela/ui/native';
import {
  CATEGORY_LABEL,
  fetchOrder,
  formatPoint,
  PAYMENT_LABEL,
  rruleLabel,
  SIZE_LABEL,
  type OrderRow,
} from '../../../src/orders';
import { goBack } from '../../../src/nav';

/** Entrega agendada ou recorrente: resumo e cancelamento. */
export default function Agendado() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const [o, setO] = useState<OrderRow | null | undefined>(undefined);
  const [children, setChildren] = useState<
    { id: string; code: string; status: string; created_at: string }[]
  >([]);
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const order = await fetchOrder(client, id);
    setO(order);
    if (order && order.status !== 'pendente' && !order.recurrence_rule)
      router.replace(`/pedido/${order.id}`);
    const { data } = await client
      .from('orders')
      .select('id, code, status, created_at')
      .eq('parent_order_id', id)
      .order('created_at', { ascending: false })
      .limit(5);
    setChildren(data ?? []);
  }, [client, id]);
  useEffect(() => {
    void load();
    if (!id) return;
    // Na hora marcada a busca começa: avisa e abre o acompanhamento.
    const ch = client
      .channel(channelName(`agendado-${id}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` },
        (p) => {
          const n = p.new as { status: string; recurrence_rule: string | null };
          if (n.status === 'buscando' && !n.recurrence_rule) playSound('aviso');
          void load();
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, id, load]);

  const cancel = async () => {
    setAsk(false);
    const { error: e } = await client.rpc('transition_order', {
      p_order_id: id,
      p_to: 'cancelada',
      p_reason: reason.trim() || 'Cancelado pelo cliente',
    });
    if (e) return setError(rpcMessage(e));
    await load();
  };

  if (!o) {
    return (
      <AuthLayout onBack={() => goBack()} headerTitle="Agendamento">
        {o === null ? (
          <Text tone="secondary">Agendamento não encontrado.</Text>
        ) : (
          <Skeleton height={240} rounded={18} />
        )}
      </AuthLayout>
    );
  }
  const recurring = Boolean(o.recurrence_rule);
  const active = o.status === 'pendente';
  return (
    <AuthLayout
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      headerTitle={recurring ? 'Entrega recorrente' : 'Entrega agendada'}
      footer={
        active ? (
          <Button
            label={recurring ? 'Encerrar repetição' : 'Cancelar agendamento'}
            variant="danger"
            onPress={() => setAsk(true)}
          />
        ) : (
          <Button
            label="Voltar ao início"
            variant="secondary"
            onPress={() => router.replace('/(tabs)')}
          />
        )
      }
    >
      <View style={styles.center}>
        <HeroIcon
          name={active ? 'CalendarClock' : 'CalendarX'}
          tone={active ? 'lime' : 'warning'}
        />
        <Text variant="title2" align="center">
          {!active
            ? recurring
              ? 'Repetição encerrada'
              : 'Agendamento cancelado'
            : recurring
              ? `Toda semana: ${rruleLabel(o.recurrence_rule ?? '')}`
              : 'Tudo certo, está agendado'}
        </Text>
        {active && o.scheduled_for ? (
          <Text tone="secondary" align="center">
            {recurring ? 'Próxima' : 'Quando'}: {formatDateTime(new Date(o.scheduled_for))}.
            Começamos a buscar o motoboy 10 minutos antes.
          </Text>
        ) : null}
      </View>
      <RouteSummary pickup={formatPoint(o.pickup)} dropoff={formatPoint(o.dropoff)} />
      <Card>
        {[
          ['Para', o.recipient_name],
          ['Objeto', `${CATEGORY_LABEL[o.category]} · ${SIZE_LABEL[o.size]}`],
          ['Pagamento', PAYMENT_LABEL[o.payment_method]],
          [recurring ? 'Valor por entrega' : 'Total', formatBRL(toCents(Number(o.price_total)))],
        ].map(([k, v]) => (
          <View key={k} style={styles.line}>
            <Text tone="secondary">{k}</Text>
            <Text variant="bodyStrong">{v}</Text>
          </View>
        ))}
      </Card>
      {recurring && children.length ? (
        <>
          <Text variant="title3">Últimas entregas</Text>
          {children.map((c) => (
            <Card key={c.id} padding={12} onPress={() => router.push(`/pedido/${c.id}`)}>
              <View style={styles.line}>
                <Text>
                  {c.code} · {formatDateTime(new Date(c.created_at))}
                </Text>
                <Badge label={c.status} tone="neutral" />
              </View>
            </Card>
          ))}
        </>
      ) : null}
      <FormError message={error} />
      <Modal
        visible={ask}
        onClose={() => setAsk(false)}
        title={recurring ? 'Encerrar a repetição?' : 'Cancelar o agendamento?'}
        description="Nada é cobrado por agendamentos cancelados."
        icon="CalendarX"
        tone="danger"
        confirmLabel={recurring ? 'Encerrar' : 'Cancelar'}
        cancelLabel="Voltar"
        onConfirm={() => void cancel()}
      >
        <Input label="Motivo (opcional)" value={reason} onChangeText={setReason} />
      </Modal>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 8 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 12,
  },
});
