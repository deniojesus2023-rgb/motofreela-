import { useEffect, useState } from 'react';
import { Image, type ImageSourcePropType, Pressable, StyleSheet, View } from 'react-native';
import type { PackageSize } from '@motofreela/core';
import { Redirect, router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import {
  estimateRouteKm,
  formatBRL,
  formatKm,
  isValidPhoneBR,
  maskPhoneInput,
  toE164BR,
} from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import {
  AuthLayout,
  Avatar,
  Badge,
  BottomSheet,
  Card,
  FormError,
  Icon,
  Input,
  ListGroup,
  ListItem,
  Skeleton,
  playSound,
  Segmented,
  Switch,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import {
  CATEGORY_LABEL,
  draftStore,
  PAYMENT_LABEL,
  scheduledIso,
  SIZE_LABEL,
  useDraft,
  useQuote,
} from '../../src/orders';
import { isoDay } from '../../src/shifts';
import { goBack } from '../../src/nav';
import { nowHourBR, WhenPicker } from '../../src/WhenPicker';
import { LimeButton, streetLine } from '../../src/PointFields';
import caixaP from '../../assets/images/caixa-pequeno.png';
import caixaM from '../../assets/images/caixa-medio.png';
import caixaG from '../../assets/images/caixa-grande.png';
import { visual } from '../../src/visual';

/** 02 · Etapa 2 de 2 — Revisar e pagar */
export default function Revisar() {
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const d = useDraft();
  const q = useQuote();
  const [sheet, setSheet] = useState<'recebe' | 'quando' | 'pagamento' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dq, setDq] = useState<DirectQuote | null>(null);
  const direct = d.direct;
  const directKm = d.pickup && d.dropoff ? estimateRouteKm(d.pickup, d.dropoff) : null;

  // Contratação pelo perfil: valor do parceiro + processamento (0% de comissão), calculado no servidor.
  useEffect(() => {
    if (!direct || directKm == null) return;
    void client
      .rpc('quote_direct', { p_distance_km: directKm, p_size: d.size })
      .then(({ data }) => setDq((data as unknown as DirectQuote) ?? null));
  }, [client, direct, directKm, d.size]);

  useEffect(() => {
    if (d.recipientSelf && profile) {
      draftStore.set({
        recipientName: profile.full_name,
        recipientPhone: maskPhoneInput(profile.phone ?? ''),
      });
    }
  }, [d.recipientSelf, profile]);

  // Aberta sem rascunho (ex.: recarregou a página): volta para a etapa 1.
  if (!d.pickup || !d.dropoff || !q) return <Redirect href="/pedido/novo" />;
  const km = estimateRouteKm(d.pickup, d.dropoff);
  const phoneOk = d.recipientPhone === '' || isValidPhoneBR(d.recipientPhone);
  const nowH = nowHourBR();
  const day = d.scheduledDay ?? isoDay(1);
  const hourOk = (h: number) => day !== isoDay(0) || h > nowH;
  const whenOk =
    d.when === 'agora' ||
    (hourOk(d.scheduledHour) && (d.when !== 'repetir' || d.repeatDays.length > 0));
  const ok = d.recipientName.trim().length >= 2 && phoneOk && whenOk;

  const submit = async () => {
    if (!ok || !d.pickup || !d.dropoff) return;
    setBusy(true);
    setError(null);
    const point = (p: typeof d.pickup) =>
      p?.address_id
        ? { address_id: p.address_id }
        : { street: p?.street, number: p?.number, district: p?.district, lat: p?.lat, lng: p?.lng };
    // MapsProvider: com MAPS_LIVE, a distância de rota real vai para o cache usado no preço do servidor.
    await Promise.race([
      client.functions
        .invoke('maps', {
          body: {
            action: 'route',
            from: { lat: d.pickup.lat, lng: d.pickup.lng },
            to: { lat: d.dropoff.lat, lng: d.dropoff.lng },
          },
        })
        .catch(() => undefined),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    if (direct) {
      const { data: od, error: ed } = await client.rpc('create_direct_order', {
        p_courier: direct.courierId,
        p_slug: direct.slug,
        p_pickup: point(d.pickup),
        p_dropoff: point(d.dropoff),
        p_category: d.category,
        p_size: d.size,
        p_recipient_name: d.recipientName.trim(),
        p_recipient_phone: d.recipientPhone ? (toE164BR(d.recipientPhone) ?? undefined) : undefined,
        p_notes: d.notes || undefined,
        p_payment_method: d.payment,
        p_company_id: d.companyId ?? undefined,
        p_scheduled_for: d.when === 'agora' ? undefined : scheduledIso(day, d.scheduledHour),
      });
      setBusy(false);
      if (ed || !od) return setError(rpcMessage(ed));
      playSound(d.when === 'agora' ? 'enviado' : 'confirmar');
      draftStore.reset();
      router.dismissAll();
      router.push(d.when === 'agora' ? `/pedido/${od.id}` : `/pedido/agendado/${od.id}`);
      return;
    }
    const { data, error: e } = await client.rpc('create_express_order', {
      p_pickup: point(d.pickup),
      p_dropoff: point(d.dropoff),
      p_category: d.category,
      p_size: d.size,
      p_recipient_name: d.recipientName.trim(),
      p_recipient_phone: d.recipientPhone ? (toE164BR(d.recipientPhone) ?? undefined) : undefined,
      p_notes: d.notes || undefined,
      p_payment_method: d.payment,
      p_company_id: d.companyId ?? undefined,
      p_scheduled_for: d.when === 'agora' ? undefined : scheduledIso(day, d.scheduledHour),
      p_rrule: d.when === 'repetir' ? `FREQ=WEEKLY;BYDAY=${d.repeatDays.join(',')}` : undefined,
    });
    setBusy(false);
    if (e || !data) return setError(rpcMessage(e));
    playSound(d.when === 'agora' ? 'enviado' : 'confirmar');
    draftStore.reset();
    router.dismissAll();
    router.push(d.when === 'agora' ? `/pedido/${data.id}` : `/pedido/agendado/${data.id}`);
  };

  const total = direct ? (dq ? Math.round(Number(dq.total) * 100) : null) : q.total;
  const whenTitle =
    d.when === 'agora'
      ? 'Entrega agora'
      : d.when === 'agendar'
        ? 'Entrega agendada'
        : 'Entrega repetida';
  const whenValue =
    d.when === 'agora'
      ? 'Agora'
      : `${d.when === 'agendar' ? 'Agendada' : 'Repetir'} · ${d.scheduledHour}h`;
  const payValue =
    d.payment === 'dinheiro'
      ? 'Dinheiro · na entrega'
      : d.payment === 'faturado'
        ? 'Fatura da empresa'
        : `${PAYMENT_LABEL[d.payment]} · após o aceite`;
  const recipientOk = d.recipientName.trim().length >= 2 && phoneOk;
  const box = BOX[d.size];
  const label = direct
    ? `Confirmar com ${direct.name.split(' ')[0]}`
    : !recipientOk
      ? 'Informar quem recebe'
      : d.when === 'agora'
        ? 'Procurar motoboy'
        : d.when === 'agendar'
          ? 'Agendar entrega'
          : 'Criar repetição';

  return (
    <AuthLayout
      onBack={() => goBack()}
      headerTitle="Resumo do pedido"
      footer={
        <View style={styles.footerWrap}>
          <FormError message={error} />
          <LimeButton
            label={busy ? 'Enviando…' : label}
            right={<Icon name="ArrowRight" size={22} color={visual.ink} />}
            onPress={() => (recipientOk ? void submit() : setSheet('recebe'))}
            disabled={busy || (recipientOk && !ok) || (!!direct && !dq)}
          />
        </View>
      }
    >
      {direct ? (
        <Card padding={14} style={styles.pro}>
          <Avatar url={direct.photo} name={direct.name} size={48} radius={16} />
          <View style={styles.flex}>
            <Text variant="bodyStrong">{direct.name}</Text>
            <Text variant="small" tone="secondary">
              Selecionado pelo perfil
              {direct.rating ? ` · ${direct.rating.toFixed(1).replace('.', ',')} ★` : ''}
            </Text>
          </View>
          <Badge label="Direto" tone="lime" />
        </Card>
      ) : null}

      <View style={styles.receipt} testID="resumo-recibo">
        <View style={styles.head}>
          <View style={styles.flex}>
            <Text style={styles.headLabel}>{whenTitle}</Text>
            {total == null ? (
              <Skeleton height={40} width={140} rounded={10} />
            ) : (
              <Text style={styles.price}>{formatBRL(total)}</Text>
            )}
            <Text style={styles.meta}>
              {CATEGORY_LABEL[d.category]} · {SIZE_LABEL[d.size]} · {formatKm(km)}
            </Text>
          </View>
          <Image
            source={box.img}
            style={{ width: box.w, height: box.h }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        </View>

        <View style={styles.cut}>
          <View style={[styles.notch, styles.notchL, { backgroundColor: colors.bg }]} />
          <View style={styles.cutLine} />
          <View style={[styles.notch, styles.notchR, { backgroundColor: colors.bg }]} />
        </View>

        <View style={styles.body}>
          <View style={styles.point}>
            <View style={styles.markerCol}>
              <View style={styles.ring} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.k}>Retirada</Text>
              <Text style={styles.v}>{streetLine(d.pickup)}</Text>
            </View>
          </View>
          <View style={styles.point}>
            <View style={styles.markerCol}>
              <View style={styles.square} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.k}>Entrega</Text>
              <Text style={styles.v}>
                {streetLine(d.dropoff)}
                {d.dropoff.district ? ` — ${d.dropoff.district}` : ''}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quem recebe"
            onPress={() => setSheet('recebe')}
            style={styles.point}
          >
            <View style={styles.markerCol} />
            <View style={styles.flex}>
              <Text style={styles.k}>Quem recebe</Text>
              {recipientOk ? (
                <Text style={styles.v}>
                  {d.recipientName.trim()}
                  {d.recipientPhone ? ` · ${d.recipientPhone}` : ''}
                </Text>
              ) : (
                <Text style={[styles.v, styles.missing]}>Adicionar nome</Text>
              )}
            </View>
            <Icon name="ChevronRight" size={18} color={visual.sub} />
          </Pressable>

          <View style={styles.divider} />

          {direct ? (
            dq ? (
              [
                [`Valor do ${direct.name.split(' ')[0]}`, brlNum(dq.courier_amount)],
                ['Comissão MotoFreela', brlNum(0)],
                ['Processamento', brlNum(d.payment === 'dinheiro' ? 0 : dq.processing_fee)],
              ].map(([l, v]) => (
                <View key={l} style={styles.line}>
                  <Text style={styles.lk}>{l}</Text>
                  <Text style={styles.lv}>{v}</Text>
                </View>
              ))
            ) : (
              <Skeleton height={60} rounded={10} />
            )
          ) : (
            q.lines.map((l) => (
              <View key={l.label} style={styles.line}>
                <Text style={styles.lk}>{l.label}</Text>
                <Text style={styles.lv}>{formatBRL(l.amount)}</Text>
              </View>
            ))
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Quando · ${whenValue}`}
            onPress={() => setSheet('quando')}
            style={styles.line}
          >
            <Text style={styles.lk}>Quando</Text>
            <View style={styles.lineRight}>
              <Text style={styles.lv}>{whenValue}</Text>
              <Icon name="ChevronRight" size={16} color={visual.sub} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Pagamento · ${PAYMENT_LABEL[d.payment]}`}
            onPress={() => setSheet('pagamento')}
            style={styles.line}
          >
            <Text style={styles.lk}>Pagamento</Text>
            <View style={styles.lineRight}>
              <Text style={styles.lv}>{payValue}</Text>
              <Icon name="ChevronRight" size={16} color={visual.sub} />
            </View>
          </Pressable>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Alterar pedido"
        onPress={() => router.push('/pedido/novo')}
        hitSlop={8}
        style={styles.changeWrap}
      >
        <Text style={styles.change}>Alterar pedido</Text>
      </Pressable>

      {direct ? (
        <Text variant="small" tone="secondary">
          A solicitação vai direto para o {direct.name.split(' ')[0]} no app Entregador. Nada é
          cobrado antes do aceite.
        </Text>
      ) : null}

      <BottomSheet visible={sheet === 'recebe'} onClose={() => setSheet(null)} title="Quem recebe">
        <View style={styles.sheetBody}>
          <View style={styles.row}>
            <Text variant="bodyMedium" style={styles.flex}>
              Eu vou receber
            </Text>
            <Switch
              value={d.recipientSelf}
              onValueChange={(v) =>
                draftStore.set({
                  recipientSelf: v,
                  ...(v ? {} : { recipientName: '', recipientPhone: '' }),
                })
              }
              accessibilityLabel="Eu vou receber"
            />
          </View>
          <Input
            label="Nome do destinatário"
            value={d.recipientName}
            onChangeText={(t) => draftStore.set({ recipientName: t })}
            editable={!d.recipientSelf}
            autoCapitalize="words"
          />
          <Input
            label="WhatsApp do destinatário"
            value={d.recipientPhone}
            onChangeText={(t) => draftStore.set({ recipientPhone: maskPhoneInput(t) })}
            keyboardType="phone-pad"
            editable={!d.recipientSelf}
            helper="Recebe o link de acompanhamento e o código de entrega."
            error={!phoneOk ? 'Confira o número com DDD.' : undefined}
          />
          <LimeButton label="Pronto" onPress={() => setSheet(null)} disabled={!recipientOk} />
        </View>
      </BottomSheet>

      <BottomSheet visible={sheet === 'quando'} onClose={() => setSheet(null)} title="Quando">
        <View style={styles.sheetBody}>
          <Segmented
            accessibilityLabel="Quando"
            value={d.when}
            onChange={(v) => draftStore.set({ when: v, scheduledDay: d.scheduledDay ?? isoDay(1) })}
            options={[
              { value: 'agora', label: 'Agora' },
              { value: 'agendar', label: 'Agendar' },
              ...(direct ? [] : [{ value: 'repetir' as const, label: 'Repetir' }]),
            ]}
          />
          {d.when !== 'agora' ? <WhenPicker /> : null}
          <LimeButton label="Pronto" onPress={() => setSheet(null)} disabled={!whenOk} />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={sheet === 'pagamento'}
        onClose={() => setSheet(null)}
        title="Forma de pagamento"
      >
        <ListGroup>
          {(
            [
              ...(d.companyId
                ? ([['faturado', 'Building2', 'Fatura mensal da empresa']] as const)
                : []),
              ['pix', 'QrCode', 'Aprovação na hora'],
              ['cartao', 'CreditCard', 'Crédito ou débito'],
              ['dinheiro', 'Banknote', 'Pague ao motoboy'],
            ] as const
          ).map(([k, icon, sub]) => (
            <ListItem
              key={k}
              icon={icon}
              title={PAYMENT_LABEL[k]}
              subtitle={sub}
              right={d.payment === k ? <Text variant="bodyStrong">✓</Text> : undefined}
              onPress={() => {
                draftStore.set({ payment: k });
                setSheet(null);
              }}
            />
          ))}
        </ListGroup>
        <Text variant="caption" tone="secondary">
          Ambiente de testes: nenhum pagamento real é feito.
        </Text>
      </BottomSheet>
    </AuthLayout>
  );
}

/** Caixa de cada tamanho (PNG transparente), no canto do recibo. */
const BOX: Record<PackageSize, { img: ImageSourcePropType; w: number; h: number }> = {
  P: { img: caixaP, w: 70, h: 39 },
  M: { img: caixaM, w: 60, h: 60 },
  G: { img: caixaG, w: 66, h: 60 },
};

const NOTCH = 18;
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  footerWrap: { gap: 10 },
  pro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  receipt: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: visual.line,
    backgroundColor: visual.bg,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20, paddingBottom: 18 },
  headLabel: { fontSize: 13.5, color: visual.sub },
  price: {
    fontFamily: fontFamily.display,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: -1,
    color: visual.ink,
  },
  meta: { fontSize: 13, color: visual.sub },
  cut: { height: NOTCH, justifyContent: 'center' },
  cutLine: {
    marginHorizontal: NOTCH / 2 + 4,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: visual.line,
  },
  notch: {
    position: 'absolute',
    top: 0,
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    borderWidth: 1,
    borderColor: visual.line,
  },
  notchL: { left: -NOTCH / 2 },
  notchR: { right: -NOTCH / 2 },
  body: { padding: 20, paddingTop: 14, gap: 14 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  markerCol: { width: 14, alignItems: 'center' },
  ring: { width: 13, height: 13, borderRadius: 7, borderWidth: 2.5, borderColor: visual.ink },
  square: { width: 12, height: 12, borderRadius: 3, backgroundColor: visual.lime },
  k: { fontSize: 12.5, color: visual.sub },
  v: { fontFamily: fontFamily.bodyMedium, fontSize: 15.5, color: visual.ink },
  missing: { color: visual.green, fontFamily: fontFamily.bodySemibold },
  divider: { height: 1, backgroundColor: visual.line, marginVertical: 2 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  lineRight: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  lk: { fontSize: 14, color: visual.sub },
  lv: { fontFamily: fontFamily.bodyMedium, fontSize: 14.5, color: visual.ink },
  changeWrap: { alignSelf: 'center', paddingVertical: 4 },
  change: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 14,
    color: visual.ink,
    textDecorationLine: 'underline',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  sheetBody: { gap: 14 },
});

interface DirectQuote {
  courier_amount: number;
  processing_fee: number;
  total: number;
}
const brlNum = (v: number) => formatBRL(Math.round(Number(v) * 100));
