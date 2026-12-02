import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fontFamily } from '@motofreela/ui';
import { AuthLayout, Button, Icon, Skeleton, Text, type IconName } from '@motofreela/ui/native';
import { goBack } from '../../src/nav';
import { nextPrizeProgress, pts, ptsMoney, useLedger, useMyRewards } from '../../src/rewards';
import { LedgerItem } from '../../src/RewardsUI';
import {
  CouponTicket,
  RCard,
  RLabel,
  RPill,
  RW,
  Strong,
  SymbolRing,
  useToast,
} from '../../src/RewardsKit';

interface MissionLite {
  completed_at: string | null;
}

/** 27a · Central de recompensas: anel com saldo e próxima meta, atalhos 3×2, 1º cupom e histórico. */
export default function Central() {
  const { client } = useAuth();
  const { data, error, reload } = useMyRewards();
  const ledger = useLedger(3);
  const toast = useToast();
  const [missions, setMissions] = useState<{ done: number; total: number } | null>(null);
  const [refPts, setRefPts] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      void client.rpc('my_missions').then(({ data: d }) => {
        const list = (d as unknown as MissionLite[]) ?? [];
        setMissions({ done: list.filter((m) => m.completed_at).length, total: list.length });
      });
      void client
        .rpc('my_customer_referral')
        .then(({ data: d }) =>
          setRefPts((d as unknown as { points: number } | null)?.points ?? null),
        );
    }, [client]),
  );

  if (error && !data) {
    return (
      <AuthLayout onBack={() => goBack()} headerTitle="MotoFreela Rewards">
        <RCard style={styles.errorCard}>
          <Text variant="bodyStrong">Não foi possível carregar seus pontos.</Text>
          <Button
            label="Tentar de novo"
            variant="outline"
            size="sm"
            onPress={() => void reload()}
          />
        </RCard>
      </AuthLayout>
    );
  }

  const next = data ? nextPrizeProgress(data) : null;
  const SHORTCUTS: {
    t: string;
    icon: IconName;
    go: string;
    badge?: string | null;
    lime?: boolean;
  }[] = [
    { t: 'Catálogo', icon: 'Gift', lime: true, go: '/rewards/catalogo' },
    {
      t: 'Missões',
      icon: 'Target',
      go: '/rewards/missoes',
      badge: missions && missions.done ? `${missions.done}/${missions.total}` : null,
    },
    { t: 'Níveis', icon: 'Crown', go: '/rewards/niveis' },
    {
      t: 'Indique',
      icon: 'Users',
      go: '/rewards/indique',
      badge: refPts ? `+${pts(refPts)}` : null,
    },
    { t: 'Extrato', icon: 'ReceiptText', go: '/rewards/extrato' },
    {
      t: 'Benefícios',
      icon: 'Ticket',
      go: '/rewards/beneficios',
      badge: data?.coupons.length ? String(data.coupons.length) : null,
    },
  ];
  const first = data?.coupons[0];

  return (
    <AuthLayout onBack={() => goBack()} headerTitle="MotoFreela Rewards">
      {!data || !next ? (
        <RCard style={styles.hero}>
          <Skeleton width={132} height={132} rounded={66} />
          <Skeleton width={140} height={14} />
          <Skeleton width={110} height={30} />
        </RCard>
      ) : (
        <RCard>
          <View style={styles.hero}>
            <SymbolRing
              size={132}
              stroke={7}
              inset={18}
              progress={data.balance > 0 ? next.ring : 0}
            />
            <View style={styles.heroText}>
              <Text style={styles.caps} color={RW.muted}>
                Seu saldo · {data.tier.name}
              </Text>
              <Text style={styles.big} color={RW.ink}>
                {pts(data.balance)}{' '}
                <Text style={styles.bigUnit} color={RW.muted}>
                  pts
                </Text>
              </Text>
              <Text style={styles.meta} color={RW.muted}>
                {next.can || !next.name ? (
                  next.text
                ) : (
                  <>
                    Faltam <Strong>{pts(next.missing)} pts</Strong> para {next.name}
                  </>
                )}
              </Text>
            </View>
          </View>
          <View style={styles.foot}>
            {(
              [
                ['Pendentes', `${pts(data.pending)} pts`],
                ['Valem', ptsMoney(data.balance, Number(data.rule.cents_per_point))],
                ['Nível', data.tier.name],
              ] as const
            ).map(([k, v], i) => (
              <View key={k} style={[styles.footCol, i > 0 && styles.footDivider]}>
                <Text style={styles.footLabel} color={RW.muted}>
                  {k}
                </Text>
                <Text style={styles.footValue} color={RW.ink}>
                  {v}
                </Text>
              </View>
            ))}
          </View>
        </RCard>
      )}

      <View style={styles.grid}>
        {SHORTCUTS.map((s) => (
          <Pressable
            key={s.t}
            accessibilityRole="button"
            accessibilityLabel={s.badge ? `${s.t}, ${s.badge}` : s.t}
            onPress={() => router.push(s.go as never)}
            style={styles.shortcut}
          >
            <View style={[styles.scIcon, { backgroundColor: s.lime ? RW.lime : RW.fill }]}>
              <Icon name={s.icon} size={17} color={RW.ink} />
            </View>
            <Text style={styles.scText} color={RW.ink}>
              {s.t}
            </Text>
            {s.badge ? (
              <View style={styles.scBadge}>
                <RPill label={s.badge} />
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>

      {first ? (
        <>
          <RLabel
            right={
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/rewards/beneficios')}
              >
                <Text variant="small" style={styles.semi}>
                  Ver todos
                </Text>
              </Pressable>
            }
          >
            Benefícios disponíveis
          </RLabel>
          <CouponTicket coupon={first} onCopied={() => toast.show('Código copiado')} />
        </>
      ) : null}

      <RLabel
        right={
          <Pressable accessibilityRole="button" onPress={() => router.push('/rewards/extrato')}>
            <Text variant="small" style={styles.semi}>
              Ver extrato
            </Text>
          </Pressable>
        }
      >
        Histórico
      </RLabel>
      <RCard style={styles.list}>
        {!ledger ? (
          <View style={styles.pad}>
            <Skeleton height={56} rounded={12} />
          </View>
        ) : ledger.length ? (
          ledger.map((l, i) => <LedgerItem key={l.id} row={l} first={i === 0} />)
        ) : (
          <View style={styles.pad}>
            <Text variant="small" color={RW.muted}>
              Seus pontos aparecem aqui. Peça no Food para começar.
            </Text>
          </View>
        )}
      </RCard>
      {toast.el}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  semi: { fontWeight: '600' },
  errorCard: { padding: 18, gap: 12, alignItems: 'flex-start' },
  hero: { alignItems: 'center', gap: 14, paddingTop: 22, paddingHorizontal: 18, paddingBottom: 18 },
  heroText: { alignItems: 'center', gap: 4 },
  caps: { fontSize: 11, fontWeight: '600', letterSpacing: 0.66, textTransform: 'uppercase' },
  big: {
    fontFamily: fontFamily.display,
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1.2,
    lineHeight: 38,
  },
  bigUnit: { fontSize: 16, fontWeight: '600', letterSpacing: 0 },
  meta: { fontSize: 13, textAlign: 'center' },
  foot: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: RW.line },
  footCol: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12 },
  footDivider: { borderLeftWidth: 1, borderLeftColor: RW.line },
  footLabel: { fontSize: 11 },
  footValue: { fontSize: 14, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shortcut: {
    flexBasis: '31%',
    flexGrow: 1,
    height: 80,
    borderRadius: 18,
    backgroundColor: RW.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  scIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scText: { fontSize: 13, fontWeight: '600' },
  scBadge: { position: 'absolute', top: 8, right: 8 },
  list: { paddingHorizontal: 14 },
  pad: { paddingVertical: 14 },
});
