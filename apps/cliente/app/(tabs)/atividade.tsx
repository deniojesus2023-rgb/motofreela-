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
  Text,
} from '@motofreela/ui/native';
import { formatHourRange, SHIFT_SELECT, type ShiftRow } from '@motofreela/db';
import { CATEGORY_LABEL, formatPoint, ORDER_SELECT, type OrderRow } from '../../src/orders';
import { ACTIVE, STATUS_CHIP } from '../../src/status';
import { screenTitle } from '../../src/visual';
import { FOOD_STATUS } from '../../src/food';
import { CLIENTE_TAB_CLEARANCE } from '../../src/ClienteTabBar';

type Filtro = 'todas' | 'andamento' | 'concluidas' | 'canceladas' | 'food' | 'turnos';

interface FoodRow {
  id: string;
  code: string;
  status: string;
  total: number;
  created_at: string;
  items: { qty: number; name: string }[];
  restaurant: { name: string } | null;
}
const FOOD_ACTIVE = ['novo', 'aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito'];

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
  const [food, setFood] = useState<FoodRow[]>([]);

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
      client
        .from('food_orders')
        .select('id, code, status, total, created_at, items, restaurant:restaurants(name)')
        .eq('customer_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(30)
        .then(({ data }) => setFood((data as unknown as FoodRow[]) ?? []));
    }, [client, profile]),
  );

  const foodList = food.filter((f) =>
    filtro === 'todas' || filtro === 'food'
      ? true
      : filtro === 'andamento'
        ? FOOD_ACTIVE.includes(f.status)
        : filtro === 'concluidas'
          ? f.status === 'entregue'
          : filtro === 'canceladas'
            ? f.status === 'cancelado' || f.status === 'recusado'
            : false,
  );
  // Entregas criadas por um pedido do Food aparecem só como o pedido do Food.
  const list = (orders ?? [])
    .filter((o) => o.type !== 'food')
    .filter((o) =>
      filtro === 'food'
        ? false
        : filtro === 'todas'
          ? true
          : filtro === 'andamento'
            ? ACTIVE.includes(o.status)
            : filtro === 'concluidas'
              ? o.status === 'entregue'
              : o.status === 'cancelada',
    );

  return (
    <Screen bottomInset={CLIENTE_TAB_CLEARANCE}>
      <Text style={styles.title}>Atividade</Text>
      <View style={styles.chips}>
        {(
          [
            ['todas', 'Todas'],
            ['andamento', 'Em andamento'],
            ['concluidas', 'Concluídas'],
            ['canceladas', 'Canceladas'],
            ['food', 'Food'],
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
      ) : list.length || foodList.length ? (
        <ListGroup>
          {[
            ...foodList.map((f) => ({
              at: f.created_at,
              el: (
                <ListItem
                  key={`f-${f.id}`}
                  icon="UtensilsCrossed"
                  title={f.restaurant?.name ?? 'Pedido do Food'}
                  subtitle={`${f.items.map((i) => `${i.qty}× ${i.name}`).join(', ')} · ${formatRelativeDay(new Date(f.created_at))} · ${formatBRL(toCents(Number(f.total)))}`}
                  right={
                    <Badge
                      label={FOOD_STATUS[f.status]?.label ?? f.status}
                      tone={FOOD_STATUS[f.status]?.tone ?? 'neutral'}
                    />
                  }
                  onPress={() => router.push(`/food/pedido/${f.id}`)}
                />
              ),
            })),
            ...list.map((o) => ({
              at: o.created_at,
              el: (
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
              ),
            })),
          ]
            .sort((a, b) => b.at.localeCompare(a.at))
            .map((x) => x.el)}
        </ListGroup>
      ) : (
        <EmptyState
          icon="ReceiptText"
          title="Nenhuma entrega ainda"
          description="Quando você enviar um objeto ou pedir comida, o histórico aparece aqui."
          actionLabel="Enviar objeto"
          onAction={() => router.push('/pedido/novo')}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...screenTitle, marginTop: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
