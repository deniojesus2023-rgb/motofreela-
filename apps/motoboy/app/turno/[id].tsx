import { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  fetchShift,
  formatHourRange,
  formatPoint,
  rpcMessage,
  type ShiftRow,
} from '@motofreela/db';
import {
  AuthLayout,
  Badge,
  Button,
  Card,
  FormError,
  Input,
  Modal,
  Skeleton,
  Text,
} from '@motofreela/ui/native';
import { palette } from '@motofreela/ui';
import { supabase } from '../../src/supabase';
import { brl, dayLabel, startsIn } from '../../src/work';

/** Detalhe do turno para o parceiro. */
export default function TurnoParceiro() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [s, setS] = useState<ShiftRow | null | undefined>(undefined);
  const [who, setWho] = useState<{ customer_name: string; customer_phone: string | null } | null>(
    null,
  );
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setS(await fetchShift(supabase, id));
    const { data } = await supabase.rpc('shift_parties', { p_shift: id });
    setWho(data as { customer_name: string; customer_phone: string | null } | null);
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const doCancel = async () => {
    setCancel(false);
    const { error: e } = await supabase.rpc('cancel_shift', { p_shift: id, p_reason: reason });
    if (e) setError(rpcMessage(e));
    await load();
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/agenda'));
  if (!s) {
    return (
      <AuthLayout onBack={back} headerTitle="Turno">
        {s === null ? (
          <Text tone="secondary">Turno não encontrado.</Text>
        ) : (
          <Skeleton height={220} rounded={18} />
        )}
      </AuthLayout>
    );
  }
  const amount =
    Number(s.courier_amount) +
    Number(s.extra_amount) +
    Number(s.fuel_amount) +
    Number(s.per_delivery_amount);
  const startsAt = new Date(`${s.date}T${s.start_time}-03:00`).toISOString();
  return (
    <AuthLayout
      onBack={back}
      headerTitle={`Turno · ${who?.customer_name ?? ''}`}
      footer={
        s.status === 'confirmado' ? (
          <>
            <Button
              label="Mensagem"
              iconLeft="MessageCircle"
              onPress={() => router.push({ pathname: '/turno/chat/[id]', params: { id: s.id } })}
            />
            <View style={styles.row}>
              <Button
                label="Rota"
                variant="outline"
                iconLeft="Navigation"
                style={styles.flex}
                onPress={() =>
                  s.address &&
                  void Linking.openURL(
                    `https://www.google.com/maps/dir/?api=1&destination=${s.address.lat},${s.address.lng}`,
                  )
                }
              />
              {who?.customer_phone ? (
                <Button
                  label="Ligar"
                  variant="outline"
                  iconLeft="Phone"
                  style={styles.flex}
                  onPress={() => void Linking.openURL(`tel:${who.customer_phone}`)}
                />
              ) : null}
            </View>
            <Button
              label="Não vou conseguir ir"
              variant="ghost"
              size="sm"
              onPress={() => setCancel(true)}
            />
          </>
        ) : null
      }
    >
      <Card tone="limeSoft">
        <Text variant="caption" color="#687269">
          Você recebe
        </Text>
        <Text variant="display" color={palette.green}>
          {brl(amount)}
        </Text>
        <Text variant="small" color="#687269">
          {dayLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long' })} ·{' '}
          {formatHourRange(s.start_time, s.end_time)}
        </Text>
      </Card>
      <View style={styles.row}>
        <Badge
          label={
            {
              aguardando: 'Aguardando sua resposta',
              confirmado: 'Confirmado',
              recusado: 'Recusado',
              cancelado: 'Cancelado',
              concluido: 'Concluído',
            }[s.status]
          }
          tone={
            s.status === 'confirmado' || s.status === 'concluido'
              ? 'success'
              : s.status === 'aguardando'
                ? 'warning'
                : 'neutral'
          }
          dot
        />
        {s.status === 'confirmado' ? (
          <Text variant="small" tone="secondary">
            {startsIn(startsAt)}
          </Text>
        ) : null}
      </View>
      <Card>
        {[
          ['Onde se apresentar', formatPoint(s.address)],
          [
            'Combustível',
            s.fuel_included ? 'Incluso no seu preço' : `Ajuda de ${brl(s.fuel_amount)}`,
          ],
          [
            'Taxa por entrega',
            s.per_delivery_fee_included ? brl(s.per_delivery_amount) : 'Não incluída',
          ],
          ['Horas adicionais', s.extra_hours ? `${s.extra_hours}h · ${brl(s.extra_amount)}` : '—'],
          ['Observações', s.notes ?? '—'],
          ...(s.cancel_reason ? [['Motivo', s.cancel_reason]] : []),
        ].map(([k, v]) => (
          <View key={k} style={styles.line}>
            <Text variant="caption" tone="secondary">
              {k}
            </Text>
            <Text>{v}</Text>
          </View>
        ))}
      </Card>
      <FormError message={error} />
      <Modal
        visible={cancel}
        onClose={() => setCancel(false)}
        title="Cancelar este turno?"
        description="O cliente é avisado na hora. Cancelamentos frequentes reduzem sua taxa de comparecimento."
        icon="CircleX"
        tone="danger"
        confirmLabel="Cancelar turno"
        cancelLabel="Voltar"
        onConfirm={() =>
          void (reason.trim().length >= 3 ? doCancel() : setError('Conte o motivo para o cliente.'))
        }
      >
        <Input
          label="Motivo"
          value={reason}
          onChangeText={setReason}
          placeholder="Ex.: problema com a moto"
        />
      </Modal>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { paddingVertical: 6, gap: 2 },
});
