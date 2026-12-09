import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { estimateMinutes, haversineKm } from '@motofreela/core';
import {
  fetchOrder,
  formatPoint,
  PAYMENT_LABEL,
  rpcMessage,
  type OrderRow,
  channelName,
} from '@motofreela/db';
import { fontFamily, palette } from '@motofreela/ui';
import {
  Button,
  EmptyState,
  FormError,
  HeroIcon,
  Icon,
  Input,
  MiniMap,
  Modal,
  Text,
  SwipeAction,
  useCardShadow,
  useTheme,
  playSound,
} from '@motofreela/ui/native';
import {
  CodeBoxes,
  ExecHeader,
  ExecKeypad,
  RouteTimeline,
  SheetTitle,
  useSoftBg,
} from '../../src/Exec';
import { compressPhoto } from '../../src/photo';
import { arrivalLabel, useAuth, useRoute } from '@motofreela/auth';
import { supabase } from '../../src/supabase';
import { brl, currentPosition, fetchActiveOrders, useDashboard, useOffers } from '../../src/work';
import { InlineOffer } from '../../src/InlineOffer';
import { foodStore, isFood, useFoodInfo } from '../../src/food';
import { useOrderCustomer } from '../../src/customer';

type Step = 1 | 2 | 3 | 4 | 5;

const STEPS: Record<Step, string> = {
  1: 'A caminho da retirada',
  2: 'Confira e colete',
  3: 'Leve até o destino',
  4: 'Código do cliente',
  5: 'Entrega concluída',
};
const MAP_H = 300;

function stepOf(o: OrderRow, atDoor: boolean): Step {
  switch (o.status) {
    case 'aceita':
    case 'a_caminho_retirada':
      return o.status === 'aceita' ? 1 : 2;
    case 'coletado':
      return 3;
    case 'em_transito':
      return atDoor ? 4 : 3;
    case 'entregue':
      return 5;
    default:
      return 1;
  }
}

function openNavigation(p: { lat: number; lng: number } | null) {
  if (!p) return;
  const url =
    Platform.OS === 'ios'
      ? `maps://?daddr=${p.lat},${p.lng}`
      : Platform.OS === 'android'
        ? `google.navigation:q=${p.lat},${p.lng}`
        : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  void Linking.openURL(url).catch(() =>
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`),
  );
}

/** 44a–f · Execução da entrega em 5 etapas, pela máquina de estados do servidor. */
export default function Entrega() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, scheme } = useTheme();
  const shadow = useCardShadow();
  const soft = useSoftBg();
  const dark = scheme === 'dark';
  const { data: dash, reload: reloadDash } = useDashboard();
  const { profile } = useAuth();
  // F2/F3 · próximo pedido: toca no fim desta entrega e fica na fila depois de aceito.
  const { offers, reload: reloadOffers } = useOffers();
  const [queued, setQueued] = useState<OrderRow | null>(null);
  const [skippedNext, setSkippedNext] = useState<string[]>([]);
  const loadQueue = useCallback(async () => {
    if (!profile || !id) return;
    const list = await fetchActiveOrders(profile.id);
    setQueued(list.find((x) => x.id !== id) ?? null);
  }, [profile, id]);
  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);
  const [order, setOrder] = useState<OrderRow | null | undefined>(undefined);
  const [atDoor, setAtDoor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeState, setCodeState] = useState<'normal' | 'erro' | 'ok'>('normal');
  const [codeHint, setCodeHint] = useState('Peça ao cliente os 4 números do app dele.');
  const [receivedBy, setReceivedBy] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [sos, setSos] = useState(false);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const route = useRoute(supabase, order?.pickup, order?.dropoff);
  const food = useFoodInfo(order);
  const customer = useOrderCustomer(order?.id);
  const [now, setNow] = useState(() => Date.now());
  const waitingKitchen = !!food && (food.status === 'em_preparo' || food.status === 'aceito');
  useEffect(() => {
    if (!waitingKitchen) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waitingKitchen]);
  // A loja marcou pronto enquanto o parceiro esperava: aviso.
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (wasWaiting.current && food?.status === 'pronto') playSound('confirmar');
    wasWaiting.current = waitingKitchen;
  }, [food?.status, waitingKitchen]);

  // Cliente cancelou enquanto o parceiro executava: alerta forte.
  const lastStatus = useRef<string | null>(null);
  useEffect(() => {
    const st = order?.status ?? null;
    if (lastStatus.current && st === 'cancelada' && lastStatus.current !== 'cancelada')
      playSound('alerta');
    lastStatus.current = st;
  }, [order?.status]);

  const load = useCallback(async () => {
    if (!id) return;
    const o = await fetchOrder(supabase, id);
    setOrder(o);
    if (o && !receivedBy) setReceivedBy(o.recipient_name ?? '');
  }, [id, receivedBy]);

  useEffect(() => {
    void load();
    void currentPosition().then(setMe);
    if (!id) return;
    const ch = supabase
      .channel(channelName(`entrega-${id}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [id]);

  const move = async (to: 'a_caminho_retirada' | 'coletado' | 'em_transito' | 'entregue') => {
    if (!order) return false;
    const p = await currentPosition();
    setMe(p);
    const { error: e } = await supabase.rpc('transition_order', {
      p_order_id: order.id,
      p_to: to,
      p_lat: p.lat,
      p_lng: p.lng,
    });
    if (e) {
      setError(rpcMessage(e));
      return false;
    }
    return true;
  };

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
    } finally {
      setBusy(false);
    }
  };

  const typeCode = async (v: string) => {
    setCode(v);
    if (codeState !== 'normal') {
      setCodeState('normal');
      setCodeHint('Peça ao cliente os 4 números do app dele.');
    }
    if (v.length < 4 || !order) return;
    setBusy(true);
    const { data, error: e } = await supabase.rpc('verify_security_code', {
      p_order_id: order.id,
      p_code: v,
    });
    setBusy(false);
    if (e) {
      setCodeState('erro');
      playSound('erro');
      setCodeHint(rpcMessage(e));
      return;
    }
    const r = data as { ok: boolean; attempts_left?: number; escalate?: boolean };
    if (r.ok) {
      setCodeState('ok');
      playSound('confirmar');
      setCodeHint(`Código ${v} confirmado.`);
    } else {
      setCodeState('erro');
      playSound('erro');
      setCodeHint(
        r.escalate
          ? 'Código bloqueado após 5 tentativas. O suporte já foi avisado e vai entrar em contato.'
          : `Código incorreto. Confira com o cliente. ${r.attempts_left} ${r.attempts_left === 1 ? 'tentativa restante' : 'tentativas restantes'}.`,
      );
      setCode('');
    }
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchCameraAsync({ quality: 0.6 }).catch(() =>
      ImagePicker.launchImageLibraryAsync({ quality: 0.6 }),
    );
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0]);
  };

  const finish = () =>
    act(async () => {
      if (!order) return;
      let photoPath: string | null = null;
      if (photo) {
        const small = await compressPhoto(photo);
        const blob = await (await fetch(small.uri)).blob();
        const path = `${order.id}/entrega-${Date.now()}.jpg`;
        const up = await supabase.storage
          .from('comprovantes')
          .upload(path, blob, { contentType: 'image/jpeg' });
        if (!up.error) photoPath = path;
      }
      const pod = await supabase
        .from('proof_of_delivery')
        .insert({ order_id: order.id, received_by: receivedBy.trim(), photo_path: photoPath });
      if (pod.error && pod.error.code !== '23505') {
        setError(rpcMessage(pod.error));
        return;
      }
      if (await move('entregue')) {
        playSound('dinheiro');
        await reloadDash();
      }
    });

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
  const bg = { backgroundColor: colors.bg };

  if (order === undefined) {
    return <SafeAreaView style={[styles.flex, bg]} />;
  }
  if (order === null) {
    return (
      <SafeAreaView style={[styles.flex, bg, { justifyContent: 'center' }]}>
        <EmptyState
          icon="SearchX"
          title="Entrega não encontrada"
          description="Ela não está mais com você."
          actionLabel="Voltar"
          onAction={back}
        />
      </SafeAreaView>
    );
  }
  if (order.status === 'cancelada') {
    return (
      <SafeAreaView style={[styles.flex, styles.center, bg]}>
        <HeroIcon name="CircleX" tone="warning" />
        <Text variant="title1" align="center">
          Cancelada pelo cliente
        </Text>
        <Text tone="secondary" align="center">
          O pedido {order.code} foi cancelado
          {order.cancel_reason ? `: ${order.cancel_reason}` : '.'}
        </Text>
        <Button
          label="Voltar para ofertas"
          onPress={() => router.replace('/(tabs)/oportunidades')}
          style={styles.full}
        />
      </SafeAreaView>
    );
  }

  const step = stepOf(order, atDoor);
  const nextOffer =
    order.status === 'em_transito' && !queued
      ? ((offers ?? []).find(
          (f) =>
            f.order &&
            f.order_id !== order.id &&
            !skippedNext.includes(f.id) &&
            new Date(f.expires_at).getTime() > Date.now(),
        ) ?? null)
      : null;
  const queuedWho = queued
    ? ((isFood(queued) ? foodStore(queued) : null) ?? queued.recipient_name ?? 'Próxima entrega')
    : null;
  const toPickup = step <= 2;
  const target = toPickup ? order.pickup : order.dropoff;
  const etaKm = me && target ? Math.round(haversineKm(me, target) * 1.3 * 10) / 10 : null;
  const etaText =
    etaKm != null ? `${estimateMinutes(etaKm)} min · ${String(etaKm).replace('.', ',')} km` : null;
  const cash = order.payment_method === 'dinheiro';
  // No Food em dinheiro o motoboy recebe o valor do pedido inteiro (comida + entrega).
  const cashAmount = food ? food.total : order.price_total;
  const readyIn =
    waitingKitchen && food?.ready_at
      ? Math.round((new Date(food.ready_at).getTime() - now) / 1000)
      : null;
  const who = customer?.name ?? order.recipient_name ?? null;
  const card = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.border },
    shadow,
  ];

  if (step === 5) {
    const minutes = order.duration_min ?? estimateMinutes(Number(order.distance_km)) + 10;
    return (
      <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, bg]}>
        <ScrollView contentContainerStyle={styles.doneContent}>
          <View
            style={[
              styles.doneRing,
              { backgroundColor: dark ? 'rgba(205,255,58,0.14)' : '#F0FBD2' },
            ]}
          >
            <View style={styles.doneIcon}>
              <Icon name="Check" size={34} strokeWidth={2.6} color={palette.ink} />
            </View>
          </View>
          <Text style={[styles.doneTitle, { color: colors.text }]} accessibilityRole="header">
            Entrega concluída!
          </Text>
          <Text variant="body" tone="secondary" style={styles.doneLead}>
            Você ganhou
          </Text>
          <View
            testID="ganho-entrega"
            accessible
            accessibilityLabel={`Você ganhou ${brl(order.courier_amount)}`}
            style={styles.amount}
          >
            <Text style={[styles.amountCur, { color: dark ? palette.lime : colors.text }]}>R$</Text>
            <Text style={[styles.amountValue, { color: dark ? palette.lime : colors.text }]}>
              {brl(order.courier_amount).replace(/^R\$\s?/, '')}
            </Text>
          </View>
          <View style={styles.pills}>
            {[
              order.code,
              `${String(order.distance_km).replace('.', ',')} km`,
              `${minutes} min`,
            ].map((t) => (
              <View key={t} style={[styles.pill, { backgroundColor: colors.fill }]}>
                <Text style={[styles.pillText, { color: colors.text }]}>{t}</Text>
              </View>
            ))}
          </View>
          {dash ? (
            <View
              style={[
                styles.card,
                styles.stats,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.flex}>
                <Text variant="small" tone="secondary">
                  Ganhos hoje
                </Text>
                <Text style={[styles.statValue, { color: colors.text }]}>{brl(dash.hoje)}</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
              <View style={styles.flex}>
                <Text variant="small" tone="secondary">
                  Entregas hoje
                </Text>
                <Text style={[styles.statValue, { color: colors.text }]}>{dash.entregas_hoje}</Text>
              </View>
            </View>
          ) : null}
          {cash ? (
            <Text variant="small" tone="secondary" align="center">
              Pagamento em dinheiro: {brl(cashAmount)} recebidos do cliente.
            </Text>
          ) : null}
        </ScrollView>
        <View style={styles.footer}>
          <Text variant="small" tone="secondary" align="center" style={styles.report}>
            Problema com o cliente?{' '}
            <Text
              variant="small"
              accessibilityRole="link"
              style={[styles.link, { color: colors.text }]}
              onPress={() => router.push({ pathname: '/denuncia', params: { pedido: order.id } })}
            >
              Denunciar
            </Text>
          </Text>
          {queued ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ir para o próximo pedido"
              onPress={() =>
                router.replace({ pathname: '/entrega/[id]', params: { id: queued.id } })
              }
              style={styles.primary}
            >
              <Text style={styles.primaryText}>Ir para o próximo pedido</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar para ofertas"
              onPress={() => router.replace('/(tabs)/oportunidades')}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>Voltar para ofertas</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const kicker = `Etapa ${step} de 5${step === 4 && who ? ` · ${who}` : ''}`;
  const pickupLabel = `Retirada${food?.restaurant ? ` · ${food.restaurant}` : ''}`;
  const dropLabel = `Entrega${order.recipient_name ? ` · ${order.recipient_name}` : who ? ` · ${who}` : ''}`;

  const swipe =
    step === 1
      ? { label: 'Iniciar ida à retirada', run: () => void act(() => move('a_caminho_retirada')) }
      : step === 2
        ? {
            label: waitingKitchen ? 'Aguardando a loja marcar pronto' : 'Confirmar coleta',
            disabled: waitingKitchen,
            run: () =>
              void act(async () => {
                if (await move('coletado')) await move('em_transito');
              }),
          }
        : step === 3
          ? order.status === 'coletado'
            ? { label: 'Sair para o destino', run: () => void act(() => move('em_transito')) }
            : { label: 'Cheguei no destino', run: () => setAtDoor(true) }
          : {
              label: 'Confirmar entrega',
              disabled: codeState !== 'ok' || receivedBy.trim().length < 2,
              run: () => void finish(),
            };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, bg]}>
      <View style={styles.map}>
        <MiniMap
          pickup={order.pickup}
          dropoff={order.dropoff}
          courier={me}
          path={route?.path}
          eta={route ? arrivalLabel(route.minutes) : null}
          variant={dark ? 'dark' : 'light'}
          padding={{ top: 96, bottom: 56, left: 40, right: 40 }}
          height={step === 4 ? MAP_H - 70 : MAP_H}
        />
        <View style={styles.mapTop}>
          <ExecHeader
            amount={order.courier_amount}
            code={order.code}
            step={step}
            onBack={back}
            onSos={() => setSos(true)}
          />
        </View>
        {queued && !nextOffer ? (
          <View pointerEvents="none" style={styles.queueWrap}>
            <View style={[styles.queueChip, { backgroundColor: colors.surface }, shadow]}>
              <View style={styles.queueCheck}>
                <Icon name="Check" size={12} strokeWidth={3} color={palette.ink} />
              </View>
              <Text style={[styles.queueText, { color: colors.text }]}>
                Próximo na fila · {brl(queued.courier_amount)}
              </Text>
            </View>
          </View>
        ) : null}
        {nextOffer ? (
          <View style={styles.nextWrap}>
            <InlineOffer
              key={nextOffer.id}
              offer={nextOffer}
              mode="proximo"
              onDone={() => {
                setSkippedNext((l) => [...l, nextOffer.id]);
                void reloadOffers();
                void loadQueue();
              }}
            />
          </View>
        ) : null}
      </View>
      <View style={[styles.sheet, bg]}>
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <SheetTitle kicker={kicker} title={STEPS[step]} />
          {queued ? (
            <View testID="fila-proximo" style={[styles.queueRow, { borderColor: colors.border }]}>
              <View style={[styles.queueNum, { backgroundColor: soft }]}>
                <Text style={[styles.queueNumText, { color: colors.text }]}>2º</Text>
              </View>
              <View style={styles.flex}>
                <Text style={[styles.queueTitle, { color: colors.text }]} numberOfLines={1}>
                  Depois: {queuedWho}
                </Text>
                <Text variant="small" tone="secondary" numberOfLines={1}>
                  {formatPoint(queued.pickup)} · {brl(queued.courier_amount)}
                </Text>
              </View>
            </View>
          ) : null}

          {step !== 4 ? (
            <RouteTimeline
              stops={[
                {
                  kind: 'retirada',
                  label: pickupLabel,
                  address: formatPoint(order.pickup),
                  detail: toPickup ? etaText : null,
                  state: toPickup ? 'atual' : 'feito',
                },
                {
                  kind: 'entrega',
                  label: dropLabel,
                  address: formatPoint(order.dropoff),
                  detail: !toPickup ? etaText : null,
                  state: toPickup ? 'depois' : 'atual',
                  avatar:
                    customer?.avatar_url && !toPickup
                      ? { url: customer.avatar_url, name: customer.name }
                      : null,
                },
              ]}
              actions={[
                {
                  icon: 'Navigation',
                  label: 'Navegar',
                  primary: true,
                  onPress: () => openNavigation(target),
                },
                {
                  icon: 'MessageCircle',
                  label: 'Chat',
                  onPress: () => router.push({ pathname: '/chat/[id]', params: { id: order.id } }),
                },
                ...(order.recipient_phone && !toPickup
                  ? [
                      {
                        icon: 'Phone' as const,
                        label: 'Ligar',
                        onPress: () => void Linking.openURL(`tel:${order.recipient_phone}`),
                      },
                    ]
                  : []),
              ]}
            />
          ) : null}

          {food && step <= 2 ? (
            <View
              style={[
                styles.food,
                {
                  backgroundColor: waitingKitchen ? colors.primarySoft : colors.surface,
                  borderColor: waitingKitchen ? 'transparent' : colors.border,
                },
              ]}
            >
              <View style={styles.foodIcon}>
                <Icon
                  name={waitingKitchen ? 'ChefHat' : 'PackageCheck'}
                  size={20}
                  color={palette.ink}
                />
              </View>
              <View style={styles.flex}>
                <Text variant="caption" tone="secondary" numberOfLines={2}>
                  Food · {food.code}
                  {food.items?.length
                    ? ` · ${food.items.map((i) => `${i.qty}× ${i.name}`).join(' · ')}`
                    : ''}
                </Text>
                <Text style={[styles.foodTitle, { color: colors.text }]}>
                  {waitingKitchen
                    ? readyIn != null && readyIn > 0
                      ? `Aguardando preparo · pronto em ${Math.floor(readyIn / 60)}:${String(readyIn % 60).padStart(2, '0')}`
                      : 'Aguardando preparo · quase pronto'
                    : 'Pedido pronto para coletar'}
                </Text>
              </View>
            </View>
          ) : null}

          {step === 2 ? (
            <View style={card}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Confira antes de sair</Text>
              {[
                food
                  ? 'Confira os itens com a loja e se a embalagem está lacrada'
                  : 'O pacote está fechado e sem danos',
                order.notes ? `Observação: ${order.notes}` : 'Tamanho e peso conferem com o pedido',
                cash
                  ? `Pagamento em dinheiro: receber ${brl(cashAmount)} na entrega`
                  : `Pago no app (${PAYMENT_LABEL[order.payment_method]})`,
              ].map((t) => (
                <View key={t} style={styles.check}>
                  <View style={[styles.checkIcon, { backgroundColor: colors.primarySoft }]}>
                    <Icon name="Check" size={13} strokeWidth={2.6} color={colors.onPrimarySoft} />
                  </View>
                  <Text variant="small" style={styles.flex}>
                    {t}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {step === 4 ? (
            <>
              <CodeBoxes value={code} length={4} state={codeState} />
              <Text
                variant="small"
                tone={codeState === 'erro' ? undefined : 'secondary'}
                color={codeState === 'erro' ? colors.error : undefined}
                accessibilityLiveRegion="polite"
              >
                {busy ? 'Conferindo…' : codeHint}
              </Text>
              {codeState === 'ok' ? (
                <View style={card}>
                  <Input
                    label="Quem recebeu"
                    value={receivedBy}
                    onChangeText={setReceivedBy}
                    placeholder="Nome de quem recebeu"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      photo ? 'Foto do comprovante adicionada' : 'Foto do comprovante (opcional)'
                    }
                    onPress={() => void pickPhoto()}
                    style={[styles.photo, { backgroundColor: soft }]}
                  >
                    <Icon name={photo ? 'CircleCheck' : 'Camera'} size={18} color={colors.text} />
                    <Text style={[styles.photoText, { color: colors.text }]}>
                      {photo ? 'Foto do comprovante adicionada' : 'Foto do comprovante (opcional)'}
                    </Text>
                  </Pressable>
                  {cash ? (
                    <Text variant="small" tone="secondary">
                      Receba {brl(cashAmount)} em dinheiro antes de concluir.
                    </Text>
                  ) : null}
                </View>
              ) : (
                <ExecKeypad
                  disabled={busy}
                  onKey={(k) =>
                    void typeCode(k === 'del' ? code.slice(0, -1) : (code + k).slice(0, 4))
                  }
                />
              )}
            </>
          ) : null}
          <FormError message={error} />
        </ScrollView>
        <View style={styles.footer}>
          <SwipeAction
            key={swipe.label}
            label={swipe.label}
            disabled={swipe.disabled}
            busy={busy && step !== 3}
            onConfirm={swipe.run}
            testID="exec-deslizar"
          />
        </View>
      </View>

      <Modal
        visible={sos}
        onClose={() => setSos(false)}
        title="Emergência na rua?"
        description="Acidente, assalto ou risco: ligue para a polícia. Para problemas com a entrega, fale com o suporte."
        icon="Siren"
        tone="danger"
        confirmLabel="Ligar 190"
        cancelLabel="Fechar"
        onConfirm={() => {
          setSos(false);
          void Linking.openURL('tel:190');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  full: { alignSelf: 'stretch' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  map: { position: 'relative' },
  mapTop: { position: 'absolute', top: 10, left: 12, right: 12 },
  sheet: {
    flex: 1,
    marginTop: -28,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 10 },
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16, gap: 16 },
  card: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 10, boxShadow: 'none' },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkIcon: {
    width: 22,
    height: 22,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  food: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
  },
  foodIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foodTitle: { fontSize: 14, fontWeight: '700', marginTop: 1 },
  photo: {
    height: 48,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoText: { fontSize: 14, fontWeight: '600' },
  footer: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 },
  primary: {
    height: 60,
    borderRadius: 18,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  doneContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  doneRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  doneIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneTitle: {
    fontFamily: fontFamily.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -1,
    textAlign: 'center',
  },
  doneLead: { marginTop: 6, textAlign: 'center' },
  amount: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, marginTop: 4 },
  amountCur: { fontFamily: fontFamily.display, fontSize: 22, lineHeight: 30, marginTop: 8 },
  amountValue: { fontFamily: fontFamily.display, fontSize: 56, lineHeight: 64, letterSpacing: -2 },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  pill: { height: 30, borderRadius: 15, paddingHorizontal: 12, justifyContent: 'center' },
  pillText: { fontSize: 13, fontWeight: '500' },
  report: { marginBottom: 12 },
  queueWrap: { position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center' },
  queueChip: {
    height: 38,
    borderRadius: 19,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  queueCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueText: { fontSize: 14, fontWeight: '600' },
  nextWrap: { position: 'absolute', top: 10, left: 12, right: 12, zIndex: 5 },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    padding: 10,
  },
  queueNum: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueNumText: { fontFamily: fontFamily.display, fontSize: 12 },
  queueTitle: { fontSize: 14, fontWeight: '600' },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  stats: { flexDirection: 'row', alignSelf: 'stretch', gap: 14, marginTop: 22 },
  statDivider: { width: 1, alignSelf: 'stretch' },
  statValue: { fontSize: 17, fontWeight: '700', marginTop: 2 },
  link: { fontWeight: '700', textDecorationLine: 'underline' },
});
