import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AuthLayout, Card, Icon, Text, useTheme } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { fullDate, pctLabel } from '../../src/indica';

type Rule = {
  version: string;
  pct: number;
  months: number;
  release_days: number;
  published_at: string;
};

/**
 * 13 · Regulamento do MotoFreela Indica, gerado a partir da versão vigente da regra.
 * Texto-base: deve passar por revisão jurídica antes de ativar pagamentos reais.
 */
export default function Regulamento() {
  const { colors } = useTheme();
  const [rule, setRule] = useState<Rule | null>(null);
  const [open, setOpen] = useState<number | null>(0);

  useEffect(() => {
    void supabase
      .from('referral_rule_versions')
      .select('version, pct, months, release_days, published_at')
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => data && setRule({ ...data, pct: Number(data.pct) }));
  }, []);

  const pct = pctLabel(rule?.pct ?? 0.2);
  const months = rule?.months ?? 12;
  const days = rule?.release_days ?? 7;
  const sections: [string, string][] = [
    [
      'Quem pode participar',
      'Entregadores parceiros com cadastro aprovado e ativo na MotoFreela. O código de indicação é pessoal e intransferível.',
    ],
    [
      'Empresas elegíveis',
      'Empresas novas, que nunca tiveram cadastro na MotoFreela, cadastradas pelo seu link ou com o seu código. Não vale indicar empresa própria, de sócio ou com o mesmo CNPJ, telefone ou endereço de um cadastro existente.',
    ],
    [
      'Cálculo da comissão',
      `${pct} da receita elegível: o valor que a MotoFreela efetivamente recebeu da empresa, já descontadas as taxas de processamento do pagamento. Não incide sobre o valor do serviço nem sobre o repasse ao entregador. Só contam pedidos entregues e pagos.`,
    ],
    [
      'Período de remuneração',
      `${months} meses contados a partir da primeira receita elegível da empresa. Período gratuito oferecido à empresa não conta como receita. O cadastro sozinho não gera comissão.`,
    ],
    [
      'Liberação e saque',
      `As comissões de cada mês ficam pendentes e são liberadas no saldo ${days} dias após o fim do mês. Depois de liberadas, podem ser sacadas como os demais ganhos.`,
    ],
    [
      'Estornos e ajustes',
      'Pedidos cancelados, reembolsados ou contestados depois do cálculo geram um ajuste negativo no mês seguinte.',
    ],
    [
      'Análise, fraude e alterações',
      'Indicações podem ficar em análise. Em caso de fraude, duplicidade ou abuso, a indicação é recusada, as comissões pendentes são canceladas e o código pode ser bloqueado. A MotoFreela pode alterar estas regras para novas indicações; indicações já feitas seguem a versão vigente na data do cadastro da empresa.',
    ],
  ];

  return (
    <AuthLayout
      onBack={() => router.back()}
      headerTitle="Regulamento"
      title="Regulamento do MotoFreela Indica"
    >
      <Text tone="secondary">
        Versão {rule?.version ?? '1.0'} · vigente desde{' '}
        {fullDate(rule?.published_at ?? '2026-12-01T12:00:00Z')}
      </Text>
      <Card padding={0}>
        {sections.map(([title, body], i) => {
          const isOpen = open === i;
          return (
            <View
              key={title}
              style={i ? [styles.sep, { borderTopColor: colors.border }] : undefined}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                onPress={() => setOpen(isOpen ? null : i)}
                style={styles.head}
              >
                <Text variant="caption" tone="secondary" style={styles.num}>
                  {String(i + 1).padStart(2, '0')}
                </Text>
                <Text variant="bodyStrong" style={styles.flex}>
                  {title}
                </Text>
                <Icon
                  name={isOpen ? 'ChevronUp' : 'ChevronDown'}
                  size={18}
                  color={colors.textSecondary}
                />
              </Pressable>
              {isOpen ? (
                <Text tone="secondary" style={styles.body}>
                  {body}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Card>
      <Text variant="small" tone="secondary">
        Dúvidas? Fale com o suporte pelo app.
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 56 },
  num: { width: 22 },
  body: { paddingHorizontal: 16, paddingBottom: 16, paddingLeft: 50 },
});
