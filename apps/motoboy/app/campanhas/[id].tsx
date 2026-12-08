import { Image, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { palette } from '@motofreela/ui';
import {
  EmptyState,
  Icon,
  ProgressRing,
  Screen,
  SectionTitle,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { BackHeader, LimeButton, SurfaceCard, Tag, Tile } from '../../src/Visual';
import { ReferralClaimCard } from '../../src/ReferralClaimCard';
import { RoundPanel } from '../../src/Activation';
import {
  BONUS_REASON,
  bonusWhen,
  campaignImage,
  brl,
  progressText,
  progressValue,
  roundEnd,
  roundProgress,
  rewardStatusText,
  rewardTitle,
  tierReward,
  tiersOf,
  useCampaigns,
} from '../../src/campaigns';

const INK = '#3B463C';
const INK_SUB = '#687269';

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** 48e · Detalhe da campanha: progresso, metas, prêmios e regulamento. */
export default function Campanha() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { list, reload } = useCampaigns();
  const { colors } = useTheme();
  const c = list?.find((x) => x.id === id);

  if (list && !c)
    return (
      <Screen>
        <BackHeader title="Promoção" />
        <EmptyState
          icon="Megaphone"
          title="Promoção encerrada"
          description="Esta campanha não está mais no ar. Veja as promoções ativas."
          actionLabel="Ver promoções"
          onAction={() => router.replace('/campanhas')}
        />
      </Screen>
    );

  const tiers = c && !c.round ? tiersOf(c) : [];
  const next = c
    ? (tiers.find((t) => c.deliveries < t.deliveries) ?? tiers[tiers.length - 1])
    : null;
  const countsDeliveries = c && c.kind !== 'indicacao' && c.kind !== 'bonus_entrega';
  return (
    <Screen>
      <BackHeader title={c?.name ?? 'Promoção'} />
      {!c ? (
        <Skeleton height={160} rounded={24} />
      ) : (
        <>
          {campaignImage(c.banner_image) ? (
            <Image
              source={{ uri: campaignImage(c.banner_image)! }}
              style={styles.banner}
              resizeMode="cover"
              accessibilityLabel={c.banner_title}
              testID="promocao-banner"
            />
          ) : null}
          <View style={styles.intro}>
            <Text style={[styles.introTitle, { color: colors.text }]}>{c.banner_title}</Text>
            {c.banner_text ? (
              <Text variant="small" tone="secondary">
                {c.banner_text}
              </Text>
            ) : null}
          </View>
          {c.round ? (
            <View style={styles.roundCard} testID="promocao-rodada">
              <View style={styles.row}>
                <ProgressRing
                  size={84}
                  stroke={7}
                  inset={9}
                  progress={c.round.done ? 1 : roundProgress(c).value}
                >
                  <View style={styles.ringText}>
                    <Text style={[styles.ringNum, { color: INK }]}>
                      {c.round.metric === 'ganhos'
                        ? Math.floor(Math.min(c.round.progress, c.round.goal))
                        : Math.min(c.round.progress, c.round.goal)}
                    </Text>
                    <Text variant="caption" style={{ color: INK_SUB }}>
                      de {c.round.metric === 'ganhos' ? brl(c.round.goal) : c.round.goal}
                    </Text>
                  </View>
                </ProgressRing>
                <View style={styles.flex}>
                  <Text variant="caption" style={{ color: INK_SUB }}>
                    {c.round.repeat ? 'Meta de hoje' : 'Sua meta'}
                    {c.round.opt_in ? ' · conta depois de ativar' : ''}
                  </Text>
                  <Text style={[styles.big, { color: INK }]}>
                    {c.round.metric === 'ganhos'
                      ? `${brl(c.round.goal)} em ganhos`
                      : `${c.round.goal} entregas`}{' '}
                    = {c.config.prize?.trim() || brl(c.config.amount ?? 0)}
                  </Text>
                  <Text variant="caption" style={{ color: INK_SUB }}>
                    Vale até {roundEnd(c.round)}
                  </Text>
                </View>
              </View>
              <RoundPanel c={c} onChanged={() => void reload()} />
            </View>
          ) : countsDeliveries ? (
            <SurfaceCard>
              <View style={styles.row}>
                <ProgressRing size={84} stroke={7} inset={9} progress={progressValue(c)}>
                  <View style={styles.ringText}>
                    <Text style={[styles.ringNum, { color: colors.text }]}>{c.deliveries}</Text>
                    {next ? (
                      <Text variant="caption" tone="secondary">
                        de {next.deliveries}
                      </Text>
                    ) : null}
                  </View>
                </ProgressRing>
                <View style={styles.flex}>
                  <Text variant="caption" tone="secondary">
                    Suas entregas na campanha
                  </Text>
                  <Text style={[styles.big, { color: colors.text }]}>{progressText(c)}</Text>
                  {c.window_end ? (
                    <Text variant="caption" tone="secondary">
                      Conta até {day(c.window_end)}
                    </Text>
                  ) : null}
                </View>
              </View>
            </SurfaceCard>
          ) : c.kind === 'bonus_entrega' ? (
            <SurfaceCard>
              <View style={styles.bonusHead}>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: c.bonus_now ? palette.lime : colors.fill },
                  ]}
                >
                  <Icon
                    name={c.bonus_now === 'chuva' ? 'CloudRain' : c.bonus_now ? 'Zap' : 'Clock'}
                    size={18}
                    color={c.bonus_now ? palette.graphite : colors.text}
                  />
                </View>
                <View style={styles.flex}>
                  <Text variant="bodyStrong">
                    {c.bonus_now
                      ? `Valendo agora: ${BONUS_REASON[c.bonus_now]}`
                      : 'Fora do horário do bônus agora'}
                  </Text>
                  <Text variant="small" tone="secondary">
                    + {brl(c.config.amount ?? 0)} por entrega concluída, direto na carteira
                  </Text>
                </View>
              </View>
              <View style={styles.bonusStats}>
                <View style={styles.flex}>
                  <Text variant="caption" tone="secondary">
                    Nesta semana
                  </Text>
                  <Text variant="title3">
                    {brl(c.week_earned ?? 0)}
                    {c.config.weekly_cap ? (
                      <Text variant="small" tone="secondary">
                        {' '}
                        de {brl(c.config.weekly_cap)}
                      </Text>
                    ) : null}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text variant="caption" tone="secondary">
                    Entregas com bônus
                  </Text>
                  <Text variant="title3">{c.deliveries}</Text>
                </View>
              </View>
              <Text variant="caption" tone="secondary">
                {bonusWhen(c)}
              </Text>
            </SurfaceCard>
          ) : (
            <SurfaceCard>
              <Text variant="bodyStrong">{progressText(c)}</Text>
            </SurfaceCard>
          )}

          {tiers.length ? (
            <>
              <SectionTitle>Metas</SectionTitle>
              <SurfaceCard style={styles.list}>
                {tiers.map((t, i) => {
                  const done = countsDeliveries && c.eligible && c.deliveries >= t.deliveries;
                  const paid = c.rewards.some(
                    (r) => r.tier === i && (r.status === 'pago' || r.status === 'entregue'),
                  );
                  const left = t.deliveries - c.deliveries;
                  return (
                    <View
                      key={i}
                      style={[
                        styles.tier,
                        i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      ]}
                    >
                      <Tile
                        icon={done ? 'Check' : i === tiers.length - 1 ? 'Trophy' : 'Zap'}
                        tone={done ? 'limeSoft' : 'soft'}
                      />
                      <View style={styles.flex}>
                        <Text style={[styles.tierTitle, { color: colors.text }]}>
                          {c.kind === 'indicacao'
                            ? `Indicado com ${t.deliveries} entregas`
                            : `${t.deliveries} entregas`}
                        </Text>
                        <Text variant="caption" tone="secondary">
                          {[
                            tierReward(c, t),
                            countsDeliveries && c.eligible
                              ? done
                                ? 'conquistado'
                                : `faltam ${left}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                      {paid ? <Tag label="Pago" tone="success" /> : null}
                    </View>
                  );
                })}
              </SurfaceCard>
            </>
          ) : null}

          {c.rewards.length ? (
            <SurfaceCard style={styles.list}>
              <Text variant="caption" tone="secondary" style={styles.head}>
                Seus prêmios
              </Text>
              {c.rewards.map((r, i) => (
                <View
                  key={i}
                  style={[styles.tier, { borderTopWidth: 1, borderTopColor: colors.border }]}
                >
                  <Icon
                    name={r.kind === 'pix' ? 'Wallet' : 'Gift'}
                    size={20}
                    color={r.status === 'cancelado' ? colors.textSecondary : colors.text}
                  />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{rewardTitle(r)}</Text>
                    <Text variant="small" tone={r.status === 'cancelado' ? 'error' : 'secondary'}>
                      {rewardStatusText(r)}
                    </Text>
                  </View>
                </View>
              ))}
            </SurfaceCard>
          ) : null}

          {c.kind === 'indicacao' && c.referred_by ? (
            <SurfaceCard>
              <Text variant="caption" tone="secondary">
                Você foi indicado por
              </Text>
              <Text variant="bodyStrong">{c.referred_by.name}</Text>
              <Text variant="small" tone="secondary">
                Suas entregas que contam: {c.referred_by.deliveries}
              </Text>
            </SurfaceCard>
          ) : null}

          {c.kind === 'indicacao' ? <ReferralClaimCard onClaimed={() => void reload()} /> : null}

          {c.kind === 'indicacao' && c.referrals?.length ? (
            <SurfaceCard style={styles.list}>
              <Text variant="caption" tone="secondary" style={styles.head}>
                Motoboys que você indicou
              </Text>
              {c.referrals.map((r, i) => (
                <View
                  key={i}
                  style={[styles.tier, { borderTopWidth: 1, borderTopColor: colors.border }]}
                >
                  <Icon name="User" size={20} color={colors.text} />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{r.name}</Text>
                    <Text variant="small" tone="secondary">
                      {r.deliveries} {r.deliveries === 1 ? 'entrega' : 'entregas'} desde{' '}
                      {day(r.since)}
                    </Text>
                  </View>
                </View>
              ))}
            </SurfaceCard>
          ) : null}

          {c.kind === 'indicacao' ? (
            <LimeButton
              label="Pegar meu link de indicação"
              icon="Gift"
              onPress={() => router.push('/indica')}
            />
          ) : null}

          <Text variant="caption" tone="secondary">
            Período: {day(c.starts_at)}
            {c.ends_at ? ` a ${day(c.ends_at)}` : ', sem data para acabar'}
          </Text>
          {c.rules ? (
            <>
              <SectionTitle>Regulamento</SectionTitle>
              <SurfaceCard>
                <Text variant="small" tone="secondary" style={styles.rules}>
                  {c.rules}
                </Text>
              </SurfaceCard>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  banner: { width: '100%', aspectRatio: 2.5, borderRadius: 20 },
  roundCard: { backgroundColor: '#F5F7F3', borderRadius: 24, padding: 16, gap: 14 },
  intro: { gap: 4 },
  introTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.6 },
  list: { padding: 0, overflow: 'hidden' },
  ringText: { alignItems: 'center' },
  ringNum: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6, lineHeight: 26 },
  big: { fontSize: 17, fontWeight: '700', letterSpacing: -0.4, marginVertical: 2 },
  tierTitle: { fontSize: 14, fontWeight: '600' },
  rules: { lineHeight: 20 },
  bold: { fontWeight: '700' },
  bonusHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bonusStats: { flexDirection: 'row', gap: 12, marginVertical: 12 },
  head: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 },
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
