import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  Card,
  FormError,
  ListGroup,
  ListItem,
  SectionLabel,
  Skeleton,
  Text,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { brl } from '../../src/work';
import { copyText, shareLink } from '../../src/page';
import {
  INDICA_SEEN_KEY,
  INVITE_HOST,
  inviteUrl,
  monthName,
  pctLabel,
  type Summary,
} from '../../src/indica';
import { goBack } from '../../src/nav';
import { ReferralClaimCard } from '../../src/ReferralClaimCard';

/** 09 · MotoFreela Indica: ganhos, código/link e acessos. */
export default function Indica() {
  useEffect(() => {
    void AsyncStorage.setItem(INDICA_SEEN_KEY, '1').catch(() => undefined);
  }, []);
  const [sum, setSum] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        // Cria o código no primeiro acesso.
        const c = await supabase.rpc('my_referral_code');
        if (c.error) setError(rpcMessage(c.error));
        const { data } = await supabase.rpc('my_referral_summary');
        setSum((data as unknown as Summary) ?? null);
      })();
    }, []),
  );

  const code = sum?.code?.code;
  const copy = async () => {
    if (!code) return;
    setCopied(await copyText(inviteUrl(code)));
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <AuthLayout
      onBack={() => goBack()}
      headerTitle="MotoFreela Indica"
      top={
        <View style={styles.rules}>
          <Button
            label="Regras"
            variant="ghost"
            size="sm"
            fullWidth={false}
            onPress={() => router.push('/indica/regulamento')}
          />
        </View>
      }
    >
      {!sum ? (
        <Skeleton height={260} rounded={22} />
      ) : (
        <>
          <Card tone="ink" padding={18}>
            <View style={styles.gap}>
              <Text variant="title2" color="#FFFFFF">
                Ganhe indicando{' '}
                <Text variant="title2" color={palette.lime}>
                  empresas.
                </Text>
              </Text>
              <Text variant="small" color="#BEC2BE">
                Receba {pctLabel(sum.rule.pct)} da receita elegível da MotoFreela gerada pelas
                empresas que você indicar, durante {sum.rule.months} meses.
              </Text>
              <View style={styles.monthBox}>
                <Text variant="caption" color="#BEC2BE">
                  Ganhos com indicações em {monthName(sum.month).toLowerCase()}
                </Text>
                <Text variant="title1" color={palette.lime}>
                  {brl(sum.month_amount)}
                </Text>
              </View>
              <View style={styles.stats}>
                {[
                  ['Acumulado', brl(sum.accumulated)],
                  ['Pendente', brl(sum.pending)],
                  ['Ativas', `${sum.active} de ${sum.total}`],
                ].map(([l, v]) => (
                  <View key={l} style={styles.stat}>
                    <Text variant="caption" color="#9AA09A">
                      {l}
                    </Text>
                    <Text variant="bodyStrong" color="#FFFFFF">
                      {v}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </Card>

          <ListGroup>
            <ListItem
              icon="Megaphone"
              title="Promoções ativas"
              subtitle="Boas-vindas, indique e ganhe, desafios e bônus"
              chevron
              onPress={() => router.push('/campanhas')}
            />
          </ListGroup>

          <ReferralClaimCard />

          <SectionLabel>Seu link de indicação</SectionLabel>
          <Card padding={16}>
            <View style={styles.gap}>
              <View style={styles.codeRow}>
                <Text variant="caption" tone="secondary">
                  Código
                </Text>
                <Text variant="title3" style={styles.mono}>
                  {code ?? '—'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copiar link de indicação"
                onPress={() => void copy()}
              >
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {INVITE_HOST}
                </Text>
                <Text variant="small" style={styles.bold} numberOfLines={1}>
                  /i/{code?.toLowerCase()}
                </Text>
              </Pressable>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button
                    label={copied ? 'Copiado' : 'Copiar'}
                    variant="secondary"
                    iconLeft={copied ? 'Check' : 'Copy'}
                    disabled={!code || !sum.code?.active}
                    onPress={() => void copy()}
                  />
                </View>
                <View style={styles.flex}>
                  <Button
                    label="Compartilhar"
                    iconLeft="Share2"
                    disabled={!code || !sum.code?.active}
                    onPress={() =>
                      code &&
                      void shareLink(
                        inviteUrl(code),
                        `Cadastre sua empresa na MotoFreela com o meu código ${code} e peça entregas com motoboys da cidade:`,
                      ).then((r) => r === 'copiado' && setCopied(true))
                    }
                  />
                </View>
              </View>
              {sum.code && !sum.code.active ? (
                <Text variant="small" tone="error">
                  Seu código está bloqueado. Fale com o suporte.
                </Text>
              ) : null}
            </View>
          </Card>

          <ListGroup>
            <ListItem
              icon="Building2"
              title="Minhas indicações"
              subtitle={`${sum.total} ${sum.total === 1 ? 'empresa' : 'empresas'} · ${sum.active} ${sum.active === 1 ? 'ativa' : 'ativas'}`}
              chevron
              onPress={() => router.push('/indica/indicacoes')}
            />
            <ListItem
              icon="ReceiptText"
              title="Extrato de comissões"
              subtitle="Também aparece em Ganhos"
              chevron
              onPress={() =>
                router.push({ pathname: '/(tabs)/ganhos', params: { filtro: 'indicacoes' } })
              }
            />
            <ListItem
              icon="Lightbulb"
              title="Como funciona"
              subtitle="4 passos"
              chevron
              onPress={() => router.push('/indica/como-funciona')}
            />
            <ListItem
              icon="ScrollText"
              title="Regulamento"
              subtitle={`Versão ${sum.rule.version}`}
              chevron
              onPress={() => router.push('/indica/regulamento')}
            />
          </ListGroup>
        </>
      )}
      <FormError message={error} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  rules: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: -8 },
  monthBox: { gap: 2, paddingTop: 4 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: '#1C211C', borderRadius: 14, padding: 10, gap: 2 },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mono: { letterSpacing: 1 },
  bold: { fontWeight: '700' },
});
