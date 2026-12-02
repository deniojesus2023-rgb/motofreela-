import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { palette } from '@motofreela/ui';
import { AuthLayout, Badge, Card, Chip, EmptyState, Skeleton, Text } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { brl } from '../../src/work';
import { shortDate, STATUS_LABEL, STATUS_TONE, type ReferralRow } from '../../src/indica';
import { goBack } from '../../src/nav';

type Filtro = 'todas' | 'ativas' | 'analise' | 'encerradas';

/** 10 · Minhas indicações: status, mês, acumulado e tempo restante. */
export default function Indicacoes() {
  const [rows, setRows] = useState<ReferralRow[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');

  useFocusEffect(
    useCallback(() => {
      void supabase
        .rpc('my_referrals')
        .then(({ data }) => setRows((data as unknown as ReferralRow[]) ?? []));
    }, []),
  );

  const counts = useMemo(() => {
    const l = rows ?? [];
    return {
      todas: l.length,
      ativas: l.filter((r) => r.status === 'ativa').length,
      analise: l.filter((r) => r.status === 'em_analise').length,
      encerradas: l.filter((r) => r.status === 'encerrada' || r.status === 'recusada').length,
    };
  }, [rows]);
  const shown = (rows ?? []).filter((r) =>
    filtro === 'todas'
      ? true
      : filtro === 'ativas'
        ? r.status === 'ativa'
        : filtro === 'analise'
          ? r.status === 'em_analise'
          : r.status === 'encerrada' || r.status === 'recusada',
  );

  return (
    <AuthLayout onBack={() => goBack()} headerTitle="Minhas indicações">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {(
          [
            ['todas', `Todas ${counts.todas}`],
            ['ativas', `Ativas ${counts.ativas}`],
            ['analise', counts.analise ? `Em análise ${counts.analise}` : 'Em análise'],
            ['encerradas', 'Encerradas'],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} size="sm" label={l} selected={filtro === k} onPress={() => setFiltro(k)} />
        ))}
      </ScrollView>
      {rows === null ? (
        <Skeleton height={240} rounded={18} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon="Building2"
          title={rows.length ? 'Nada neste filtro' : 'Nenhuma indicação ainda'}
          description="Compartilhe seu link com donos de comércios que precisam de entregas."
          actionLabel={rows.length ? undefined : 'Pegar meu link'}
          onAction={rows.length ? undefined : () => goBack()}
        />
      ) : (
        shown.map((r) => (
          <Card
            key={r.id}
            padding={14}
            onPress={() => router.push(`/indica/${r.id}`)}
            accessibilityLabel={`${r.company}, ${STATUS_LABEL[r.status]}`}
          >
            <View style={styles.gap}>
              <View style={styles.row}>
                <View style={styles.letter}>
                  <Text variant="bodyStrong" color={palette.lime}>
                    {r.company.trim()[0]?.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{r.company}</Text>
                  <Text variant="small" tone="secondary">
                    Indicada em {shortDate(r.created_at)}
                  </Text>
                </View>
                <Badge label={STATUS_LABEL[r.status]} tone={STATUS_TONE[r.status]} />
              </View>
              {r.status === 'ativa' ||
              r.status === 'periodo_gratuito' ||
              r.status === 'encerrada' ? (
                <View style={styles.metrics}>
                  {[
                    ['No mês', brl(r.month_amount)],
                    ['Acumulado', brl(r.total)],
                    [
                      'Restam',
                      r.status === 'encerrada'
                        ? 'Encerrado'
                        : r.month_index
                          ? `${r.months - r.month_index} ${r.months - r.month_index === 1 ? 'mês' : 'meses'}`
                          : 'Ainda não iniciou',
                    ],
                  ].map(([l, v]) => (
                    <View key={l} style={styles.flex}>
                      <Text variant="caption" tone="secondary">
                        {l}
                      </Text>
                      <Text variant="bodyStrong">{v}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </Card>
        ))
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', gap: 8, paddingRight: 20 },
  letter: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metrics: { flexDirection: 'row', gap: 8 },
});
