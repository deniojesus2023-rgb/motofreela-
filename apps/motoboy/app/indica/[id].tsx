import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Badge,
  Card,
  FormError,
  ListGroup,
  ListItem,
  SectionLabel,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { brl } from '../../src/work';
import {
  fullDate,
  monthName,
  pctLabel,
  shortDate,
  STATUS_LABEL,
  STATUS_TONE,
  type ReferralDetail,
} from '../../src/indica';
import { goBack } from '../../src/nav';

/** 11 · Detalhe da empresa indicada: período de 12 meses e histórico com estornos. */
export default function IndicacaoDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const [d, setD] = useState<ReferralDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.rpc('referral_detail', { p_referral: id }).then(({ data, error: e }) => {
      if (e) setError(rpcMessage(e));
      else setD(data as unknown as ReferralDetail);
    });
  }, [id]);

  const end = d?.period_end
    ? new Date(new Date(d.period_end).getTime() - 86_400_000).toISOString()
    : null;
  return (
    <AuthLayout onBack={() => goBack()} headerTitle={d?.company ?? 'Indicação'}>
      {!d ? (
        error ? (
          <FormError message={error} />
        ) : (
          <Skeleton height={300} rounded={18} />
        )
      ) : (
        <>
          <View style={styles.row}>
            <View style={styles.letter}>
              <Text variant="title3" color={palette.lime}>
                {d.company.trim()[0]?.toUpperCase()}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text variant="title3">{d.company}</Text>
              <Text variant="small" tone="secondary">
                Indicada em {fullDate(d.created_at)}
              </Text>
            </View>
            <Badge label={STATUS_LABEL[d.status]} tone={STATUS_TONE[d.status]} />
          </View>

          <Card padding={16}>
            <View style={styles.gap}>
              <View style={styles.between}>
                <Text variant="bodyStrong">Período de remuneração</Text>
                <Text variant="small" tone="secondary">
                  {d.month_index ? `${d.month_index} de ${d.months} meses` : 'Ainda não iniciou'}
                </Text>
              </View>
              <View
                style={styles.bars}
                accessibilityLabel={`Mês ${d.month_index ?? 0} de ${d.months}`}
              >
                {Array.from({ length: d.months }, (_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.bar,
                      {
                        backgroundColor:
                          d.month_index && i < d.month_index
                            ? i === d.month_index - 1
                              ? palette.lime
                              : colors.text
                            : colors.fill,
                      },
                    ]}
                  />
                ))}
              </View>
              <View style={styles.between}>
                <Text variant="caption" tone="secondary">
                  Início: {d.first_revenue_at ? fullDate(d.first_revenue_at) : 'na 1ª receita'}
                </Text>
                <Text variant="caption" tone="secondary">
                  Fim: {end ? fullDate(end) : '—'}
                </Text>
              </View>
            </View>
          </Card>

          <View style={styles.metrics}>
            {[
              ['Comissão no mês', brl(d.month_amount)],
              ['Acumulado', brl(d.total)],
            ].map(([l, v]) => (
              <Card key={l} padding={14} style={styles.flex}>
                <Text variant="caption" tone="secondary">
                  {l}
                </Text>
                <Text variant="title2">{v}</Text>
              </Card>
            ))}
          </View>

          <SectionLabel>Histórico de comissões</SectionLabel>
          {d.history.length ? (
            <ListGroup>
              {d.history.map((h) => (
                <ListItem
                  key={`${h.month}-${h.kind}`}
                  icon={h.kind === 'ajuste' ? 'Undo2' : 'Gift'}
                  title={monthName(h.month)}
                  subtitle={
                    h.kind === 'ajuste'
                      ? 'Estorno de pedido cancelado'
                      : h.status === 'liberada'
                        ? `Liberada · receita ${brl(h.eligible_revenue)}`
                        : h.status === 'cancelada'
                          ? 'Cancelada'
                          : `Libera em ${shortDate(h.release_at)} · receita ${brl(h.eligible_revenue)}`
                  }
                  value={`${Number(h.amount) >= 0 ? '+ ' : '− '}${brl(Math.abs(Number(h.amount)))}`}
                />
              ))}
            </ListGroup>
          ) : (
            <Text tone="secondary">
              As comissões aparecem aqui quando a empresa começar a usar a MotoFreela.
            </Text>
          )}
          <Text variant="small" tone="secondary">
            Comissão = {pctLabel(d.pct)} da receita que a MotoFreela recebeu desta empresa. Nunca
            sobre o valor do serviço nem sobre o repasse ao entregador.
          </Text>
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  letter: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 10, borderRadius: 4 },
  metrics: { flexDirection: 'row', gap: 8 },
});
