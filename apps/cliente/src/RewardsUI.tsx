import { Image, Pressable, StyleSheet, View } from 'react-native';
import mulher from '../assets/images/rewards-mulher.png';
import { bagStore, brl, useBag, type FoodQuote } from './food';
import { router } from 'expo-router';
import { fontFamily, palette } from '@motofreela/ui';
import { Icon, LogoSymbol, ProgressRing, Skeleton, Text, useTheme } from '@motofreela/ui/native';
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

/** 26c · Cartão do Rewards no Início: anel com o símbolo, nível, saldo e quanto falta para o próximo prêmio. */
export function RewardsHomeCard({ data }: { data: MyRewards | null }) {
  if (!data) return <Skeleton height={88} rounded={22} />;
  const next = nextPrizeProgress(data);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`MotoFreela Rewards, nível ${data.tier.name}, ${pts(data.balance)} pontos`}
      onPress={() => router.push('/rewards')}
      style={styles.home}
    >
      <ProgressRing
        size={64}
        stroke={5}
        inset={10}
        progress={data.balance > 0 ? next.ring : 0}
        centerBg={palette.lime}
      >
        <LogoSymbol size={22} on="limao" />
      </ProgressRing>
      <View style={styles.homeText}>
        <View style={styles.row}>
          <Text style={styles.homeCaps} color="#747974">
            Rewards
          </Text>
          <View style={styles.sep} />
          <Text style={styles.homeCaps} color="#747974">
            {data.tier.name}
          </Text>
        </View>
        <Text style={styles.homePts} color={palette.graphite}>
          {pts(data.balance)} pts
        </Text>
        <Text style={styles.homeMeta} color="#747974" numberOfLines={2}>
          {next.can || !next.name ? (
            next.text
          ) : (
            <>
              Faltam{' '}
              <Text style={[styles.homeMeta, styles.bold]} color={palette.graphite}>
                {pts(next.missing)} pts
              </Text>{' '}
              para {next.name}
            </>
          )}
        </Text>
      </View>
      <Image
        source={mulher}
        resizeMode="contain"
        style={styles.homeArt}
        accessibilityIgnoresInvertColors
      />
      <View style={styles.chev}>
        <Icon name="ChevronRight" size={17} color={palette.graphite} />
      </View>
    </Pressable>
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

/** Interruptor simples (trilho grafite com bolinha limão quando ligado). */
function Toggle({ on }: { on: boolean }) {
  return (
    <View style={[styles.toggle, { backgroundColor: on ? palette.graphite : '#D5D9D2' }]}>
      <View
        style={[
          styles.knob,
          {
            backgroundColor: on ? palette.lime : '#FFFFFF',
            transform: [{ translateX: on ? 18 : 0 }],
          },
        ]}
      />
    </View>
  );
}

/** Bloco "MotoFreela Rewards" do checkout (23c): entrega grátis do nível, usar pontos e pontos a ganhar. */
export function RewardsCheckout({ quote }: { quote: FoodQuote }) {
  const { colors } = useTheme();
  const bag = useBag();
  const rw = quote.rewards!;
  const td = rw.tier_delivery;
  const hasTierDelivery = td.quota === null || (td.quota ?? 0) > 0;
  const canTier = td.applied || td.eligible;
  const maxPts = rw.max_points;
  const ptsValue = (n: number) => brl((n * Number(rw.cents_per_point)) / 100);
  const shown = bag.usePoints && rw.points_used ? rw.points_used : maxPts;
  return (
    <View style={[styles.ck, { backgroundColor: colors.surface }]}>
      <View style={styles.ckHead}>
        <LogoSymbol size={18} on="escuro" />
        <Text variant="small" color="#FFFFFF" style={[styles.flex, styles.bold]}>
          MotoFreela Rewards
        </Text>
        <Text variant="caption" color={MUTED}>
          {pts(rw.balance)} pts · {rw.tier}
        </Text>
      </View>
      {hasTierDelivery ? (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: td.applied, disabled: !canTier }}
          disabled={!canTier}
          onPress={() => bagStore.set({ tierDelivery: !bag.tierDelivery })}
          style={[styles.ckRow, !canTier && styles.dim]}
        >
          <View style={[styles.ckIcon, { backgroundColor: '#F5F7F3' }]}>
            <Icon name="Ticket" size={17} color={palette.graphite} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodyStrong">Entrega grátis</Text>
            <Text variant="caption" tone="secondary">
              {td.quota === null
                ? `Benefício do nível ${td.tier} · pedidos acima de ${brl(td.min_order ?? 0)}`
                : canTier
                  ? `Benefício do nível ${td.tier} · ${Math.min(td.used + (td.applied ? 1 : 0), td.quota ?? 0)} de ${td.quota} no mês`
                  : `Você já usou ${td.quota} de ${td.quota} neste mês`}
            </Text>
          </View>
          <Toggle on={td.applied} />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: bag.usePoints && rw.points_used > 0, disabled: !maxPts }}
        disabled={!maxPts}
        onPress={() => bagStore.set({ usePoints: !bag.usePoints })}
        style={[
          styles.ckRow,
          hasTierDelivery && { borderTopWidth: 1, borderTopColor: colors.border },
          !maxPts && styles.dim,
        ]}
      >
        <View style={[styles.ckIcon, { backgroundColor: colors.fill }]}>
          <Icon name="Coins" size={17} color={colors.text} />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyStrong">{maxPts ? `Usar ${pts(shown)} pontos` : 'Usar pontos'}</Text>
          <Text variant="caption" tone="secondary">
            {maxPts
              ? `Vale ${ptsValue(shown)} de desconto`
              : `A partir de ${pts(rw.min_points)} pts · até 50% do pedido`}
          </Text>
        </View>
        <Toggle on={bag.usePoints && rw.points_used > 0} />
      </Pressable>
      <View style={[styles.ckEarn, { borderTopColor: colors.border }]}>
        <Icon name="TrendingUp" size={17} color={palette.graphite} />
        <Text variant="small" color={palette.graphite} style={styles.flex}>
          Você vai ganhar{' '}
          <Text variant="small" color={palette.graphite} style={styles.heavy}>
            +{pts(rw.earn)} pts
          </Text>{' '}
          neste pedido
        </Text>
        <View style={styles.multChip}>
          <Text style={styles.multText} color={palette.lime}>
            {multLabel(rw.multiplier)}
          </Text>
        </View>
      </View>
    </View>
  );
}

export const rewardsStyles = StyleSheet.create({
  caps: { textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: '600' },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { opacity: 0.5 },
  heavy: { fontWeight: '700' },
  ck: { borderRadius: 22, overflow: 'hidden', borderWidth: 1.5, borderColor: palette.graphite },
  ckHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: palette.graphite,
  },
  ckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 58,
    padding: 8,
    paddingHorizontal: 14,
  },
  ckIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ckEarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    backgroundColor: '#F7FDE6',
  },
  multChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: palette.graphite,
  },
  multText: { fontSize: 11, fontWeight: '600' },
  toggle: { width: 46, height: 28, borderRadius: 999, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 999 },
  bold: { fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  eyebrow: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.7 },
  home: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 12,
    minHeight: 104,
    borderRadius: 22,
    overflow: 'hidden',
    // Mesmo cinza-claro dos outros cartões do Início.
    backgroundColor: '#F5F7F3',
  },
  // A ilustração encosta na borda de baixo do cartão.
  homeArt: { width: 80, height: 94, alignSelf: 'flex-end', marginLeft: -6 },
  homeText: { flex: 1, minWidth: 0, gap: 3 },
  homeCaps: { fontSize: 11, fontWeight: '600', letterSpacing: 0.66, textTransform: 'uppercase' },
  sep: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#C9CEC6' },
  homePts: {
    fontFamily: fontFamily.display,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
    lineHeight: 23,
  },
  homeMeta: { fontSize: 12 },
  chev: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#262C26',
  },
  track: { height: 6, borderRadius: 999, overflow: 'hidden' },
  trackTall: { height: 10 },
  fill: { height: '100%', borderRadius: 999, backgroundColor: palette.lime },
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
