import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { arrivalLabel, useAuth, useRoute } from '@motofreela/auth';
import { formatBRL, formatTime, toCents, type OrderStatus } from '@motofreela/core';
import { rpcMessage, channelName } from '@motofreela/db';
import { fontFamily, palette, radius } from '@motofreela/ui';
import {
  BottomSheet,
  Button,
  Chip,
  CourierCard,
  EtaBadge,
  FormError,
  Icon,
  Input,
  ListGroup,
  ListItem,
  MapButton,
  MiniMap,
  Modal,
  RouteSummary,
  SecurityCodeCard,
  Skeleton,
  Text,
  TrackProgress,
  useTheme,
  type IconName,
  playSound,
} from '@motofreela/ui/native';
import {
  draftStore,
  fetchCourier,
  fetchOrder,
  formatPoint,
  type CourierInfo,
  type OrderRow,
} from '../../src/orders';
import { EntregaDetalhe } from '../../src/EntregaDetalhe';
import { LimeButton } from '../../src/PointFields';

const SIMULATION = process.env.EXPO_PUBLIC_SIMULATION === 'true';
const STEP: Partial<Record<OrderStatus, number>> = {
  aceita: 1,
  a_caminho_retirada: 2,
  coletado: 3,
  em_transito: 4,
  entregue: 5,
};
const CANCEL_REASONS = [
  'Mudei de ideia',
  'Demorou demais',
  'Endereço errado',
  'Vou levar eu mesmo',
];

/** 03/04 · Acompanhamento do pedido (todos os estados) */
export default function Acompanhamento() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [courier, setCourier] = useState<CourierInfo | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const route = useRoute(client, order?.pickup, order?.dropoff);
  const [directOpts, setDirectOpts] = useState<{ name: string; next_at: string | null } | null>(
    null,
  );
  const [sheet08, setSheet08] = useState(true);
  const isDirect = order?.origin === 'perfil' && !!order.direct_courier_id;
  useEffect(() => {
    if (!isDirect || !order) return;
    void client
      .rpc('direct_order_options', { p_order: order.id })
      .then(({ data }) =>
        setDirectOpts((data as { name: string; next_at: string | null }) ?? null),
      );
  }, [client, isDirect, order?.id, order?.status]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState(CANCEL_REASONS[0]!);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bonus, setBonus] = useState(4);
  const [soon, setSoon] = useState<string | null>(null);
  const courierId = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) return;
    const o = await fetchOrder(client, id);
    setOrder(o);
    if (o?.courier_id) {
      courierId.current = o.courier_id;
      setCourier(await fetchCourier(client, o.courier_id));
    }
  }, [client, id]);

  useEffect(() => {
    void refresh();
    if (id)
      client.rpc('get_security_code', { p_order_id: id }).then(({ data }) => setCode(data ?? null));
  }, [client, id, refresh]);

  // Tempo real: mudanças do pedido e da posição do motoboy.
  useEffect(() => {
    if (!id) return;
    const ch = client
      .channel(channelName(`pedido-${id}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` },
        () => void refresh(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, id, refresh]);

  // Posição ao vivo só do motoboy deste pedido (sem filtro, cada tela recebia o GPS de todos os motoboys).
  const courierOfOrder = order?.courier_id ?? null;
  useEffect(() => {
    if (!id || !courierOfOrder) return;
    const ch = client
      .channel(channelName(`pedido-motoboy-${id}`))
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'couriers',
          filter: `profile_id=eq.${courierOfOrder}`,
        },
        (p) => {
          const row = p.new as { last_lat?: number; last_lng?: number };
          setCourier((c) =>
            c ? { ...c, lat: row.last_lat ?? c.lat, lng: row.last_lng ?? c.lng } : c,
          );
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, id, courierOfOrder]);

  // Motoboy simulado (ambiente de testes): avança uma etapa a cada 4 s.
  const status = order?.status;
  useEffect(() => {
    if (
      !SIMULATION ||
      !id ||
      !status ||
      ['entregue', 'cancelada', 'sem_profissionais'].includes(status)
    )
      return;
    const t = setInterval(async () => {
      const { data } = await client.rpc('dev_simulate_step', { p_order_id: id });
      const r = data as { eta_min?: number | null } | null;
      setEta(r?.eta_min ?? null);
      await refresh();
    }, 4000);
    return () => clearInterval(t);
  }, [client, id, status, refresh]);

  // Som em cada mudança de etapa vista ao vivo (não na abertura da tela).
  const lastStatus = useRef<OrderStatus | null>(null);
  useEffect(() => {
    const st = order?.status ?? null;
    const prev = lastStatus.current;
    lastStatus.current = st;
    if (!prev || !st || prev === st) return;
    const sound = (
      {
        aceita: 'encontrado',
        coletado: 'aviso',
        em_transito: 'aviso',
        entregue: 'sucesso',
        sem_profissionais: 'atencao',
        cancelada: 'suave',
      } as const
    )[st as 'aceita'];
    if (sound) playSound(sound);
  }, [order?.status]);

  if (!order) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <Skeleton height={320} rounded={0} />
        <View style={styles.sheetBody}>
          <Skeleton width="60%" height={24} />
          <Skeleton width="40%" height={16} />
        </View>
      </SafeAreaView>
    );
  }

  const pickupText = formatPoint(order.pickup);
  const dropoffText = formatPoint(order.dropoff);
  const s = order.status;
  const minutes = eta ?? (s === 'coletado' || s === 'em_transito' ? (order.duration_min ?? 10) : 6);
  const first = courier?.name.split(' ')[0] ?? 'O motoboy';
  const proFirst = directOpts?.name.split(' ')[0] ?? 'O profissional';
  const nextLabel = directOpts?.next_at
    ? new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      }).format(new Date(directOpts.next_at))
    : null;
  const goTo = (id: string, scheduled: boolean) =>
    router.replace(scheduled ? `/pedido/agendado/${id}` : `/pedido/${id}`);

  const run = async (fn: () => PromiseLike<{ error: { message?: string } | null }>) => {
    setBusy(true);
    setError(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) setError(rpcMessage(e));
    await refresh();
  };

  const cancel = () =>
    run(() =>
      client.rpc('transition_order', {
        p_order_id: order.id,
        p_to: 'cancelada',
        p_reason: reason === 'Outro' ? other || 'Outro' : reason,
      }),
    ).then(() => setCancelOpen(false));

  const orderAgain = (when: 'agora' | 'agendar' = 'agora') => {
    if (order.pickup && order.dropoff) {
      draftStore.reset({
        when,
        companyId: order.company_id,
        payment: order.payment_method,
        pickup: { ...order.pickup, address_id: order.pickup_address_id },
        dropoff: { ...order.dropoff, address_id: order.dropoff_address_id },
        category: order.category,
        size: order.size,
        recipientName: order.recipient_name,
      });
    }
    router.replace('/pedido/novo');
  };

  const awaitingApproval = s === 'pendente' && order.approval_status === 'aguardando';
  if (s === 'pendente' && order.scheduled_for && !awaitingApproval)
    return <Redirect href={`/pedido/agendado/${order.id}`} />;

  const head: { title: string; sub: string; right?: React.ReactNode } = (() => {
    switch (s) {
      case 'pendente':
      case 'buscando':
        if (awaitingApproval)
          return {
            title: 'Aguardando aprovação',
            sub: 'O pedido passou do seu limite do mês. O administrador da empresa precisa aprovar.',
          };
        return isDirect
          ? {
              title: `Aguardando ${proFirst}`,
              sub: 'A solicitação foi direto para ele no app Entregador.',
            }
          : { title: 'Buscando motoboy', sub: 'Avisando os profissionais mais próximos' };
      case 'aceita':
        return {
          title: 'Pedido aceito',
          sub: `${first} está saindo para a retirada`,
          right: <EtaBadge minutes={minutes} />,
        };
      case 'a_caminho_retirada':
        return {
          title: 'A caminho da retirada',
          sub: `Chegando em ${order.pickup?.street ?? 'retirada'}`,
          right: <EtaBadge minutes={minutes} />,
        };
      case 'coletado':
        return {
          title: 'Objeto coletado',
          sub: `Retirado às ${order.picked_up_at ? formatTime(new Date(order.picked_up_at)) : '—'} · saindo para o destino`,
          right: <EtaBadge minutes={minutes} />,
        };
      case 'em_transito':
        return {
          title: 'Em trânsito',
          sub: `Previsão de entrega às ${formatTime(new Date(Date.now() + minutes * 60000))}`,
          right: <EtaBadge minutes={minutes} />,
        };
      case 'entregue':
        return {
          title: 'Entregue',
          sub: `Às ${order.delivered_at ? formatTime(new Date(order.delivered_at)) : '—'} · código ${code ?? ''} confirmado`,
          right: <StatusIcon name="CircleCheck" bg={palette.successBg} fg={palette.success} />,
        };
      case 'cancelada':
        return {
          title: 'Pedido cancelado',
          sub: `Cancelado às ${formatTime(new Date(order.updated_at))}${order.picked_up_at ? '' : ', antes da coleta'}`,
          right: <StatusIcon name="CircleX" bg={palette.errorBg} fg={palette.error} />,
        };
      case 'sem_profissionais':
        if (isDirect)
          return {
            title: `${proFirst} não pode agora`,
            sub: 'Ele recusou ou está fora do horário. Nada foi cobrado.',
            right: <StatusIcon name="TriangleAlert" bg={palette.warningBg} fg={palette.warning} />,
          };
        return {
          title: 'Ninguém disponível agora',
          sub: 'Nada foi cobrado. Como quer continuar?',
        };
    }
  })();

  if (s === 'entregue')
    return (
      <EntregaDetalhe
        order={order}
        courier={courier}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/atividade'))}
        onAgain={() => orderAgain()}
      />
    );

  const showCourier =
    courier && ['aceita', 'a_caminho_retirada', 'coletado', 'em_transito', 'entregue'].includes(s);
  const canCancel = [
    'pendente',
    'buscando',
    'aceita',
    'a_caminho_retirada',
    'sem_profissionais',
  ].includes(s);

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View>
        <MiniMap
          pickup={order.pickup}
          dropoff={order.dropoff}
          courier={
            showCourier && courier?.lat != null ? { lat: courier.lat, lng: courier.lng ?? 0 } : null
          }
          route={s === 'cancelada' || s === 'sem_profissionais' ? 'dashed' : 'solid'}
          path={route?.path}
          eta={
            ['aceita', 'a_caminho_retirada', 'coletado', 'em_transito'].includes(s)
              ? arrivalLabel(minutes)
              : null
          }
          padding={{ bottom: 96 }}
          height={300}
        />
        <SafeAreaView edges={['top']} style={styles.mapBar}>
          <MapButton
            icon="ArrowLeft"
            accessibilityLabel="Voltar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          />
          <MapButton label={`#${order.code}`} />
        </SafeAreaView>
      </View>

      <ScrollView
        style={[styles.sheet, { backgroundColor: colors.surface }]}
        contentContainerStyle={styles.sheetBody}
      >
        <View style={[styles.handle, { backgroundColor: colors.inputBorder }]} />
        <View style={styles.headRow}>
          <View style={styles.flex}>
            <Text variant="title2">{head.title}</Text>
            <Text variant="small" tone="secondary">
              {head.sub}
            </Text>
          </View>
          {head.right}
        </View>
        <TrackProgress
          done={STEP[s] ?? 0}
          tone={s === 'cancelada' || s === 'sem_profissionais' ? 'muted' : 'dark'}
        />

        {s === 'buscando' || s === 'pendente' ? (
          <>
            <View style={styles.row}>
              <Skeleton width={48} height={48} rounded={14} />
              <View style={styles.skLines}>
                <Skeleton width="55%" height={14} />
                <Skeleton width="80%" height={12} />
              </View>
            </View>
            <Text variant="small" tone="secondary">
              {awaitingApproval
                ? 'Assim que a empresa aprovar, chamamos um motoboy. Se ninguém responder em 30 min, o pedido é cancelado sem cobrança.'
                : isDirect
                  ? `${proFirst} tem 30 segundos para responder.`
                  : 'Normalmente alguém aceita em menos de 1 minuto.'}{' '}
              {order.payment_method === 'dinheiro'
                ? 'Você paga ao motoboy na entrega.'
                : 'Você só paga depois que um motoboy aceitar.'}
            </Text>
          </>
        ) : null}

        {showCourier && courier ? (
          <CourierCard
            name={courier.name}
            rating={courier.rating}
            deliveries={courier.deliveries}
            vehicle={courier.vehicle}
            plate={courier.plate}
            onChat={() => router.push({ pathname: '/pedido/chat/[id]', params: { id: order.id } })}
            onCall={courier.phone ? () => void Linking.openURL(`tel:${courier.phone}`) : undefined}
          />
        ) : null}

        {(s === 'coletado' || s === 'em_transito') && code ? (
          <SecurityCodeCard code={code} />
        ) : null}

        {s === 'cancelada' ? (
          <>
            <View style={styles.kv}>
              <Text tone="tertiary">Motivo</Text>
              <Text variant="bodyStrong">{order.cancel_reason ?? 'Cancelado'}</Text>
            </View>
            {order.payment_status === 'estornado' ||
            (order.payment_method !== 'dinheiro' && order.payment_status === 'pago') ? (
              <View style={styles.kv}>
                <Text tone="tertiary">
                  Estorno {order.payment_method === 'pix' ? 'Pix' : 'cartão'}
                </Text>
                <Text variant="bodyStrong" tone="success">
                  {formatBRL(toCents(Number(order.price_total)))} · em até 1h
                </Text>
              </View>
            ) : null}
            <Button label="Pedir de novo" onPress={() => orderAgain()} />
            <Button
              label="Falar com o suporte"
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: '/suporte/novo',
                  params: { pedido: order.id, codigo: order.code },
                })
              }
            />
            {order.courier_id ? (
              <Button
                label="Denunciar"
                variant="ghost"
                size="sm"
                onPress={() => router.push({ pathname: '/denuncia', params: { pedido: order.id } })}
              />
            ) : null}
          </>
        ) : null}

        {s === 'sem_profissionais' && isDirect ? (
          <Button label="Ver opções" iconLeft="ListChecks" onPress={() => setSheet08(true)} />
        ) : null}
        {s === 'sem_profissionais' && !isDirect ? (
          <>
            <Text style={styles.bonusLabel}>Oferecer um bônus ao motoboy</Text>
            <View style={styles.bonus}>
              {[2, 4, 6].map((v) => (
                <Chip
                  key={v}
                  label={`+ R$ ${v}`}
                  selected={bonus === v}
                  onPress={() => setBonus(v)}
                />
              ))}
            </View>
            <LimeButton
              label="Chamar com bônus"
              disabled={busy}
              right={<Text style={styles.limeRight}>+ R$ {bonus},00</Text>}
              onPress={() =>
                run(() => client.rpc('add_order_bonus', { p_order_id: order.id, p_amount: bonus }))
              }
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Agendar para mais tarde"
              style={styles.fillRow}
              onPress={() =>
                void client
                  .rpc('transition_order', {
                    p_order_id: order.id,
                    p_to: 'cancelada',
                    p_reason: 'Reagendado pelo cliente',
                  })
                  .then(() => orderAgain('agendar'))
              }
            >
              <Text style={styles.fillRowText}>Agendar para mais tarde</Text>
              <Icon name="ArrowRight" size={18} color={colors.text} />
            </Pressable>
            <Button
              label="Tentar de novo"
              variant="ghost"
              iconLeft="RefreshCw"
              disabled={busy}
              onPress={() =>
                run(() =>
                  client.rpc('transition_order', { p_order_id: order.id, p_to: 'buscando' }),
                )
              }
            />
          </>
        ) : null}

        {canCancel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancelar pedido"
            onPress={() => setCancelOpen(true)}
            style={styles.cancelLink}
          >
            <Text style={styles.cancelText}>Cancelar pedido</Text>
          </Pressable>
        ) : null}
        <FormError message={error} />

        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <RouteSummary pickup={pickupText} dropoff={dropoffText} />
        {Number(order.price_bonus) > 0 ? (
          <Text variant="small" tone="secondary">
            Inclui bônus de {formatBRL(toCents(Number(order.price_bonus)))} para o motoboy.
          </Text>
        ) : null}
      </ScrollView>

      <BottomSheet
        visible={isDirect && s === 'sem_profissionais' && sheet08}
        onClose={() => setSheet08(false)}
        title={`${proFirst} não pode agora`}
      >
        <View style={styles.sheet08}>
          <Text tone="secondary">
            Ele recusou ou está fora do horário. Nada foi cobrado. Como prefere seguir?
          </Text>
          <ListGroup>
            <ListItem
              icon="CalendarClock"
              title={`Agendar com ${proFirst}`}
              subtitle={
                nextLabel
                  ? `Próximo horário livre: ${nextLabel}`
                  : 'Sem horário livre nos próximos 7 dias'
              }
              chevron={!!nextLabel}
              onPress={
                directOpts?.next_at
                  ? () =>
                      void client
                        .rpc('reschedule_direct_order', {
                          p_order: order.id,
                          p_at: directOpts.next_at as string,
                        })
                        .then(({ data, error: e }) =>
                          e || !data
                            ? setError(rpcMessage(e))
                            : goTo((data as { id: string }).id, true),
                        )
                  : undefined
              }
            />
            <ListItem
              icon="Users"
              title="Procurar outro profissional"
              subtitle="Motoboys disponíveis perto da retirada"
              chevron
              onPress={() =>
                void client
                  .rpc('open_direct_order', { p_order: order.id })
                  .then(({ data, error: e }) =>
                    e || !data ? setError(rpcMessage(e)) : goTo((data as { id: string }).id, false),
                  )
              }
            />
          </ListGroup>
          <Text variant="caption" tone="secondary">
            Com outro profissional, vale o preço normal da MotoFreela (sem o benefício de 0% do
            perfil).
          </Text>
          <FormError message={error} />
          <Button
            label="Cancelar solicitação"
            variant="ghost"
            onPress={() =>
              void client
                .rpc('transition_order', {
                  p_order_id: order.id,
                  p_to: 'cancelada',
                  p_reason: 'Profissional indisponível',
                })
                .then(() => refresh())
            }
          />
        </View>
      </BottomSheet>
      <Modal
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        icon="TriangleAlert"
        tone="danger"
        title="Cancelar pedido?"
        description={
          s === 'aceita' || s === 'a_caminho_retirada'
            ? 'O motoboy já está a caminho da retirada.'
            : 'Ninguém aceitou ainda. Você não paga nada.'
        }
        confirmLabel="Cancelar pedido"
        onConfirm={cancel}
      >
        <View style={styles.reasons}>
          {[...CANCEL_REASONS, 'Outro'].map((r) => (
            <Chip
              key={r}
              size="sm"
              label={r}
              selected={reason === r}
              onPress={() => setReason(r)}
            />
          ))}
        </View>
        {reason === 'Outro' ? <Input label="Motivo" value={other} onChangeText={setOther} /> : null}
      </Modal>
      <Modal
        visible={soon !== null}
        onClose={() => setSoon(null)}
        icon="Info"
        title="Em breve"
        description={soon ?? ''}
        cancelLabel="Entendi"
      />
    </View>
  );
}

function StatusIcon({ name, bg, fg }: { name: IconName; bg: string; fg: string }) {
  return (
    <View style={[styles.statusIcon, { backgroundColor: bg }]}>
      <Icon name={name} size={22} color={fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet08: { gap: 14 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skLines: { flex: 1, gap: 8 },
  mapBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheet: {
    flex: 1,
    marginTop: -24,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  sheetBody: { padding: 20, paddingTop: 10, gap: 16 },
  handle: { width: 40, height: 5, borderRadius: 999, alignSelf: 'center' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.smPlus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonus: { flexDirection: 'row', gap: 8 },
  cancelLink: { alignItems: 'center', paddingVertical: 8 },
  cancelText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: '#D93025' },
  bonusLabel: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: '#3B463C' },
  limeRight: { fontFamily: fontFamily.bodySemibold, fontSize: 17, color: '#3B463C' },
  fillRow: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: '#F5F7F3',
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fillRowText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: '#3B463C' },
  divider: { height: 1 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
