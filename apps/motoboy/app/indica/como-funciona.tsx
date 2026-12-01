import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { palette } from '@motofreela/ui';
import { AuthLayout, Card, Icon, Text, useTheme } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { brl } from '../../src/work';
import { pctLabel } from '../../src/indica';

/** 12 · Como funciona: 4 passos, exemplo ilustrativo e aviso de ganhos não garantidos. */
export default function ComoFunciona() {
  const { colors } = useTheme();
  const [rule, setRule] = useState<{ pct: number; months: number }>({ pct: 0.2, months: 12 });
  useEffect(() => {
    void supabase
      .from('referral_rule_versions')
      .select('pct, months')
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => data && setRule({ pct: Number(data.pct), months: data.months }));
  }, []);
  const steps = [
    ['Compartilhe seu link', 'Envie para donos de comércios que precisam de entregas.'],
    [
      'A empresa se cadastra',
      'Pelo seu link ou com o seu código. Ela precisa ser nova na MotoFreela.',
    ],
    ['A empresa usa a MotoFreela', 'Os pedidos geram receita elegível para a plataforma.'],
    [
      'Você recebe sua comissão',
      `${pctLabel(rule.pct)} dessa receita, por ${rule.months} meses, direto no seu saldo.`,
    ],
  ];
  const example = 200;
  return (
    <AuthLayout
      onBack={() => router.back()}
      headerTitle="Como funciona"
      title="Quatro passos, sem complicação"
    >
      <View style={styles.steps}>
        {steps.map(([t, d], i) => (
          <View key={t} style={styles.step}>
            <View style={styles.num}>
              <Text variant="bodyStrong" color={palette.lime}>
                {String(i + 1).padStart(2, '0')}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{t}</Text>
              <Text variant="small" tone="secondary">
                {d}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <Card padding={16}>
        <View style={styles.gap}>
          <Text variant="caption" tone="secondary">
            Exemplo ilustrativo
          </Text>
          <View style={styles.between}>
            <Text tone="secondary">Receita elegível da empresa</Text>
            <Text variant="bodyStrong">{brl(example)}</Text>
          </View>
          <View style={styles.between}>
            <Text tone="secondary">Sua comissão ({pctLabel(rule.pct)})</Text>
            <Text variant="title3">{brl(example * rule.pct)}</Text>
          </View>
        </View>
      </Card>
      <View style={[styles.note, { backgroundColor: colors.fill }]}>
        <Icon name="Info" size={18} color={colors.textSecondary} />
        <Text variant="small" tone="secondary" style={styles.flex}>
          Só o cadastro não gera comissão. Os ganhos dependem do uso real da empresa e não são
          garantidos.
        </Text>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 10 },
  steps: { gap: 16 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, alignItems: 'center' },
});
