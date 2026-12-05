import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  Card,
  EmptyState,
  Icon,
  ProgressRing,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { CampaignBanner } from '../../src/CampaignBanner';
import {
  progressText,
  progressValue,
  tierReward,
  tiersOf,
  useCampaigns,
} from '../../src/campaigns';
import { goBack } from '../../src/nav';

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Detalhe da campanha: metas com progresso, período e regulamento. */
export default function Campanha() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { list } = useCampaigns();
  const { colors } = useTheme();
  const c = list?.find((x) => x.id === id);

  if (list && !c)
    return (
      <AuthLayout onBack={() => goBack('/campanhas')} headerTitle="Promoção">
        <EmptyState
          icon="Megaphone"
          title="Promoção encerrada"
          description="Esta campanha não está mais no ar. Veja as promoções ativas."
          actionLabel="Ver promoções"
          onAction={() => router.replace('/campanhas')}
        />
      </AuthLayout>
    );

  const tiers = c ? tiersOf(c) : [];
  const countsDeliveries = c && c.kind !== 'indicacao' && c.kind !== 'bonus_entrega';
  return (
    <AuthLayout onBack={() => goBack('/campanhas')} headerTitle={c?.name ?? 'Promoção'}>
      {!c ? (
        <Skeleton height={160} rounded={20} />
      ) : (
        <>
          <CampaignBanner c={c} wide />
          {countsDeliveries ? (
            <Card padding={16}>
              <View style={styles.row}>
                <ProgressRing size={64} stroke={5} inset={8} progress={progressValue(c)}>
                  <Text variant="bodyStrong">{c.deliveries}</Text>
                </ProgressRing>
                <View style={styles.flex}>
                  <Text variant="caption" tone="secondary">
                    Suas entregas na campanha
                  </Text>
                  <Text variant="bodyStrong">{progressText(c)}</Text>
                  {c.window_end ? (
                    <Text variant="caption" tone="secondary">
                      Conta até {day(c.window_end)}
                    </Text>
                  ) : null}
                </View>
              </View>
            </Card>
          ) : (
            <Card padding={16}>
              <Text variant="bodyStrong">{progressText(c)}</Text>
            </Card>
          )}

          {tiers.length ? (
            <Card padding={0}>
              {tiers.map((t, i) => {
                const done = countsDeliveries && c.eligible && c.deliveries >= t.deliveries;
                return (
                  <View
                    key={i}
                    style={[
                      styles.tier,
                      i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    ]}
                  >
                    <View
                      style={[styles.badge, { backgroundColor: done ? palette.lime : colors.fill }]}
                    >
                      {done ? (
                        <Icon name="Check" size={16} color={palette.graphite} strokeWidth={2.4} />
                      ) : (
                        <Text variant="caption" style={styles.bold}>
                          {t.deliveries}
                        </Text>
                      )}
                    </View>
                    <View style={styles.flex}>
                      <Text variant="bodyStrong">
                        {c.kind === 'indicacao'
                          ? `Indicado com ${t.deliveries} entregas`
                          : `${t.deliveries} entregas`}
                      </Text>
                      <Text variant="small" tone="secondary">
                        {tierReward(c, t)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </Card>
          ) : null}

          {c.kind === 'indicacao' ? (
            <Button
              label="Pegar meu link de indicação"
              iconLeft="Gift"
              onPress={() => router.push('/indica')}
            />
          ) : null}

          <Text variant="caption" tone="secondary">
            Período: {day(c.starts_at)}
            {c.ends_at ? ` a ${day(c.ends_at)}` : ', sem data para acabar'}
          </Text>
          {c.rules ? (
            <Card padding={16}>
              <Text variant="caption" tone="secondary">
                Regulamento
              </Text>
              <Text variant="small">{c.rules}</Text>
            </Card>
          ) : null}
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
