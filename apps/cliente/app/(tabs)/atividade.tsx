import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { formatBRL, formatRelativeDay, toCents } from '@motofreela/core';
import {
  Badge,
  Chip,
  EmptyState,
  ListGroup,
  ListItem,
  Screen,
  SkeletonCard,
  TAB_BAR_CLEARANCE,
  Text,
} from '@motofreela/ui/native';
import { formatHourRange, SHIFT_SELECT, type ShiftRow } from '@motofreela/db';
import { CATEGORY_LABEL, formatPoint, ORDER_SELECT, type OrderRow } from '../../src/orders';
import { ACTIVE, STATUS_CHIP } from '../../src/status';

type Filtro = 'todas' | 'andamento' | 'concluidas' | 'canceladas' | 'turnos';

const SHIFT_CHIP: Record<
  ShiftRow['status'],
  { label: string; tone: 'warning' | 'success' | 'neutral' }
> = {
  aguardando: { label: 'Aguardando', tone: 'warning' },
  confirmado: { label: 'Confirmado', tone: 'success' },
  recusado: { label: 'Recusado', tone: 'neutral' },
  cancelado: { label: 'Cancelado', tone: 'neutral' },
  concluido: { label: 'Concluído', tone: 'success' },
};

/** 05 · Atividade */
export default function Atividade() {
  const { client, profile } = useAuth();
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [shifts, setShifts] = useState<ShiftRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      client
        .from('orders')
        .select(ORDER_SELECT)
        .order('created_at', { ascending: false })
        .limit(50)
        .then(({ data }) => setOrders((data as unknown as OrderRow[]) ?? []));
      client
        .from('shifts')
        .select(SHIFT_SELECT)
        .order('date', { ascending: false })
        .limit(30)
        .then(({ data }) => setShifts((data as unknown as ShiftRow[]) ?? []));
    }, [client, profile]),
  );

  const list = (orders ?? []).filter((o) =>
    filtro === 'todas'
      ? true
      : filtro === 'andamento'
        ? ACTIVE.includes(o.status)
        : filtro === 'concluidas'
          ? o.status === 'entregue'
          : o.status === 'cancelada',
  );

  return (
    <Screen bottomInset={TAB_BAR_CLEARANCE}>
      <Text variant="title1" style={styles.title}>
        Atividade
      </Text>
      <View style={styles.chips}>
        {(
          [
            ['todas', 'Todas'],
            ['andamento', 'Em andamento'],
            ['concluidas', 'Concluídas'],
            ['canceladas', 'Canceladas'],
            ['turnos', 'Turnos'],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} size="sm" label={l} selected={filtro === k} onPress={() => setFiltro(k)} />
        ))}
      </View>
      {filtro === 'turnos' ? (
        shifts.length ? (
          <ListGroup>
            {shifts.map((t) => (
              <ListItem
                key={t.id}
                icon="CalendarClock"
                title={`Turno ${formatHourRange(t.start_time, t.end_time)}`}
                subtitle={`${t.date.split('-').reverse().slice(0, 2).join('/')} · ${formatPoint(t.address)} · ${formatBRL(toCents(Number(t.total)))}`}
                right={
                  <Badge label={SHIFT_CHIP[t.status].label} tone={SHIFT_CHIP[t.status].tone} />
                }
                onPress={() => router.push(`/turno/${t.id}`)}
              />
            ))}
          </ListGroup>
        ) : (
          <EmptyState
            icon="CalendarClock"
            title="Nenhum turno ainda"
            description="Contrate um motoboy por turno pelo Início."
            actionLabel="Ver profissionais"
            onAction={() => router.push('/turno/catalogo')}
          />
        )
      ) : orders === null ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : list.length ? (
        <ListGroup>
          {list.map((o) => (
            <ListItem
              key={o.id}
              icon={o.type === 'empresa' ? 'Building2' : 'Package'}
              title={`${CATEGORY_LABEL[o.category]} para ${o.recipient_name.split(' ')[0]}`}
              subtitle={`${formatPoint(o.dropoff)} · ${formatRelativeDay(new Date(o.created_at))} · ${formatBRL(toCents(Number(o.price_total)))}`}
              right={
                <Badge label={STATUS_CHIP[o.status].label} tone={STATUS_CHIP[o.status].tone} />
              }
              onPress={() => router.push(`/pedido/${o.id}`)}
            />
          ))}
        </ListGroup>
      ) : (
        <EmptyState
          icon="ClipboardList"
          title="Nada por aqui"
          description="Quando você fizer uma entrega, ela aparece nesta lista."
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
