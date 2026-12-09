import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  clearHistory,
  hideItems,
  useAuth,
  usePaged,
  useSelection,
  type HistoryKind,
} from '@motofreela/auth';
import { formatBRL, formatRelativeDay, toCents } from '@motofreela/core';
import {
  Badge,
  Chip,
  EmptyState,
  FormError,
  HistoryBar,
  ListGroup,
  LoadMore,
  SelectCheck,
  ListItem,
  Screen,
  SkeletonCard,
  Text,
  BOTTOM_TAB_BAR_CLEARANCE,
} from '@motofreela/ui/native';
import { formatHourRange, SHIFT_SELECT, type ShiftRow } from '@motofreela/db';
import { CATEGORY_LABEL, formatPoint, ORDER_SELECT, type OrderRow } from '../../src/orders';
import { ACTIVE, STATUS_CHIP } from '../../src/status';
import { screenTitle } from '../../src/visual';
import { FOOD_STATUS } from '../../src/food';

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
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [err, setErr] = useState<string | null>(null);
  const sel = useSelection<string>();
  const me = profile?.id;
  // Cada lista vem em páginas e sem o que a pessoa tirou do histórico.
  const ordersP = usePaged<OrderRow>((from, to) =>
    me
      ? client
          .from('orders')
          .select(ORDER_SELECT)
          .neq('type', 'food')
          .filter('hidden_for_me', 'is', false)
          .order('created_at', { ascending: false })
          .range(from, to)
          .then((r) => (r.data as unknown as OrderRow[] | null) ?? [])
      : Promise.resolve([]),
  );
  const shiftsP = usePaged<ShiftRow>((from, to) =>
    me
      ? client
          .from('shifts')
          .select(SHIFT_SELECT)
          .filter('hidden_for_me', 'is', false)
          .order('date', { ascending: false })
          .range(from, to)
          .then((r) => (r.data as unknown as ShiftRow[] | null) ?? [])
      : Promise.resolve([]),
  );
  const foodP = usePaged<FoodRow>((from, to) =>
    me
      ? client
          .from('food_orders')
          .select('id, code, status, total, created_at, items, restaurant:restaurants(name)')
          .eq('customer_id', me)
          .filter('hidden_for_me', 'is', false)
          .order('created_at', { ascending: false })
          .range(from, to)
          .then((r) => (r.data as unknown as FoodRow[] | null) ?? [])
      : Promise.resolve([]),
  );
  const orders = ordersP.rows;
  const shifts = shiftsP.rows ?? [];
  const food = foodP.rows ?? [];
  const rO = ordersP.reload;
  const rS = shiftsP.reload;
  const rF = foodP.reload;
  // Recarrega também quando o perfil chega depois de a tela abrir.
  const reloadAll = useCallback(async () => {
    if (!me) return;
    await Promise.all([rO(), rS(), rF()]);
  }, [me, rO, rS, rF]);

  useFocusEffect(
    useCallback(() => {
      void reloadAll();
    }, [reloadAll]),
  );

  // Só o que já terminou pode sair do histórico.
  const doneOrder = (o: OrderRow) => o.status === 'entregue' || o.status === 'cancelada';
  const doneFood = (f: FoodRow) => !FOOD_ACTIVE.includes(f.status);
  const doneShift = (t: ShiftRow) => ['concluido', 'cancelado', 'recusado'].includes(t.status);
  const pick = (key: string, done: boolean) =>
    sel.selecting && done ? (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: sel.selected.has(key) }}
        accessibilityLabel="Selecionar"
        onPress={() => sel.toggle(key)}
        hitSlop={6}
      >
        <SelectCheck on={sel.selected.has(key)} />
      </Pressable>
    ) : null;
  const tap = (key: string, done: boolean, go: () => void) => () =>
    sel.selecting ? done && sel.toggle(key) : go();
  const removeSelected = async () => {
    const by: Record<HistoryKind, string[]> = {
      pedido: [],
      food: [],
      turno: [],
      carteira: [],
      pontos: [],
      conversa: [],
    };
    for (const k of sel.selected) {
      const [kind, id] = k.split(':') as [HistoryKind, string];
      by[kind].push(id);
    }
    const errs = await Promise.all(
      (['pedido', 'food', 'turno'] as const).map((k) => hideItems(client, k, by[k])),
    );
    setErr(errs.find(Boolean) ?? null);
    ordersP.drop((o) => by.pedido.includes(o.id));
    foodP.drop((f) => by.food.includes(f.id));
    shiftsP.drop((t) => by.turno.includes(t.id));
    sel.stop();
  };
  const hasMore = filtro === 'turnos' ? shiftsP.hasMore : ordersP.hasMore || foodP.hasMore;
  const loadingMore = ordersP.loading || foodP.loading || shiftsP.loading;
  const loadMore = () => {
    if (filtro === 'turnos') return void shiftsP.loadMore();
    if (ordersP.hasMore && filtro !== 'food') void ordersP.loadMore();
    if (foodP.hasMore) void foodP.loadMore();
  };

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
    <Screen bottomInset={BOTTOM_TAB_BAR_CLEARANCE}>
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
      <HistoryBar
        selecting={sel.selecting}
        count={sel.count}
        empty={!(orders ?? []).some(doneOrder) && !food.some(doneFood) && !shifts.some(doneShift)}
        noun="a atividade"
        hideOnly
        onStart={sel.start}
        onCancel={sel.stop}
        onDelete={removeSelected}
        onClear={async () => {
          setErr(await clearHistory(client, ['pedido', 'food', 'turno']));
          sel.stop();
          await reloadAll();
        }}
      />
      <FormError message={err} />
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
                  pick(`turno:${t.id}`, doneShift(t)) ?? (
                    <Badge label={SHIFT_CHIP[t.status].label} tone={SHIFT_CHIP[t.status].tone} />
                  )
                }
                onPress={tap(`turno:${t.id}`, doneShift(t), () => router.push(`/turno/${t.id}`))}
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
                    pick(`food:${f.id}`, doneFood(f)) ?? (
                      <Badge
                        label={FOOD_STATUS[f.status]?.label ?? f.status}
                        tone={FOOD_STATUS[f.status]?.tone ?? 'neutral'}
                      />
                    )
                  }
                  onPress={tap(`food:${f.id}`, doneFood(f), () =>
                    router.push(`/food/pedido/${f.id}`),
                  )}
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
                    pick(`pedido:${o.id}`, doneOrder(o)) ?? (
                      <Badge
                        label={STATUS_CHIP[o.status].label}
                        tone={STATUS_CHIP[o.status].tone}
                      />
                    )
                  }
                  onPress={tap(`pedido:${o.id}`, doneOrder(o), () =>
                    router.push(`/pedido/${o.id}`),
                  )}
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
      {hasMore && !sel.selecting ? (
        <LoadMore label="Ver mais antigas" loading={loadingMore} onPress={loadMore} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...screenTitle, marginTop: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
