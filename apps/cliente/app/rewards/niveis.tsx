import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import { AuthLayout, Icon, Skeleton, Text, useTheme } from '@motofreela/ui/native';
import { pts, useMyRewards } from '../../src/rewards';
import { ProgressBar } from '../../src/RewardsUI';
import { goBack } from '../../src/nav';

interface Tier {
  id: string;
  name: string;
  min_points_12m: number;
  color: string | null;
  benefits: string[];
}

/** Níveis de fidelidade: progresso em 12 meses e benefícios de cada nível. */
export default function Niveis() {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { data } = useMyRewards();
  const [tiers, setTiers] = useState<Tier[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);

  useEffect(() => {
    void client
      .from('reward_tiers')
      .select('id, name, min_points_12m, color, benefits')
      .order('min_points_12m')
      .then(({ data: d }) => setTiers((d as unknown as Tier[]) ?? []));
  }, [client]);

  if (!tiers || !data) {
    return (
      <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Níveis de fidelidade">
        <Skeleton height={90} rounded={20} />
        <Skeleton height={100} rounded={18} />
        <Skeleton height={180} rounded={20} />
      </AuthLayout>
    );
  }

  const cur = Math.max(
    0,
    tiers.findIndex((t) => t.id === data.tier.id),
  );
  const next = tiers[cur + 1];
  const selIdx = sel ?? Math.min(cur + 1, tiers.length - 1);
  const ts = tiers[selIdx]!;
  const isBlack = selIdx === tiers.length - 1;
  const done = selIdx < cur;
  const isCur = selIdx === cur;
  const y = data.points_12m;
  const pct = next
    ? Math.min(
        100,
        Math.round(
          ((y - tiers[cur]!.min_points_12m) / (next.min_points_12m - tiers[cur]!.min_points_12m)) *
            100,
        ),
      )
    : 100;

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Níveis de fidelidade">
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.between}>
          <Text variant="bodyStrong">Você é {data.tier.name}</Text>
          <Text variant="caption" tone="secondary">
            pontos em 12 meses
          </Text>
        </View>
        <ProgressBar pct={pct} track={colors.fill} dark />
        <Text variant="caption" tone="secondary">
          {next
            ? `${pts(y)} de ${pts(next.min_points_12m)} pts · faltam ${pts(next.min_points_12m - y)} para ${next.name}`
            : 'Você está no nível máximo'}
        </Text>
      </View>

      <View style={styles.tiers}>
        {tiers.map((t, i) => {
          const mine = i === cur;
          const picked = i === selIdx;
          return (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              accessibilityState={{ selected: picked }}
              accessibilityLabel={`Nível ${t.name}`}
              onPress={() => setSel(i)}
              style={[
                styles.tier,
                {
                  backgroundColor: mine ? palette.graphite : colors.surface,
                  borderColor: picked ? (mine ? palette.lime : colors.text) : 'transparent',
                },
              ]}
            >
              <View
                style={[
                  styles.tierDot,
                  {
                    backgroundColor: t.color ?? colors.fill,
                    borderColor: i === tiers.length - 1 ? '#474B47' : 'transparent',
                  },
                ]}
              />
              <View>
                <Text variant="bodyStrong" color={mine ? '#FFFFFF' : colors.text}>
                  {t.name}
                </Text>
                <Text style={styles.tierMin} color={mine ? '#C9CCC9' : colors.textSecondary}>
                  {i ? `${pts(t.min_points_12m)} pts` : 'Início'}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View
        style={[
          styles.card,
          styles.gap10,
          { backgroundColor: isBlack ? palette.graphite : colors.surface },
        ]}
      >
        <View style={styles.between}>
          <Text style={styles.benTitle} color={isBlack ? '#FFFFFF' : colors.text}>
            Benefícios {ts.name}
          </Text>
          <View
            style={[
              styles.statusChip,
              {
                backgroundColor: isCur
                  ? palette.lime
                  : done
                    ? '#DCFCE7'
                    : isBlack
                      ? '#262C26'
                      : colors.fill,
              },
            ]}
          >
            <Text
              style={styles.statusText}
              color={
                isCur ? palette.graphite : done ? '#166534' : isBlack ? '#FFFFFF' : colors.text
              }
            >
              {isCur
                ? 'Seu nível'
                : done
                  ? 'Conquistado'
                  : `Faltam ${pts(Math.max(0, ts.min_points_12m - y))} pts`}
            </Text>
          </View>
        </View>
        {ts.benefits.map((b) => (
          <View key={b} style={styles.ben}>
            <View
              style={[
                styles.check,
                {
                  backgroundColor: isBlack
                    ? palette.lime
                    : isCur || done
                      ? palette.graphite
                      : colors.fill,
                },
              ]}
            >
              <Icon
                name="Check"
                size={13}
                strokeWidth={2.4}
                color={isBlack ? palette.graphite : isCur || done ? palette.lime : '#9CA09C'}
              />
            </View>
            <Text variant="body" color={isBlack ? '#FFFFFF' : colors.text} style={styles.flex}>
              {b}
            </Text>
          </View>
        ))}
      </View>

      <Text variant="caption" tone="secondary" style={styles.note}>
        O nível é recalculado com base nos pontos ganhos nos últimos 12 meses. Valores configuráveis
        no painel administrativo.
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: 8, padding: 16, borderRadius: 20 },
  gap10: { gap: 10 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  tiers: { flexDirection: 'row', gap: 6 },
  tier: {
    flex: 1,
    gap: 18,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 2,
  },
  tierDot: { width: 26, height: 26, borderRadius: 9, borderWidth: 1 },
  tierMin: { fontSize: 10, opacity: 0.85 },
  benTitle: { fontFamily: fontFamily.display, fontSize: 20, fontWeight: '700' },
  statusChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  statusText: { fontSize: 11, fontWeight: '600' },
  ben: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  check: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  note: { lineHeight: 18 },
});
