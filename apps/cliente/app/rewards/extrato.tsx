import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { fontFamily, palette } from '@motofreela/ui';
import { useFocusEffect } from 'expo-router';
import { clearHistory, hideItems, useAuth, usePaged, useSelection } from '@motofreela/auth';
import {
  AuthLayout,
  FormError,
  HistoryBar,
  LoadMore,
  SelectCheck,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import {
  pts,
  statusOf,
  useLedger,
  useMyRewards,
  visibleLedger,
  type LedgerRow,
  type LedgerStatus,
} from '../../src/rewards';
import { LedgerItem } from '../../src/RewardsUI';
import { goBack } from '../../src/nav';

const FILTERS: { label: string; k: LedgerStatus | null }[] = [
  { label: 'Todos', k: null },
  { label: 'Recebidos', k: 'recebido' },
  { label: 'Usados', k: 'usado' },
  { label: 'Pendentes', k: 'pendente' },
  { label: 'Expirados', k: 'expirado' },
];

/** Extrato de pontos: totais por situação, filtro e lançamentos. */
export default function Extrato() {
  const { colors } = useTheme();
  const { client, profile } = useAuth();
  // Totais: todos os lançamentos. Lista: paginada, sem o que a pessoa tirou.
  const rows = useLedger(300);
  const { data } = useMyRewards();
  const [f, setF] = useState<LedgerStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const sel = useSelection<number>();
  const list = usePaged<LedgerRow>((from, to) =>
    profile
      ? client
          .from('reward_ledger')
          .select('id, kind, amount, source, ref_id, description, expires_at, created_at')
          .eq('profile_id', profile.id)
          .filter('hidden_for_me', 'is', false)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
          .then((r) => (r.data as LedgerRow[] | null) ?? [])
      : Promise.resolve([]),
  );
  const reload = list.reload;
  const pid = profile?.id;
  useFocusEffect(
    useCallback(() => {
      if (pid) void reload();
    }, [pid, reload]),
  );

  const sums = useMemo(() => {
    const s: Record<LedgerStatus, number> = { recebido: 0, usado: 0, pendente: 0, expirado: 0 };
    for (const r of rows ?? []) s[statusOf(r)] += Math.abs(r.amount);
    return s;
  }, [rows]);
  const shown = visibleLedger(list.rows ?? []).filter((r) => !f || statusOf(r) === f);
  const groups: { day: string; items: LedgerRow[] }[] = [];
  for (const r of shown) {
    const d = dayOf(r.created_at);
    const g = groups[groups.length - 1];
    if (g?.day === d) g.items.push(r);
    else groups.push({ day: d, items: [r] });
  }
  const expiry = data?.rule.expiry_months ?? 12;

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Extrato de pontos">
      <View style={styles.grid}>
        {(
          [
            ['Recebidos', sums.recebido, '#16A34A'],
            ['Utilizados', sums.usado, colors.text],
            ['Pendentes', sums.pendente, '#F59E0B'],
            ['Expirados', sums.expirado, '#DC2626'],
          ] as const
        ).map(([t, v, dot]) => (
          <View key={t} style={[styles.sum, { backgroundColor: colors.surface }]}>
            <View style={styles.sumHead}>
              <View style={[styles.dot, { backgroundColor: dot }]} />
              <Text variant="caption" tone="secondary">
                {t}
              </Text>
            </View>
            <Text style={[styles.sumValue, { color: colors.text }]}>{pts(v)} pts</Text>
          </View>
        ))}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.chips}
      >
        {FILTERS.map((c) => {
          const on = f === c.k;
          return (
            <Pressable
              key={c.label}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setF(c.k)}
              style={[styles.chip, { backgroundColor: on ? palette.lime : colors.surface }]}
            >
              <Text variant="small" style={styles.semi} color={on ? palette.graphite : colors.text}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <HistoryBar
        selecting={sel.selecting}
        count={sel.count}
        empty={!list.rows?.length}
        noun="o extrato"
        hideOnly
        onStart={sel.start}
        onCancel={sel.stop}
        onDelete={async () => {
          const ids = [...sel.selected];
          setErr(await hideItems(client, 'pontos', ids));
          list.drop((r) => ids.includes(r.id));
          sel.stop();
        }}
        onClear={async () => {
          setErr(await clearHistory(client, ['pontos']));
          sel.stop();
          await list.reload();
        }}
      />
      <FormError message={err} />

      {!list.rows ? (
        <Skeleton height={160} rounded={20} />
      ) : groups.length ? (
        groups.map((g) => (
          <View key={g.day} style={styles.group}>
            <Text style={[styles.day, { color: colors.text }]}>{dayName(g.day)}</Text>
            <View style={[styles.list, { backgroundColor: colors.surface }]}>
              {g.items.map((r, i) =>
                sel.selecting ? (
                  <Pressable
                    key={r.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: sel.selected.has(r.id) }}
                    accessibilityLabel={r.description}
                    onPress={() => sel.toggle(r.id)}
                    style={styles.pick}
                  >
                    <SelectCheck on={sel.selected.has(r.id)} />
                    <View style={styles.flex}>
                      <LedgerItem row={r} first={i === 0} showStatus />
                    </View>
                  </Pressable>
                ) : (
                  <LedgerItem key={r.id} row={r} first={i === 0} showStatus />
                ),
              )}
            </View>
          </View>
        ))
      ) : (
        <View style={[styles.list, styles.pad, { backgroundColor: colors.surface }]}>
          <Text variant="small" tone="secondary">
            {f
              ? 'Nada nesta categoria ainda.'
              : 'Nenhum lançamento ainda. Peça no Food para começar a juntar pontos.'}
          </Text>
        </View>
      )}
      {list.hasMore && !sel.selecting ? (
        <LoadMore
          label="Ver lançamentos anteriores"
          loading={list.loading}
          onPress={() => void list.loadMore()}
        />
      ) : null}

      <Text variant="caption" tone="secondary" style={styles.note}>
        Pontos ficam pendentes até a entrega ser concluída e expiram {expiry} meses após o crédito
        (exceto nível Black).
      </Text>
    </AuthLayout>
  );
}

const dayOf = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
function dayName(d: string) {
  const today = dayOf(new Date().toISOString());
  const yest = dayOf(new Date(Date.now() - 86_400_000).toISOString());
  if (d === today) return 'Hoje';
  if (d === yest) return 'Ontem';
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${d}T12:00:00Z`));
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: 8 },
  day: { fontSize: 14, fontWeight: '700', paddingHorizontal: 2 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  semi: { fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sum: { flexBasis: '47%', flexGrow: 1, gap: 6, padding: 14, borderRadius: 18 },
  sumHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  sumValue: { fontFamily: fontFamily.display, fontSize: 20, fontWeight: '700' },
  bleed: { marginHorizontal: -20, flexGrow: 0 },
  chips: { gap: 6, paddingHorizontal: 20 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 999, justifyContent: 'center' },
  list: { borderRadius: 20, paddingHorizontal: 14 },
  pad: { paddingVertical: 14 },
  note: { lineHeight: 18 },
});
