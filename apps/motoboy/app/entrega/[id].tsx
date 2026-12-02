import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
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
import { palette } from '@motofreela/ui';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CodeInput,
  EmptyState,
  FormError,
  HeroIcon,
  Icon,
  IconButton,
  Input,
  Keypad,
  MiniMap,
  Modal,
  StepProgress,
  Text,
  useTheme,
  playSound,
} from '@motofreela/ui/native';
import { compressPhoto } from '../../src/photo';
import { arrivalLabel, useRoute } from '@motofreela/auth';
import { supabase } from '../../src/supabase';
import { brl, currentPosition, useDashboard } from '../../src/work';
import { useFoodInfo } from '../../src/food';
import { useOrderCustomer } from '../../src/customer';

type Step = 1 | 2 | 3 | 4 | 5;

const STEPS: Record<Step, { k: string; t: string }> = {
  1: { k: 'Etapa 1 de 5 · Retirada', t: 'A caminho da retirada' },
  2: { k: 'Etapa 2 de 5 · Coleta', t: 'Confira e colete' },
  3: { k: 'Etapa 3 de 5 · Em trânsito', t: 'Leve até o destino' },
  4: { k: 'Etapa 4 de 5 · Entrega', t: 'Código do cliente' },
  5: { k: 'Etapa 5 de 5 · Concluída', t: 'Entrega concluída' },
};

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

/** 04 · Execução da entrega em 5 etapas, pela máquina de estados do servidor. */
export default function Entrega() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, scheme } = useTheme();
  const { data: dash, reload: reloadDash } = useDashboard();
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

  if (order === undefined) {
    return <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]} />;
  }
  if (order === null) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg, justifyContent: 'center' }]}>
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
      <SafeAreaView style={[styles.flex, styles.center, { backgroundColor: colors.bg }]}>
        <HeroIcon name="CircleX" tone="warning" />
        <Text variant="title1" align="center">
          Cancelada pelo cliente
        </Text>
        <Text tone="secondary" align="center">
          O pedido {order.code} foi cancelado
          {order.cancel_reason ? `: ${order.cancel_reason}` : '.'}
        </Text>
        <Button
          label="Voltar para oportunidades"
          onPress={() => router.replace('/(tabs)/oportunidades')}
          style={styles.full}
        />
      </SafeAreaView>
    );
  }

  const step = stepOf(order, atDoor);
  const s = STEPS[step];
  const toPickup = step <= 2;
  const target = toPickup ? order.pickup : order.dropoff;
  const etaKm = me && target ? Math.round(haversineKm(me, target) * 1.3 * 10) / 10 : null;
  const cash = order.payment_method === 'dinheiro';
  // No Food em dinheiro o motoboy recebe o valor do pedido inteiro (comida + entrega).
  const cashAmount = food ? food.total : order.price_total;
  const readyIn =
    waitingKitchen && food?.ready_at
      ? Math.round((new Date(food.ready_at).getTime() - now) / 1000)
      : null;

  if (step === 5) {
    return (
      <SafeAreaView style={[styles.flex, styles.center, { backgroundColor: colors.bg }]}>
        <HeroIcon name="CircleCheck" tone="success" />
        <Text variant="title1" align="center">
          Entrega concluída
        </Text>
        <Card tone="ink" style={styles.full}>
          <Text variant="caption" color="#BEC2BE">
            Adicionado aos ganhos
          </Text>
          <Text variant="display" color={palette.lime}>
            + {brl(order.courier_amount)}
          </Text>
          <Text variant="small" color="#BEC2BE">
            {order.code} · {String(order.distance_km).replace('.', ',')} km
            {dash ? ` · Hoje: ${brl(dash.hoje)}` : ''}
          </Text>
        </Card>
        {cash ? (
          <Text tone="secondary" align="center">
            Pagamento em dinheiro: {brl(cashAmount)} recebidos do cliente.
          </Text>
        ) : null}
        <Button
          label="Voltar para oportunidades"
          iconRight="ArrowRight"
          onPress={() => router.replace('/(tabs)')}
          style={styles.full}
        />
        <Button
          label="Problema com o cliente? Denunciar"
          variant="ghost"
          size="sm"
          onPress={() => router.push({ pathname: '/denuncia', params: { pedido: order.id } })}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={styles.map}>
        <MiniMap
          pickup={order.pickup}
          dropoff={order.dropoff}
          courier={me}
          path={route?.path}
          eta={route ? arrivalLabel(route.minutes) : null}
          variant={scheme === 'dark' ? 'dark' : 'light'}
          padding={{ top: 80, bottom: 40 }}
          height={220}
        />
        <View style={styles.mapTop}>
          <IconButton icon="ArrowLeft" accessibilityLabel="Voltar" onPress={back} />
          <View style={[styles.pill, { backgroundColor: palette.graphite }]}>
            <Text variant="small" color={palette.lime}>
              {brl(order.courier_amount)}
            </Text>
            <Text variant="caption" color="#BEC2BE">
              {order.code}
            </Text>
          </View>
          <Button
            label="SOS"
            variant="danger"
            size="sm"
            iconLeft="Siren"
            onPress={() => setSos(true)}
          />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <StepProgress total={5} current={step} />
        <Text variant="caption" tone="secondary">
          {s.k}
        </Text>
        <View style={styles.row}>
          <Text variant="title1" style={styles.flex}>
            {s.t}
          </Text>
          {etaKm != null && step !== 4 ? (
            <Badge
              label={`${estimateMinutes(etaKm)} min · ${String(etaKm).replace('.', ',')} km`}
              tone="neutral"
              icon="Navigation"
            />
          ) : null}
        </View>

        {customer ? (
          <View style={[styles.customer, { backgroundColor: colors.surface }]}>
            <Avatar url={customer.avatar_url} name={customer.name} size={44} radius={14} />
            <View style={styles.flex}>
              <Text variant="caption" tone="secondary">
                {customer.company ? `Cliente · ${customer.company}` : 'Cliente'}
              </Text>
              <Text variant="bodyStrong" numberOfLines={1}>
                {customer.name}
              </Text>
            </View>
            {!customer.avatar_url ? (
              <Text variant="caption" tone="tertiary">
                sem foto
              </Text>
            ) : null}
          </View>
        ) : null}

        {step !== 4 ? (
          <Card>
            <View style={styles.row}>
              <HeroIcon name={toPickup ? 'Store' : 'House'} tone="lime" />
              <View style={styles.flex}>
                <Text variant="caption" tone="secondary">
                  {toPickup ? 'Retirada' : `Destino · ${order.recipient_name ?? 'quem recebe'}`}
                </Text>
                <Text variant="title3">{formatPoint(target)}</Text>
              </View>
            </View>
            <View style={styles.actionsRow}>
              <Button
                label="Navegar"
                variant="outline"
                size="sm"
                iconLeft="Navigation"
                style={styles.flex}
                onPress={() => openNavigation(target)}
              />
              <Button
                label="Chat"
                variant="outline"
                size="sm"
                iconLeft="MessageCircle"
                style={styles.flex}
                onPress={() => router.push({ pathname: '/chat/[id]', params: { id: order.id } })}
              />
              {order.recipient_phone && !toPickup ? (
                <Button
                  label="Ligar"
                  variant="outline"
                  size="sm"
                  iconLeft="Phone"
                  style={styles.flex}
                  onPress={() => void Linking.openURL(`tel:${order.recipient_phone}`)}
                />
              ) : null}
            </View>
          </Card>
        ) : null}

        {food && step <= 2 ? (
          <Card tone={waitingKitchen ? 'limeSoft' : 'surface'}>
            <View style={styles.row}>
              <HeroIcon name={waitingKitchen ? 'ChefHat' : 'PackageCheck'} tone="lime" />
              <View style={styles.flex}>
                <Text variant="caption" tone="secondary">
                  Food · {food.restaurant} · {food.code}
                </Text>
                <Text variant="title3">
                  {waitingKitchen
                    ? readyIn != null && readyIn > 0
                      ? `Aguardando preparo · pronto em ${Math.floor(readyIn / 60)}:${String(readyIn % 60).padStart(2, '0')}`
                      : 'Aguardando preparo · quase pronto'
                    : 'Pedido pronto para coletar'}
                </Text>
              </View>
            </View>
            {food.items?.length ? (
              <Text variant="small" tone="secondary" style={styles.items}>
                {food.items.map((i) => `${i.qty}× ${i.name}`).join(' · ')}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {step === 2 ? (
          <Card>
            <Text variant="title3">Confira antes de sair</Text>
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
                <Icon name="Check" size={16} color={palette.success} />
                <Text variant="small" style={styles.flex}>
                  {t}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}

        {step === 4 ? (
          <>
            <CodeInput
              value={code}
              onChange={(v) => void typeCode(v)}
              length={4}
              state={codeState}
              hint={busy ? 'Conferindo…' : codeHint}
            />
            {codeState === 'ok' ? (
              <Card>
                <Input
                  label="Quem recebeu"
                  value={receivedBy}
                  onChangeText={setReceivedBy}
                  placeholder="Nome de quem recebeu"
                />
                <Button
                  label={
                    photo ? 'Foto do comprovante adicionada' : 'Foto do comprovante (opcional)'
                  }
                  variant={photo ? 'secondary' : 'dashed'}
                  size="sm"
                  iconLeft={photo ? 'CircleCheck' : 'Camera'}
                  onPress={() => void pickPhoto()}
                />
                {cash ? (
                  <Text variant="small" tone="secondary">
                    Receba {brl(cashAmount)} em dinheiro antes de concluir.
                  </Text>
                ) : null}
              </Card>
            ) : (
              <Keypad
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
        {step === 1 ? (
          <Button
            label="Iniciar ida à retirada"
            iconRight="ArrowRight"
            loading={busy}
            onPress={() => void act(() => move('a_caminho_retirada'))}
          />
        ) : step === 2 ? (
          <Button
            label={waitingKitchen ? 'Aguardando a loja marcar pronto' : 'Confirmar coleta'}
            iconRight="ArrowRight"
            loading={busy}
            disabled={waitingKitchen}
            onPress={() =>
              void act(async () => {
                if (await move('coletado')) await move('em_transito');
              })
            }
          />
        ) : step === 3 ? (
          order.status === 'coletado' ? (
            <Button
              label="Sair para o destino"
              iconRight="ArrowRight"
              loading={busy}
              onPress={() => void act(() => move('em_transito'))}
            />
          ) : (
            <Button
              label="Cheguei no destino"
              iconRight="ArrowRight"
              onPress={() => setAtDoor(true)}
            />
          )
        ) : (
          <Button
            label="Confirmar entrega"
            iconRight="ArrowRight"
            loading={busy}
            disabled={codeState !== 'ok' || receivedBy.trim().length < 2}
            onPress={() => void finish()}
          />
        )}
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
  mapTop: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pill: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  content: { padding: 20, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  footer: { padding: 16 },
  customer: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18 },
  items: { marginTop: 10 },
});
