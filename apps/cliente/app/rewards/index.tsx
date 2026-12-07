import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fontFamily } from '@motofreela/ui';
import { AuthLayout, Button, Icon, Skeleton, Text, type IconName } from '@motofreela/ui/native';
import { goBack } from '../../src/nav';
import { nextPrizeProgress, pts, ptsMoney, useLedger, useMyRewards } from '../../src/rewards';
import { LedgerItem } from '../../src/RewardsUI';
import { CouponTicket, RCard, RLabel, RPill, RW, Strong, useToast } from '../../src/RewardsKit';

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
    <AuthLayout onBack={() => goBack()} headerTitle="Rewards">
      {!data || !next ? (
        <View style={styles.level}>
          <Skeleton width={140} height={14} />
          <Skeleton width={160} height={36} />
          <Skeleton height={8} />
        </View>
      ) : (
        <View style={styles.level}>
          <View style={styles.levelHead}>
            <Text style={styles.levelCaps}>Nível {data.tier.name}</Text>
            <Text style={styles.levelRight}>{pts(data.pending)} pts pendentes</Text>
          </View>
          <Text style={styles.big} color={RW.ink}>
            {pts(data.balance)}{' '}
            <Text style={styles.bigUnit} color={RW.muted}>
              pontos
            </Text>
          </Text>
          <View style={styles.track}>
            <View style={[styles.fillBar, { width: `${Math.round(next.ring * 100)}%` }]} />
          </View>
          <Text style={styles.meta} color={RW.muted}>
            {next.can || !next.name ? (
              next.text
            ) : (
              <>
                Faltam <Strong>{pts(next.missing)} pts</Strong> para {next.name}
              </>
            )}
            {` · valem ${ptsMoney(data.balance, Number(data.rule.cents_per_point))}`}
          </Text>
        </View>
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
  level: { backgroundColor: RW.fill, borderRadius: 20, padding: 18, gap: 10 },
  levelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  levelCaps: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: '#8DB600',
  },
  levelRight: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: RW.muted,
  },
  track: { height: 6, borderRadius: 99, backgroundColor: RW.line, overflow: 'hidden' },
  fillBar: { height: 6, borderRadius: 99, backgroundColor: '#CBFA38' },
  big: {
    fontFamily: fontFamily.display,
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1.2,
    lineHeight: 38,
  },
  bigUnit: { fontSize: 16, fontWeight: '600', letterSpacing: 0 },
  meta: { fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shortcut: {
    flexBasis: '31%',
    flexGrow: 1,
    height: 80,
    borderRadius: 18,
    backgroundColor: RW.fill,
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
