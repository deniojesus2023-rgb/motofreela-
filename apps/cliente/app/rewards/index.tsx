import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontFamily, palette } from '@motofreela/ui';
import {
  AuthLayout,
  EmptyState,
  Icon,
  Modal,
  Skeleton,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { foodPhoto } from '../../src/food';
import {
  couponCard,
  nextPrizeProgress,
  pts,
  ptsMoney,
  useLedger,
  useMyRewards,
  useRedemptions,
} from '../../src/rewards';
import { LedgerItem, ProgressBar } from '../../src/RewardsUI';
import { goBack } from '../../src/nav';

const MUTED = '#A9ADA9';

/** Central de recompensas: saldo, próximo prêmio, atalhos, benefícios e histórico. */
export default function Central() {
  const { colors } = useTheme();
  const { data, error, reload } = useMyRewards();
  const ledger = useLedger(3);
  const { rows: redemptions } = useRedemptions();
  const benefitsCount =
    (data?.coupons.length ?? 0) + (redemptions ?? []).filter((r) => r.status === 'ativo').length;
  const [soon, setSoon] = useState<string | null>(null);

  if (error && !data) {
    return (
      <AuthLayout onBack={() => goBack()} headerTitle="MotoFreela Rewards">
        <EmptyState
          icon="WifiOff"
          title="Não foi possível carregar seus pontos"
          description="Confira a conexão e tente de novo."
          actionLabel="Tentar de novo"
          onAction={() => void reload()}
        />
      </AuthLayout>
    );
  }

  const next = data ? nextPrizeProgress(data) : null;
  const photo = foodPhoto(data?.next_prize?.photo_path);
  const SHORTCUTS: {
    t: string;
    icon: IconName;
    go?: string;
    badge?: string;
    lime?: boolean;
  }[] = [
    { t: 'Catálogo', icon: 'Gift', lime: true, go: '/rewards/catalogo' },
    { t: 'Missões', icon: 'Target', go: '/rewards/missoes' },
    { t: 'Níveis', icon: 'Crown', go: '/rewards/niveis' },
    { t: 'Indique', icon: 'Users', badge: '+500', go: '/rewards/indique' },
    { t: 'Extrato', icon: 'ReceiptText', go: '/rewards/extrato' },
    {
      t: 'Benefícios',
      icon: 'Ticket',
      go: '/rewards/beneficios',
      badge: benefitsCount ? String(benefitsCount) : undefined,
    },
  ];

  return (
    <AuthLayout onBack={() => goBack()} headerTitle="MotoFreela Rewards">
      {!data || !next ? (
        <Skeleton height={230} rounded={26} />
      ) : (
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <Text variant="caption" color={palette.lime} style={styles.eyebrow}>
              Peça. Acumule. Resgate.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/rewards/niveis')}
              style={styles.tierBtn}
            >
              <Text variant="caption" color={palette.graphite} style={styles.semi}>
                Nível {data.tier.name}
              </Text>
            </Pressable>
          </View>
          <View style={styles.gap2}>
            <Text variant="small" color={MUTED}>
              Seu saldo
            </Text>
            <View style={styles.baseline}>
              <Text style={styles.big} color="#FFFFFF">
                {pts(data.balance)}
              </Text>
              <Text variant="body" color={MUTED}>
                pts
              </Text>
            </View>
            <Text variant="caption" color={MUTED}>
              {pts(data.pending)} pts pendentes · equivalem a{' '}
              {ptsMoney(data.balance, Number(data.rule.cents_per_point))}
            </Text>
          </View>
          <View style={styles.nextBox}>
            <View style={styles.nextPhoto}>
              {photo ? (
                <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <Icon name="Gift" size={22} color="#5C625C" />
              )}
            </View>
            <View style={[styles.flex, styles.gap6]}>
              <Text variant="small" color="#FFFFFF" style={styles.semi}>
                {next.name ? `Próximo prêmio: ${next.name}` : 'Prêmios'}
              </Text>
              <ProgressBar pct={next.pct} />
              <Text variant="caption" color={MUTED}>
                {next.text}
              </Text>
            </View>
          </View>
          {data.expiring_30d > 0 ? (
            <View style={styles.warn}>
              <Icon name="Hourglass" size={14} color={palette.lime} />
              <Text variant="caption" color="#FFFFFF" style={styles.flex}>
                {pts(data.expiring_30d)} pts vencem nos próximos 30 dias
              </Text>
            </View>
          ) : null}
        </View>
      )}

      <View style={styles.grid}>
        {SHORTCUTS.map((s) => (
          <Pressable
            key={s.t}
            accessibilityRole="button"
            accessibilityLabel={s.t}
            onPress={() => (s.go ? router.push(s.go as never) : setSoon(s.t))}
            style={[styles.shortcut, { backgroundColor: colors.surface }]}
          >
            <View style={[styles.scIcon, { backgroundColor: s.lime ? palette.lime : colors.fill }]}>
              <Icon name={s.icon} size={17} color={s.lime ? palette.graphite : colors.text} />
            </View>
            <Text variant="small" style={styles.semi}>
              {s.t}
            </Text>
            {s.badge ? (
              <View style={styles.scBadge}>
                <Text style={styles.scBadgeText} color={palette.lime}>
                  {s.badge}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>

      <View style={styles.sectionHead}>
        <Text variant="caption" tone="secondary" style={styles.caps}>
          Benefícios disponíveis
        </Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/rewards/beneficios')}>
          <Text variant="small" style={styles.semi}>
            Ver todos
          </Text>
        </Pressable>
      </View>
      {data && data.coupons.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.coupons}
          style={styles.bleed}
        >
          {data.coupons.map((c) => {
            const k = couponCard(c);
            return (
              <View key={c.code} style={[styles.coupon, { backgroundColor: colors.surface }]}>
                <View style={styles.couponV}>
                  <Text style={styles.couponVText} color={palette.graphite}>
                    {k.v}
                  </Text>
                </View>
                <View style={[styles.couponBody, { borderLeftColor: colors.border }]}>
                  <Text variant="small" style={styles.semi} numberOfLines={1}>
                    {k.t}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={2}>
                    {k.d}
                  </Text>
                  <Text variant="caption" style={styles.code}>
                    {c.code}
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <View style={[styles.emptyBox, { backgroundColor: colors.surface }]}>
          <Icon name="Ticket" size={18} color={colors.textSecondary} />
          <Text variant="small" tone="secondary" style={styles.flex}>
            {data
              ? 'Nenhum cupom disponível agora. Os prêmios que você resgatar aparecem aqui.'
              : '…'}
          </Text>
        </View>
      )}

      <View style={styles.sectionHead}>
        <Text variant="caption" tone="secondary" style={styles.caps}>
          Histórico
        </Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/rewards/extrato')}>
          <Text variant="small" style={styles.semi}>
            Ver extrato
          </Text>
        </Pressable>
      </View>
      <View style={[styles.list, { backgroundColor: colors.surface }]}>
        {!ledger ? (
          <View style={styles.pad}>
            <Skeleton height={56} rounded={12} />
          </View>
        ) : ledger.length ? (
          ledger.map((l, i) => <LedgerItem key={l.id} row={l} first={i === 0} />)
        ) : (
          <View style={styles.pad}>
            <Text variant="small" tone="secondary">
              Seus pontos aparecem aqui. Peça no Food: os pontos ficam pendentes e entram no saldo
              quando o pedido é entregue.
            </Text>
          </View>
        )}
      </View>

      <Modal
        visible={!!soon}
        onClose={() => setSoon(null)}
        icon="Sparkles"
        title={`${soon ?? ''} chega em breve`}
        description="Estamos preparando esta parte do Rewards. Seus pontos continuam acumulando normalmente."
        confirmLabel="Entendi"
        onConfirm={() => setSoon(null)}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  semi: { fontWeight: '600' },
  gap2: { gap: 2 },
  gap6: { gap: 6 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  eyebrow: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.7 },
  caps: { textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: '600' },
  hero: {
    gap: 16,
    padding: 20,
    borderRadius: 26,
    backgroundColor: palette.graphite,
    overflow: 'hidden',
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tierBtn: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: palette.lime,
    justifyContent: 'center',
  },
  big: {
    fontFamily: fontFamily.display,
    fontSize: 44,
    lineHeight: 48,
    fontWeight: '800',
    letterSpacing: -1.7,
  },
  nextBox: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    padding: 12,
    borderRadius: 18,
    backgroundColor: '#1E231E',
  },
  nextPhoto: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#262C26',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  warn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#262C26',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shortcut: {
    flexBasis: '31%',
    flexGrow: 1,
    gap: 12,
    padding: 12,
    borderRadius: 18,
  },
  scIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: palette.graphite,
  },
  scBadgeText: { fontSize: 10, fontWeight: '700' },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: -4,
  },
  bleed: { marginHorizontal: -20 },
  coupons: { gap: 8, paddingHorizontal: 20 },
  coupon: { width: 220, flexDirection: 'row', borderRadius: 18, overflow: 'hidden' },
  couponV: {
    width: 64,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  couponVText: {
    fontFamily: fontFamily.display,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 17,
  },
  couponBody: { flex: 1, gap: 2, padding: 12, borderLeftWidth: 2, borderStyle: 'dashed' },
  code: { fontWeight: '700', letterSpacing: 0.5, marginTop: 2 },
  emptyBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 18 },
  list: { borderRadius: 20, paddingHorizontal: 14 },
  pad: { paddingVertical: 14 },
});
