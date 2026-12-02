import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { AuthLayout, Icon, ProgressRing, Skeleton, Text } from '@motofreela/ui/native';
import { bagStore } from '../../src/food';
import { FoodPhoto } from '../../src/FoodUI';
import {
  multLabel,
  pts,
  splitBenefit,
  useLedger,
  useMyRewards,
  useRedemptions,
  type RewardCoupon,
  type Redemption,
} from '../../src/rewards';
import { goBack } from '../../src/nav';
import {
  CouponTicket,
  RCard,
  RLabel,
  RPill,
  RSummary,
  RW,
  Strong,
  useToast,
} from '../../src/RewardsKit';

type Tab = 'cupons' | 'resgatados' | 'exclusivos';

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const STATUS: Record<Redemption['status'], string> = {
  ativo: 'Ativo',
  usado: 'Usado',
  expirado: 'Expirado',
  cancelado: 'Cancelado',
};

const dateBR = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));

/** Leva para o Food com o cupom/prêmio já na sacola. */
function goFood(slug?: string | null) {
  const b = bagStore.get();
  if (slug) router.push(`/food/${slug}`);
  else if (b.lines.length) router.push('/food/sacola');
  else router.push('/(tabs)/food');
}

interface TierLite {
  name: string;
  min_points_12m: number;
  multiplier: number;
  benefits: string[];
}

/** 27d · Meus benefícios: anel com o multiplicador, cupons em ticket, resgatados, exclusivos e "Desbloqueie mais". */
export default function Beneficios() {
  const { aba } = useLocalSearchParams<{ aba?: string }>();
  const { client } = useAuth();
  const { data } = useMyRewards();
  const { rows } = useRedemptions();
  const ledger = useLedger(300);
  const toast = useToast();
  const [tiers, setTiers] = useState<TierLite[]>([]);
  const [tab, setTab] = useState<Tab>(
    aba === 'resgatados' ? 'resgatados' : aba === 'exclusivos' ? 'exclusivos' : 'cupons',
  );

  useEffect(() => {
    void client
      .from('reward_tiers')
      .select('name, min_points_12m, multiplier, benefits')
      .order('min_points_12m')
      .then(({ data: d }) => setTiers((d as unknown as TierLite[]) ?? []));
  }, [client]);

  const monthPts = useMemo(() => {
    const key = (d: Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d).slice(0, 7);
    const now = key(new Date());
    return (ledger ?? [])
      .filter(
        (l) =>
          l.source === 'pedido_food' &&
          (l.kind === 'recebido' || (l.kind === 'pendente' && l.amount > 0)) &&
          key(new Date(l.created_at)) === now,
      )
      .reduce((s, l) => s + l.amount, 0);
  }, [ledger]);

  const month =
    Number(
      new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'America/Sao_Paulo' }).format(
        new Date(),
      ),
    ) - 1;
  const coupons = (data?.coupons ?? []).filter((c) => !c.exclusive);
  const exclusive = (data?.coupons ?? []).filter((c) => c.exclusive);
  const next = data?.next_tier ?? null;
  const nextTier = tiers.find((t) => t.name === next?.name);
  const frac =
    data && next
      ? Math.max(
          0,
          Math.min(
            1,
            (data.points_12m - data.tier.min_points_12m) /
              Math.max(1, next.min_points_12m - data.tier.min_points_12m),
          ),
        )
      : 1;
  const unlock = nextTier
    ? splitBenefit(nextTier.benefits[1] ?? nextTier.benefits[0] ?? '').title
    : null;

  const use = (c: RewardCoupon) => {
    bagStore.set({ coupon: c.code, redemption: null });
    goFood();
  };

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Meus benefícios">
      {!data ? (
        <Skeleton height={96} rounded={22} />
      ) : (
        <RSummary
          ring={
            <ProgressRing size={64} stroke={5} inset={10} progress={frac} centerBg={RW.lime}>
              <Text style={styles.mult} color={RW.ink}>
                {multLabel(data.tier.multiplier)}
              </Text>
            </ProgressRing>
          }
          label={`Pontos no Food em ${MONTHS[month]}`}
          title={`${pts(monthPts)} pts`}
          line={
            next ? (
              <>
                No {next.name} você ganharia <Strong>{multLabel(next.multiplier)}</Strong>
              </>
            ) : undefined
          }
        />
      )}

      <View style={styles.tabs} accessibilityRole="tablist">
        {(
          [
            ['cupons', `Cupons ${coupons.length}`],
            ['resgatados', `Resgatados ${(rows ?? []).length}`],
            ['exclusivos', 'Exclusivos'],
          ] as const
        ).map(([k, t]) => (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === k }}
            onPress={() => setTab(k)}
            style={[styles.tab, tab === k && styles.tabOn]}
          >
            <Text style={styles.tabText} color={tab === k ? RW.ink : '#5E625E'}>
              {t}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'cupons' ? (
        <>
          <RLabel>Disponíveis</RLabel>
          {!data ? (
            <Skeleton height={96} rounded={20} />
          ) : coupons.length ? (
            coupons.map((c) => (
              <CouponTicket
                key={c.code}
                coupon={c}
                onCopied={() => toast.show('Código copiado')}
                onUse={() => use(c)}
              />
            ))
          ) : (
            <Empty text="Nenhum cupom agora. Resgate prêmios no Catálogo para vê-los aqui." />
          )}
        </>
      ) : tab === 'exclusivos' ? (
        <>
          <RLabel>{`Só para o nível ${data?.tier.name ?? ''}`}</RLabel>
          {exclusive.length ? (
            exclusive.map((c) => (
              <CouponTicket
                key={c.code}
                coupon={c}
                onCopied={() => toast.show('Código copiado')}
                onUse={() => use(c)}
              />
            ))
          ) : (
            <Empty text="Nenhuma oferta exclusiva do seu nível agora. Elas aparecem aqui quando os restaurantes lançarem." />
          )}
        </>
      ) : !rows ? (
        <Skeleton height={80} rounded={20} />
      ) : !rows.length ? (
        <Empty
          text="Nada resgatado ainda. Troque seus pontos por um prêmio no Catálogo."
          action={{ label: 'Ver catálogo', go: '/rewards/catalogo' }}
        />
      ) : (
        <RCard>
          {rows.map((r, i) => {
            const usable = r.status === 'ativo' && r.benefit?.type;
            return (
              <View key={r.id} style={[styles.red, i > 0 && styles.line]}>
                <FoodPhoto path={r.photo_path} style={styles.redPhoto} radius={12} icon="Image" />
                <View style={styles.redText}>
                  <Text style={styles.redTitle} color={RW.ink} numberOfLines={2}>
                    {r.name}
                  </Text>
                  <Text style={styles.small} color={RW.muted}>
                    {r.code} ·{' '}
                    {r.status === 'usado' && r.used_at
                      ? `usado em ${dateBR(r.used_at)}`
                      : r.status === 'ativo'
                        ? `válido até ${dateBR(r.expires_at)}`
                        : `venceu em ${dateBR(r.expires_at)}`}
                  </Text>
                </View>
                {usable ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Usar ${r.name}`}
                    onPress={() => {
                      bagStore.set({
                        redemption: { id: r.id, name: r.name, code: r.code },
                        coupon: '',
                      });
                      goFood(r.benefit?.type === 'item' ? r.restaurant_slug : null);
                    }}
                    style={styles.use}
                  >
                    <Text style={styles.useText} color="#FFFFFF">
                      Usar
                    </Text>
                  </Pressable>
                ) : (
                  <RPill label={STATUS[r.status]} />
                )}
              </View>
            );
          })}
        </RCard>
      )}

      {data ? (
        <>
          <RLabel>Desbloqueie mais</RLabel>
          <RCard>
            {next && unlock ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/rewards/niveis')}
                style={styles.more}
              >
                <View style={styles.moreIcon}>
                  <Icon name="Lock" size={17} color={RW.muted} />
                </View>
                <View style={styles.moreText}>
                  <Text style={styles.moreTitle} color={RW.ink}>
                    {unlock}
                  </Text>
                  <Text style={styles.small} color={RW.muted}>
                    Liberado no nível {next.name}
                  </Text>
                </View>
                <Icon name="ChevronRight" size={17} color="#B4B8B3" />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/rewards/catalogo')}
              style={[styles.more, next && unlock ? styles.line : null]}
            >
              <View style={styles.moreIcon}>
                <Icon name="Gift" size={17} color={RW.ink} />
              </View>
              <View style={styles.moreText}>
                <Text style={styles.moreTitle} color={RW.ink}>
                  Troque pontos no Catálogo
                </Text>
                <Text style={styles.small} color={RW.muted}>
                  {data.min_prize_cost
                    ? `Prêmios a partir de ${pts(data.min_prize_cost)} pts`
                    : 'Prêmios de comida, entregas e cupons'}
                </Text>
              </View>
              <Icon name="ChevronRight" size={17} color="#B4B8B3" />
            </Pressable>
          </RCard>
        </>
      ) : null}
      {toast.el}
    </AuthLayout>
  );
}

function Empty({ text, action }: { text: string; action?: { label: string; go: string } }) {
  return (
    <RCard style={styles.empty}>
      <Text variant="small" color={RW.muted} style={styles.center}>
        {text}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(action.go as never)}
          style={styles.emptyBtn}
        >
          <Text variant="small" color={RW.ink} style={styles.semi}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </RCard>
  );
}

const styles = StyleSheet.create({
  semi: { fontWeight: '600' },
  center: { textAlign: 'center' },
  small: { fontSize: 12, lineHeight: 16 },
  mult: { fontSize: 15, fontWeight: '800' },
  tabs: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 13, backgroundColor: '#ECEEEA' },
  tab: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#FFFFFF' },
  tabText: { fontSize: 13, fontWeight: '600' },
  line: { borderTopWidth: 1, borderTopColor: RW.line },
  red: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  redPhoto: { width: 48, height: 48 },
  redText: { flex: 1, gap: 2 },
  redTitle: { fontSize: 14, fontWeight: '600' },
  use: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: RW.ink,
    justifyContent: 'center',
  },
  useText: { fontSize: 13, fontWeight: '600' },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  moreIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: RW.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { flex: 1, gap: 1 },
  moreTitle: { fontSize: 14, fontWeight: '600' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 20 },
  emptyBtn: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: RW.lime,
    justifyContent: 'center',
  },
});
