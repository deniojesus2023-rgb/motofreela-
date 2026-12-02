import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fontFamily, palette } from '@motofreela/ui';
import { AuthLayout, Icon, Skeleton, Text, useTheme } from '@motofreela/ui/native';
import { bagStore } from '../../src/food';
import { FoodPhoto } from '../../src/FoodUI';
import {
  couponCard,
  multLabel,
  pts,
  useLedger,
  useMyRewards,
  useRedemptions,
  type Redemption,
} from '../../src/rewards';
import { goBack } from '../../src/nav';

type Tab = 'cupons' | 'resgatados';

const STATUS: Record<Redemption['status'], { label: string; bg: string; fg: string }> = {
  ativo: { label: 'Ativo', bg: '#DCFCE7', fg: '#166534' },
  usado: { label: 'Usado', bg: '#F0F2EE', fg: '#3D413D' },
  expirado: { label: 'Expirado', bg: '#FEE2E2', fg: '#991B1B' },
  cancelado: { label: 'Cancelado', bg: '#F0F2EE', fg: '#3D413D' },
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

/** Meus benefícios: cupons disponíveis e prêmios resgatados com o código. */
export default function Beneficios() {
  const { aba } = useLocalSearchParams<{ aba?: string }>();
  const { colors } = useTheme();
  const { data } = useMyRewards();
  const { rows } = useRedemptions();
  const ledger = useLedger(300);
  const [tab, setTab] = useState<Tab>(aba === 'resgatados' ? 'resgatados' : 'cupons');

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

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Meus benefícios">
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Icon name="Wallet" size={20} color={palette.graphite} />
        </View>
        <View style={styles.flex}>
          <Text variant="small" color="#A9ADA9">
            Pontos no Food este mês
          </Text>
          <Text style={styles.heroValue} color="#FFFFFF">
            {pts(monthPts)} pts{data ? ` · ${multLabel(data.tier.multiplier)}` : ''}
          </Text>
        </View>
      </View>

      <View style={[styles.tabs, { backgroundColor: colors.fill }]} accessibilityRole="tablist">
        {(
          [
            ['cupons', 'Cupons'],
            ['resgatados', 'Resgatados'],
          ] as const
        ).map(([k, t]) => (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === k }}
            onPress={() => setTab(k)}
            style={[styles.tab, tab === k && { backgroundColor: colors.surface }]}
          >
            <Text
              variant="small"
              style={styles.semi}
              color={tab === k ? colors.text : colors.textSecondary}
            >
              {t}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'cupons' ? (
        !data ? (
          <Skeleton height={80} rounded={18} />
        ) : data.coupons.length ? (
          data.coupons.map((c) => {
            const k = couponCard(c);
            return (
              <View key={c.code} style={[styles.coupon, { backgroundColor: colors.surface }]}>
                <View style={styles.couponV}>
                  <Text style={styles.couponVText} color={palette.graphite}>
                    {k.v}
                  </Text>
                </View>
                <View style={[styles.couponBody, { borderLeftColor: colors.border }]}>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{k.t}</Text>
                    <Text variant="caption" tone="secondary">
                      {k.d}
                    </Text>
                    <Text variant="caption" style={styles.mono}>
                      {c.code}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Usar cupom ${c.code}`}
                    onPress={() => {
                      bagStore.set({ coupon: c.code, redemption: null });
                      goFood();
                    }}
                    style={styles.useBtn}
                  >
                    <Text variant="caption" color="#FFFFFF" style={styles.semi}>
                      Usar
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        ) : (
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <Text variant="bodyStrong">Nenhum cupom agora</Text>
            <Text variant="small" tone="secondary" style={styles.center}>
              Cupons do seu nível e de lojas parceiras aparecem aqui.
            </Text>
          </View>
        )
      ) : !rows ? (
        <Skeleton height={80} rounded={18} />
      ) : !rows.length ? (
        <View style={[styles.empty, { backgroundColor: colors.surface }]}>
          <Text variant="bodyStrong">Nada resgatado ainda</Text>
          <Text variant="small" tone="secondary" style={styles.center}>
            Troque seus pontos por um prêmio no catálogo.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/rewards/catalogo')}
            style={styles.limeBtn}
          >
            <Text variant="small" color={palette.graphite} style={styles.semi}>
              Ver catálogo
            </Text>
          </Pressable>
        </View>
      ) : (
        rows.map((r) => {
          const st = STATUS[r.status];
          const usable = r.status === 'ativo' && r.benefit?.type;
          return (
            <View key={r.id} style={[styles.red, { backgroundColor: colors.surface }]}>
              <FoodPhoto path={r.photo_path} style={styles.redPhoto} radius={14} icon="Image" />
              <View style={[styles.flex, styles.gap2]}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {r.name}
                </Text>
                <Text variant="small" style={styles.mono}>
                  {r.code}
                </Text>
                <Text variant="caption" tone="secondary">
                  {r.status === 'usado' && r.used_at
                    ? `Usado em ${dateBR(r.used_at)}`
                    : r.status === 'ativo'
                      ? `Válido até ${dateBR(r.expires_at)} · ${r.partner ?? 'MotoFreela'}`
                      : `Venceu em ${dateBR(r.expires_at)}`}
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
                  style={styles.useBtn}
                >
                  <Text variant="caption" color="#FFFFFF" style={styles.semi}>
                    Usar
                  </Text>
                </Pressable>
              ) : (
                <View style={[styles.status, { backgroundColor: st.bg }]}>
                  <Text style={styles.statusText} color={st.fg}>
                    {st.label}
                  </Text>
                </View>
              )}
            </View>
          );
        })
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap2: { gap: 2 },
  semi: { fontWeight: '600' },
  center: { textAlign: 'center' },
  mono: { fontWeight: '700', letterSpacing: 1 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: palette.graphite,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroValue: { fontFamily: fontFamily.display, fontSize: 22, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 13 },
  tab: { flex: 1, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  coupon: { flexDirection: 'row', borderRadius: 18, overflow: 'hidden' },
  couponV: {
    width: 78,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  couponVText: {
    fontFamily: fontFamily.display,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 18,
  },
  couponBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
  },
  useBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 32,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  limeBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 13,
    backgroundColor: palette.lime,
    justifyContent: 'center',
  },
  red: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18 },
  redPhoto: { width: 56, height: 56 },
  status: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  statusText: { fontSize: 11, fontWeight: '600' },
});
