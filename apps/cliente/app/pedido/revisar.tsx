import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
  BottomSheet,
  Button,
  Card,
  Chip,
  FormError,
  Input,
  ListGroup,
  ListItem,
  RouteSummary,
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
  SIZE_LABEL,
  useDraft,
  useQuote,
} from '../../src/orders';

/** 02 · Etapa 2 de 2 — Revisar e pagar */
export default function Revisar() {
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const d = useDraft();
  const q = useQuote();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  const ok = d.recipientName.trim().length >= 2 && phoneOk;

  const submit = async () => {
    if (!ok || !d.pickup || !d.dropoff) return;
    setBusy(true);
    setError(null);
    const point = (p: typeof d.pickup) =>
      p?.address_id
        ? { address_id: p.address_id }
        : { street: p?.street, number: p?.number, district: p?.district, lat: p?.lat, lng: p?.lng };
    const { data, error: e } = await client.rpc('create_express_order', {
      p_pickup: point(d.pickup),
      p_dropoff: point(d.dropoff),
      p_category: d.category,
      p_size: d.size,
      p_recipient_name: d.recipientName.trim(),
      p_recipient_phone: d.recipientPhone ? (toE164BR(d.recipientPhone) ?? undefined) : undefined,
      p_notes: d.notes || undefined,
      p_payment_method: d.payment,
    });
    setBusy(false);
    if (e || !data) return setError(rpcMessage(e));
    draftStore.reset();
    router.dismissAll();
    router.push(`/pedido/${data.id}`);
  };

  return (
    <AuthLayout
      onBack={() => router.back()}
      step="2/2"
      headerTitle="Revisar e pagar"
      top={<StepProgress total={2} current={2} done={1} />}
      footer={
        <>
          <FormError message={error} />
          <Button
            label="Chamar motoboy"
            trailing={formatBRL(q.total)}
            onPress={submit}
            disabled={!ok}
            loading={busy}
          />
        </>
      }
    >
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

      <RouteSummary pickup={formatPoint(d.pickup)} dropoff={formatPoint(d.dropoff)} />
      <View style={styles.chips}>
        <Chip size="sm" label={CATEGORY_LABEL[d.category]} />
        <Chip size="sm" label={SIZE_LABEL[d.size]} />
        <Chip size="sm" label={formatKm(km)} />
      </View>

      <Text variant="title3">Preço</Text>
      <View style={styles.lines}>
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
          icon={d.payment === 'pix' ? 'QrCode' : d.payment === 'cartao' ? 'CreditCard' : 'Banknote'}
          title={`Pagamento · ${PAYMENT_LABEL[d.payment]}`}
          subtitle={
            d.payment === 'dinheiro'
              ? 'Pague ao motoboy na entrega'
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
  chips: { flexDirection: 'row', gap: 8 },
  lines: { gap: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  dash: { borderTopWidth: 1, borderStyle: 'dashed', marginTop: 4 },
});
