import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import {
  fetchShift,
  formatHourRange,
  formatPoint,
  rpcMessage,
  type ShiftRow,
  channelName,
} from '@motofreela/db';
import {
  AuthLayout,
  Badge,
  Button,
  Card,
  FormError,
  HeroIcon,
  Modal,
  Skeleton,
  Text,
  playSound,
} from '@motofreela/ui/native';
import { brl, dayLabel, firstName } from '../../src/shifts';
import { goBack } from '../../src/nav';

const SIMULATION = process.env.EXPO_PUBLIC_SIMULATION === 'true';

function useCountdown(until?: string) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!until) return 0;
  return Math.max(0, Math.floor((new Date(until).getTime() - Date.now()) / 1000));
}

/** 09 · Aguardando confirmação / horário reservado / recusado. */
export default function Turno() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const [s, setS] = useState<ShiftRow | null | undefined>(undefined);
  const [parties, setParties] = useState<{
    courier_name: string;
    courier_phone: string | null;
  } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = useCountdown(s?.status === 'aguardando' ? s.respond_by : undefined);

  // Resposta do profissional com a tela aberta.
  const lastStatus = useRef<string | null>(null);
  useEffect(() => {
    const st = s?.status ?? null;
    const prev = lastStatus.current;
    lastStatus.current = st;
    if (prev !== 'aguardando' || !st || st === prev) return;
    playSound(st === 'confirmado' ? 'sucesso' : 'suave');
  }, [s?.status]);

  const load = useCallback(async () => {
    if (!id) return;
    setS(await fetchShift(client, id));
    const { data } = await client.rpc('shift_parties', { p_shift: id });
    setParties(data as { courier_name: string; courier_phone: string | null } | null);
  }, [client, id]);

  useEffect(() => {
    void load();
    if (!id) return;
    const ch = client
      .channel(channelName(`turno-${id}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'shifts', filter: `id=eq.${id}` },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, id, load]);

  // Sem parceiro real em teste: o profissional simulado aceita depois de 30 s.
  useEffect(() => {
    if (!SIMULATION || s?.status !== 'aguardando' || !id) return;
    const t = setInterval(() => {
      void client.rpc('dev_simulate_shift', { p_shift: id }).then(({ data }) => {
        if (data && (data as { status: string }).status !== 'aguardando') void load();
      });
    }, 5000);
    return () => clearInterval(t);
  }, [client, id, s?.status, load]);

  const cancel = async () => {
    setConfirmCancel(false);
    const { error: e } = await client.rpc('cancel_shift', { p_shift: id });
    if (e) setError(rpcMessage(e));
    await load();
  };

  if (!s) {
    return (
      <AuthLayout onBack={() => goBack('/turno/catalogo')} headerTitle="Turno">
        {s === null ? (
          <Text tone="secondary">Turno não encontrado.</Text>
        ) : (
          <Skeleton height={240} rounded={18} />
        )}
      </AuthLayout>
    );
  }
  const name = parties?.courier_name ?? 'o profissional';
  const when = `${dayLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${formatHourRange(s.start_time, s.end_time)}`;
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  const head = {
    aguardando: {
      icon: 'Hourglass',
      tone: 'warning',
      title: `Proposta enviada para o ${firstName(name)}`,
      d: 'Ele tem até 10 minutos para aceitar. Se não responder, avisamos você e sugerimos outros profissionais disponíveis.',
    },
    confirmado: {
      icon: 'CalendarCheck',
      tone: 'success',
      title: `${firstName(name)} aceitou o turno`,
      d: 'O horário já está reservado na agenda dele.',
    },
    recusado: {
      icon: 'CalendarX',
      tone: 'warning',
      title:
        s.cancel_reason === 'Sem resposta no prazo'
          ? 'Sem resposta no prazo'
          : `${firstName(name)} não pode nesse horário`,
      d: 'Nada foi cobrado. Escolha outro profissional ou outro horário.',
    },
    cancelado: {
      icon: 'CircleX',
      tone: 'warning',
      title: 'Turno cancelado',
      d: s.cancel_reason ?? '',
    },
    concluido: {
      icon: 'CircleCheck',
      tone: 'success',
      title: 'Turno concluído',
      d: 'Obrigado por usar a MotoFreela.',
    },
  }[s.status] as { icon: 'Hourglass'; tone: 'warning' | 'success'; title: string; d: string };

  return (
    <AuthLayout
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      headerTitle={
        s.status === 'aguardando'
          ? 'Aguardando confirmação'
          : s.status === 'confirmado'
            ? 'Horário reservado'
            : 'Turno'
      }
      footer={
        s.status === 'aguardando' ? (
          <>
            <Button
              label="Buscar outro profissional"
              variant="outline"
              onPress={() => router.push('/turno/catalogo')}
            />
            <Button
              label="Cancelar proposta"
              variant="danger"
              onPress={() => setConfirmCancel(true)}
            />
          </>
        ) : s.status === 'confirmado' ? (
          <>
            <Button
              label="Mensagem"
              iconLeft="MessageCircle"
              onPress={() => router.push({ pathname: '/turno/chat/[id]', params: { id: s.id } })}
            />
            {parties?.courier_phone ? (
              <Button
                label="Ligar"
                variant="outline"
                iconLeft="Phone"
                onPress={() => void Linking.openURL(`tel:${parties.courier_phone}`)}
              />
            ) : null}
            <Button
              label="Cancelar turno"
              variant="ghost"
              size="sm"
              onPress={() => setConfirmCancel(true)}
            />
          </>
        ) : (
          <Button
            label="Ver outros profissionais"
            onPress={() => router.replace('/turno/catalogo')}
          />
        )
      }
    >
      <View style={styles.center}>
        <HeroIcon name={head.icon} tone={head.tone === 'success' ? 'success' : 'warning'} />
        {s.status === 'aguardando' ? (
          <View style={styles.timer}>
            <Text variant="display">{mm}</Text>
            <Text variant="caption" tone="secondary">
              para responder
            </Text>
          </View>
        ) : null}
        <Text variant="title2" align="center">
          {head.title}
        </Text>
        <Text tone="secondary" align="center">
          {head.d}
        </Text>
      </View>
      <Card>
        {[
          ['Quando', when],
          ['Onde', formatPoint(s.address)],
          ['Combustível', s.fuel_included ? 'Incluso' : `À parte · ${brl(s.fuel_amount)}`],
          [
            'Taxa por entrega',
            s.per_delivery_fee_included ? brl(s.per_delivery_amount) : 'Não incluída',
          ],
        ].map(([k, v]) => (
          <View key={k} style={styles.line}>
            <Text variant="caption" tone="secondary">
              {k}
            </Text>
            <Text>{v}</Text>
          </View>
        ))}
        <View style={[styles.row, styles.total]}>
          <Text variant="title3" style={styles.flex}>
            Total
          </Text>
          <Text variant="title3">{brl(s.total)}</Text>
        </View>
        <View style={styles.row}>
          <Badge
            label={
              {
                aguardando: 'Aguardando',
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
          <Text variant="caption" tone="secondary">
            Turno · {name}
          </Text>
        </View>
      </Card>
      <FormError message={error} />
      <Modal
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={s.status === 'aguardando' ? 'Cancelar a proposta?' : 'Cancelar o turno?'}
        description="O profissional é avisado na hora e nada é cobrado."
        icon="CircleX"
        tone="danger"
        confirmLabel="Cancelar"
        cancelLabel="Voltar"
        onConfirm={() => void cancel()}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', gap: 10, marginTop: 8 },
  timer: { alignItems: 'center' },
  line: { paddingVertical: 6, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  total: { borderTopWidth: 1, borderTopColor: '#E6E8E3', paddingTop: 10 },
});
