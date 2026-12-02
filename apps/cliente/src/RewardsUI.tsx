import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontFamily, palette } from '@motofreela/ui';
import { Icon, LogoSymbol, Skeleton, Text, useTheme } from '@motofreela/ui/native';
import {
  ledgerDate,
  ledgerIcon,
  multLabel,
  nextPrizeProgress,
  pts,
  statusOf,
  STATUS_LABEL,
  type LedgerRow,
  type LedgerStatus,
  type MyRewards,
} from './rewards';

const MUTED = '#A9ADA9';

/** Barra de progresso fina (verde-limão sobre grafite). */
export function ProgressBar({
  pct,
  track = '#2C312C',
  dark,
}: {
  pct: number;
  track?: string;
  /** Preenchimento grafite (sobre fundo claro). */
  dark?: boolean;
}) {
  return (
    <View style={[styles.track, { backgroundColor: track }, dark && styles.trackTall]}>
      <View
        style={[
          styles.fill,
          { width: `${Math.max(0, Math.min(100, pct))}%` },
          dark && { backgroundColor: palette.graphite },
        ]}
      />
    </View>
  );
}

/** Cartão do Início: nível, saldo e quanto falta para o próximo prêmio. */
export function RewardsHomeCard({ data }: { data: MyRewards | null }) {
  const { colors } = useTheme();
  if (!data) return <Skeleton height={132} rounded={22} />;
  const next = nextPrizeProgress(data);
  return (
    <View style={styles.homeWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`MotoFreela Rewards, nível ${data.tier.name}, ${pts(data.balance)} pontos`}
        onPress={() => router.push('/rewards')}
        style={styles.home}
      >
        <View style={styles.row}>
          <LogoSymbol size={18} on="escuro" />
          <Text variant="caption" color={palette.lime} style={styles.eyebrow}>
            Rewards
          </Text>
          <View style={styles.tierChip}>
            <Text variant="caption" color="#FFFFFF" style={styles.bold}>
              {data.tier.name}
            </Text>
          </View>
          <View style={styles.flex} />
          <Icon name="ChevronRight" size={18} color={MUTED} />
        </View>
        <View style={styles.baseline}>
          <Text style={styles.homePts} color="#FFFFFF">
            {pts(data.balance)}
          </Text>
          <Text variant="small" color={MUTED}>
            pontos
          </Text>
        </View>
        <ProgressBar pct={next.pct} />
        <Text variant="caption" color="#C9CCC9">
          {data.pending > 0 ? `${pts(data.pending)} pts pendentes · ` : ''}
          {next.text}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/(tabs)/food')}
        style={[styles.foodRow, { backgroundColor: colors.surface }]}
      >
        <View style={styles.foodIcon}>
          <Icon name="UtensilsCrossed" size={19} color={palette.graphite} />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyStrong">Peça no Food e acumule {multLabel(data.tier.multiplier)}</Text>
          <Text variant="caption" tone="secondary">
            {Number(data.rule.points_per_real) * Number(data.tier.multiplier) === 1
              ? '1 ponto a cada R$ 1 no pedido'
              : `${String(Number(data.rule.points_per_real) * Number(data.tier.multiplier)).replace('.', ',')} pontos a cada R$ 1 no pedido`}
          </Text>
        </View>
        <Icon name="ChevronRight" size={17} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

const STATUS_STYLE: Record<LedgerStatus, { bg: string; fg: string; value: string }> = {
  recebido: { bg: '#DCFCE7', fg: '#166534', value: '#166534' },
  usado: { bg: '#F0F2EE', fg: '#3D413D', value: palette.graphite },
  pendente: { bg: '#FEF3C7', fg: '#92400E', value: '#92400E' },
  expirado: { bg: '#FEE2E2', fg: '#991B1B', value: '#991B1B' },
};

/** Linha do extrato (ícone, descrição, data, valor e, opcionalmente, a etiqueta de status). */
export function LedgerItem({
  row,
  first,
  showStatus,
}: {
  row: LedgerRow;
  first?: boolean;
  showStatus?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const st = statusOf(row);
  const s = STATUS_STYLE[st];
  const positive = row.amount > 0;
  const valueColor = scheme === 'dark' && st === 'usado' ? colors.text : s.value;
  return (
    <View
      style={[styles.ledger, !first && { borderTopWidth: 1, borderTopColor: colors.border }]}
      accessibilityLabel={`${row.description}, ${positive ? 'mais' : 'menos'} ${pts(Math.abs(row.amount))} pontos, ${STATUS_LABEL[st]}`}
    >
      <View
        style={[
          styles.ledgerIcon,
          { backgroundColor: positive ? (scheme === 'dark' ? '#2A3419' : '#EDF8D2') : colors.fill },
        ]}
      >
        <Icon name={ledgerIcon(row)} size={16} color={colors.text} />
      </View>
      <View style={styles.flex}>
        <Text variant="body" numberOfLines={1}>
          {row.description}
        </Text>
        <Text variant="caption" tone="secondary">
          {ledgerDate(row.created_at)}
        </Text>
      </View>
      <View style={styles.ledgerRight}>
        <Text variant="bodyStrong" color={valueColor}>
          {positive ? '+ ' : '− '}
          {pts(Math.abs(row.amount))} pts
        </Text>
        {showStatus ? (
          <View style={[styles.status, { backgroundColor: s.bg }]}>
            <Text style={styles.statusText} color={s.fg}>
              {STATUS_LABEL[st]}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export const rewardsStyles = StyleSheet.create({
  caps: { textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: '600' },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  eyebrow: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.7 },
  homeWrap: { gap: 10 },
  home: { gap: 12, padding: 16, borderRadius: 22, backgroundColor: palette.graphite },
  tierChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#262C26',
  },
  homePts: {
    fontFamily: fontFamily.display,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.9,
  },
  track: { height: 6, borderRadius: 999, overflow: 'hidden' },
  trackTall: { height: 10 },
  fill: { height: '100%', borderRadius: 999, backgroundColor: palette.lime },
  foodRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18 },
  foodIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledger: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  ledgerIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledgerRight: { alignItems: 'flex-end', gap: 3 },
  status: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  statusText: { fontSize: 10, fontWeight: '600' },
});
