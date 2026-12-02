import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { fontFamily, palette } from '@motofreela/ui';
import { AuthLayout, Skeleton, Text, useTheme } from '@motofreela/ui/native';
import { pts, statusOf, useLedger, useMyRewards, type LedgerStatus } from '../../src/rewards';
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
  const rows = useLedger(300);
  const { data } = useMyRewards();
  const [f, setF] = useState<LedgerStatus | null>(null);

  const sums = useMemo(() => {
    const s: Record<LedgerStatus, number> = { recebido: 0, usado: 0, pendente: 0, expirado: 0 };
    for (const r of rows ?? []) s[statusOf(r)] += Math.abs(r.amount);
    return s;
  }, [rows]);
  const shown = (rows ?? []).filter((r) => !f || statusOf(r) === f);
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
              style={[styles.chip, { backgroundColor: on ? palette.graphite : colors.surface }]}
            >
              <Text variant="small" style={styles.semi} color={on ? '#FFFFFF' : colors.text}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.list, { backgroundColor: colors.surface }]}>
        {!rows ? (
          <View style={styles.pad}>
            <Skeleton height={120} rounded={12} />
          </View>
        ) : shown.length ? (
          shown.map((r, i) => <LedgerItem key={r.id} row={r} first={i === 0} showStatus />)
        ) : (
          <View style={styles.pad}>
            <Text variant="small" tone="secondary">
              {f
                ? 'Nada nesta categoria ainda.'
                : 'Nenhum lançamento ainda. Peça no Food para começar a juntar pontos.'}
            </Text>
          </View>
        )}
      </View>

      <Text variant="caption" tone="secondary" style={styles.note}>
        Pontos ficam pendentes até a entrega ser concluída e expiram {expiry} meses após o crédito
        (exceto nível Black).
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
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
