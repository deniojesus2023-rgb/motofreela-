import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  FormError,
  ListGroup,
  ListItem,
  Money,
  Screen,
  Skeleton,
  Text,
  useTheme,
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
import { useCampaigns } from '../../src/campaigns';
import { ReferralClaimCard } from '../../src/ReferralClaimCard';
import { BackHeader, InkCard, LimeButton, SoftButton, SurfaceCard } from '../../src/Visual';
import { mono } from '../../src/Exec';

/** 48a/48b · MotoFreela Indica: ganhos, código/link e acessos. */
export default function Indica() {
  useEffect(() => {
    void AsyncStorage.setItem(INDICA_SEEN_KEY, '1').catch(() => undefined);
  }, []);
  const [sum, setSum] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { colors, scheme } = useTheme();
  const { list: campaigns } = useCampaigns();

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

  const share = () =>
    code &&
    void shareLink(
      inviteUrl(code),
      `Cadastre sua empresa na MotoFreela com o meu código ${code} e peça entregas com motoboys da cidade:`,
    ).then((r) => r === 'copiado' && setCopied(true));
  const off = !code || !sum?.code?.active;

  return (
    <Screen>
      <BackHeader
        title="MotoFreela Indica"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Regras"
            onPress={() => router.push('/indica/regulamento')}
            style={styles.rules}
          >
            <Text style={[styles.link, { color: colors.text }]}>Regras</Text>
          </Pressable>
        }
      />
      {!sum ? (
        <Skeleton height={280} rounded={26} />
      ) : (
        <>
          <InkCard>
            <Text style={styles.hero} accessibilityRole="header">
              Ganhe indicando{'\n'}
              <Text style={[styles.hero, { color: palette.lime }]}>empresas.</Text>
            </Text>
            <Text style={styles.heroText}>
              Receba {pctLabel(sum.rule.pct)} da receita elegível gerada pelas empresas que você
              indicar, por {sum.rule.months} meses.
            </Text>
            <View style={styles.divider} />
            <Text style={styles.inkLabel}>
              Ganhos com indicações em {monthName(sum.month).toLowerCase()}
            </Text>
            <Money value={sum.month_amount} size={34} color="#FFFFFF" testID="indica-mes" />
            <View style={styles.stats}>
              {[
                ['Acumulado', brl(sum.accumulated)],
                ['Pendente', brl(sum.pending)],
                ['Ativas', `${sum.active} de ${sum.total}`],
              ].map(([l, v]) => (
                <View
                  key={l}
                  style={[
                    styles.stat,
                    { backgroundColor: scheme === 'dark' ? '#232923' : '#1F241F' },
                  ]}
                >
                  <Text style={styles.statLabel}>{l}</Text>
                  <Text style={styles.statValue} numberOfLines={1}>
                    {v}
                  </Text>
                </View>
              ))}
            </View>
          </InkCard>

          <SurfaceCard style={styles.codeCard}>
            <View style={styles.codeRow}>
              <View>
                <Text variant="caption" tone="secondary">
                  Seu código
                </Text>
                <Text style={[styles.code, { color: colors.text, fontFamily: mono }]}>
                  {code ?? '—'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copiar link de indicação"
                onPress={() => void copy()}
                style={styles.flex}
              >
                <Text variant="caption" tone="secondary" numberOfLines={1} align="right">
                  {INVITE_HOST}/i/{code?.toLowerCase()}
                </Text>
              </Pressable>
            </View>
            <View style={styles.row}>
              <SoftButton
                label={copied ? 'Copiado' : 'Copiar'}
                icon={copied ? 'Check' : 'Copy'}
                onPress={() => void copy()}
                style={styles.flex}
              />
              <LimeButton
                label="Compartilhar"
                icon="Share"
                disabled={off}
                onPress={share}
                style={styles.flex}
              />
            </View>
            {sum.code && !sum.code.active ? (
              <Text variant="small" tone="error">
                Seu código está bloqueado. Fale com o suporte.
              </Text>
            ) : null}
          </SurfaceCard>

          <ReferralClaimCard />

          <ListGroup>
            <ListItem
              icon="Megaphone"
              title="Promoções ativas"
              subtitle="Boas-vindas, desafios e bônus"
              right={
                campaigns?.length ? (
                  <View style={styles.count}>
                    <Text style={styles.countText}>{campaigns.length}</Text>
                  </View>
                ) : undefined
              }
              chevron={!campaigns?.length}
              onPress={() => router.push('/campanhas')}
            />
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  rules: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  link: { fontSize: 14, fontWeight: '700' },
  hero: { fontSize: 26, fontWeight: '700', letterSpacing: -0.9, color: '#FFFFFF', lineHeight: 30 },
  heroText: { color: '#BEC2BE', fontSize: 13, lineHeight: 19, marginTop: 10 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginVertical: 14 },
  inkLabel: { color: '#BEC2BE', fontSize: 12, marginBottom: 2 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stat: { flex: 1, borderRadius: 14, padding: 10, gap: 2 },
  statLabel: { color: '#9AA09A', fontSize: 11 },
  statValue: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  codeCard: { gap: 14 },
  codeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  code: { fontSize: 18, fontWeight: '700', letterSpacing: 2, marginTop: 2 },
  count: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  countText: { fontSize: 12, fontWeight: '700', color: palette.graphite },
});
