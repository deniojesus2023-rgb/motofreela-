import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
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
import {
  AuthLayout,
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  FormError,
  Input,
  ListGroup,
  ListItem,
  RouteSummary,
  Skeleton,
  playSound,
  Segmented,
  StepProgress,
  Switch,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import {
  CATEGORY_LABEL,
  draftStore,
  formatPoint,
  PAYMENT_LABEL,
  scheduledIso,
  SIZE_LABEL,
  useDraft,
  useQuote,
  WEEKDAYS,
} from '../../src/orders';
import { dayLabel, isoDay } from '../../src/shifts';
import { goBack } from '../../src/nav';

/** 02 · Etapa 2 de 2 — Revisar e pagar */
export default function Revisar() {
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const d = useDraft();
  const q = useQuote();
  const [sheet, setSheet] = useState(false);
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
  const days = Array.from({ length: 14 }, (_, i) => isoDay(i));
  const nowH = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  );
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

  return (
    <AuthLayout
      onBack={() => goBack()}
      step="2/2"
      headerTitle={direct ? 'Revisar entrega' : 'Revisar e pagar'}
      top={<StepProgress total={2} current={2} done={1} />}
      footer={
        <>
          <FormError message={error} />
          <Button
            label={
              direct
                ? `Confirmar com ${direct.name.split(' ')[0]}`
                : d.when === 'agora'
                  ? 'Chamar motoboy'
                  : d.when === 'agendar'
                    ? 'Agendar entrega'
                    : 'Criar repetição'
            }
            trailing={direct ? (dq ? brlNum(dq.total) : '…') : formatBRL(q.total)}
            onPress={submit}
            disabled={!ok || (!!direct && !dq)}
            loading={busy}
          />
        </>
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
      <Text variant="title3">Quem vai receber?</Text>
      <Card padding={14} style={styles.row}>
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
      </Card>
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
        helper="Ele recebe o link de acompanhamento e o código de entrega."
        error={!phoneOk ? 'Confira o número com DDD.' : undefined}
      />

      <Text variant="title3">Quando?</Text>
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
      {d.when !== 'agora' ? (
        <>
          {d.when === 'agendar' ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {days.map((x) => (
                <Chip
                  key={x}
                  size="sm"
                  label={x === isoDay(0) ? 'Hoje' : dayLabel(x)}
                  selected={x === day}
                  onPress={() => draftStore.set({ scheduledDay: x })}
                />
              ))}
            </ScrollView>
          ) : (
            <View style={styles.wrap}>
              {WEEKDAYS.map(([k, l]) => (
                <Chip
                  key={k}
                  size="sm"
                  label={l}
                  selected={d.repeatDays.includes(k)}
                  onPress={() =>
                    draftStore.set({
                      repeatDays: d.repeatDays.includes(k)
                        ? d.repeatDays.filter((x) => x !== k)
                        : [...d.repeatDays, k],
                    })
                  }
                />
              ))}
            </View>
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {Array.from({ length: 16 }, (_, i) => i + 6)
              .filter((h) => d.when === 'repetir' || hourOk(h))
              .map((h) => (
                <Chip
                  key={h}
                  size="sm"
                  label={`${h}h`}
                  selected={h === d.scheduledHour}
                  onPress={() => draftStore.set({ scheduledHour: h })}
                />
              ))}
          </ScrollView>
          <Text variant="caption" tone="secondary">
            {d.when === 'agendar'
              ? `Começamos a buscar o motoboy 10 minutos antes: ${dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.scheduledHour}h.`
              : 'Toda semana nesses dias, no mesmo horário. Você pode encerrar quando quiser.'}
          </Text>
        </>
      ) : null}

      <RouteSummary pickup={formatPoint(d.pickup)} dropoff={formatPoint(d.dropoff)} />
      <View style={styles.chips}>
        <Chip size="sm" label={CATEGORY_LABEL[d.category]} />
        <Chip size="sm" label={SIZE_LABEL[d.size]} />
        <Chip size="sm" label={formatKm(km)} />
      </View>

      {direct ? (
        <>
          <Text variant="title3">Valores</Text>
          {dq ? (
            <View style={styles.lines}>
              {[
                [`Valor do ${direct.name.split(' ')[0]}`, brlNum(dq.courier_amount)],
                ['Comissão MotoFreela', brlNum(0)],
                [
                  `Processamento do pagamento (${PAYMENT_LABEL[d.payment]})`,
                  brlNum(d.payment === 'dinheiro' ? 0 : dq.processing_fee),
                ],
              ].map(([l, v]) => (
                <View key={l} style={styles.line}>
                  <Text tone="tertiary">{l}</Text>
                  <Text variant="bodyStrong">{v}</Text>
                </View>
              ))}
              <View style={[styles.dash, { borderColor: colors.inputBorder }]} />
              <View style={styles.line}>
                <Text variant="bodyStrong">Total</Text>
                <Text variant="title1">
                  {brlNum(d.payment === 'dinheiro' ? dq.courier_amount : dq.total)}
                </Text>
              </View>
            </View>
          ) : (
            <Skeleton height={120} rounded={16} />
          )}
          <Text variant="small" tone="secondary">
            A solicitação vai direto para o {direct.name.split(' ')[0]} no app Parceiro. Se ele não
            puder, você escolhe o que fazer. Nada é cobrado antes do aceite.
          </Text>
        </>
      ) : null}
      {direct ? null : <Text variant="title3">Preço</Text>}
      <View style={[styles.lines, direct ? styles.hidden : null]}>
        {q.lines.map((l) => (
          <View key={l.label} style={styles.line}>
            <Text tone="tertiary">{l.label}</Text>
            <Text variant="bodyStrong">{formatBRL(l.amount)}</Text>
          </View>
        ))}
        <View style={[styles.dash, { borderColor: colors.inputBorder }]} />
        <View style={styles.line}>
          <Text variant="bodyStrong">Total</Text>
          <Text variant="title1">{formatBRL(q.total)}</Text>
        </View>
      </View>

      <ListGroup>
        <ListItem
          icon={
            d.payment === 'pix'
              ? 'QrCode'
              : d.payment === 'cartao'
                ? 'CreditCard'
                : d.payment === 'faturado'
                  ? 'Building2'
                  : 'Banknote'
          }
          title={`Pagamento · ${PAYMENT_LABEL[d.payment]}`}
          subtitle={
            d.payment === 'dinheiro'
              ? 'Pague ao motoboy na entrega'
              : d.payment === 'faturado'
                ? `${d.companyName ?? 'Empresa'} · entra na fatura do mês`
                : 'Cobrado só depois que um motoboy aceitar'
          }
          chevron
          onPress={() => setSheet(true)}
        />
      </ListGroup>

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Forma de pagamento">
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
                setSheet(false);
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', gap: 8, paddingRight: 20 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lines: { gap: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  dash: { borderTopWidth: 1, borderStyle: 'dashed', marginTop: 4 },
  pro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hidden: { display: 'none' },
});

interface DirectQuote {
  courier_amount: number;
  processing_fee: number;
  total: number;
}
const brlNum = (v: number) => formatBRL(Math.round(Number(v) * 100));
