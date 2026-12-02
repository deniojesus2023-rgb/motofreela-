import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@motofreela/auth';
import { fontFamily } from '@motofreela/ui';
import { AuthLayout, Icon, Skeleton, Text } from '@motofreela/ui/native';
import { goBack } from '../../src/nav';
import { pts, splitBenefit, useMyRewards } from '../../src/rewards';
import { RCard, RPill, RSummary, RW, Strong, SymbolRing } from '../../src/RewardsKit';

interface Tier {
  id: string;
  name: string;
  min_points_12m: number;
  benefits: string[];
}

/** 27c · Níveis de fidelidade: anel até o próximo nível, trilha de 4 etapas e benefícios em abas. */
export default function Niveis() {
  const { client } = useAuth();
  const { data } = useMyRewards();
  const [tiers, setTiers] = useState<Tier[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);

  useEffect(() => {
    void client
      .from('reward_tiers')
      .select('id, name, min_points_12m, benefits')
      .order('min_points_12m')
      .then(({ data: d }) => setTiers((d as unknown as Tier[]) ?? []));
  }, [client]);

  if (!tiers || !data) {
    return (
      <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Níveis de fidelidade">
        <Skeleton height={108} rounded={22} />
        <Skeleton height={92} rounded={22} />
        <Skeleton height={200} rounded={22} />
      </AuthLayout>
    );
  }

  const cur = Math.max(
    0,
    tiers.findIndex((t) => t.id === data.tier.id),
  );
  const next = tiers[cur + 1];
  const y = data.points_12m;
  const curMin = tiers[cur]!.min_points_12m;
  const frac = next
    ? Math.max(0, Math.min(1, (y - curMin) / Math.max(1, next.min_points_12m - curMin)))
    : 1;
  const selIdx = sel ?? Math.min(cur + 1, tiers.length - 1);
  const ts = tiers[selIdx]!;
  const tag =
    selIdx === cur
      ? 'Seu nível'
      : selIdx < cur
        ? 'Conquistado'
        : selIdx === cur + 1
          ? 'Próximo nível'
          : 'Bloqueado';
  // Trilha: 4 colunas; a linha vai do centro da 1ª ao centro da última (75% da largura).
  const travelled = ((cur + (next ? frac : 0)) / Math.max(1, tiers.length - 1)) * 75;

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Níveis de fidelidade">
      <RSummary
        ring={<SymbolRing size={76} stroke={6} inset={12} progress={frac} />}
        label={`Você é ${data.tier.name}`}
        title={next ? `${pts(y)} de ${pts(next.min_points_12m)} pts` : `${pts(y)} pts`}
        line={
          next ? (
            <>
              Faltam <Strong>{pts(next.min_points_12m - y)} pts</Strong> para {next.name} · últimos
              12 meses
            </>
          ) : (
            'Você está no nível máximo'
          )
        }
      />

      <RCard>
        <View style={styles.track}>
          <View style={styles.lineBase} />
          <View style={[styles.lineDone, { width: `${travelled}%` }]} />
          {tiers.map((t, i) => {
            const doneStep = i <= cur;
            const nextStep = i === cur + 1;
            return (
              <View key={t.id} style={styles.step}>
                {doneStep ? (
                  <View style={[styles.dot, styles.dotDone]}>
                    <Icon name="Check" size={13} strokeWidth={2.6} color={RW.lime} />
                  </View>
                ) : nextStep ? (
                  <View style={[styles.dot, styles.dotNext]} />
                ) : (
                  <View style={[styles.dot, styles.dotLocked]}>
                    <Icon name="Lock" size={11} color="#B4B8B3" />
                  </View>
                )}
                <View style={styles.stepText}>
                  <Text
                    style={[styles.stepName, !doneStep && !nextStep && styles.stepMuted]}
                    color={doneStep || nextStep ? RW.ink : RW.muted}
                  >
                    {t.name}
                  </Text>
                  <Text style={styles.stepMin} color={RW.muted}>
                    {pts(t.min_points_12m)} pts
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </RCard>

      <View style={styles.tabs} accessibilityRole="tablist">
        {tiers.map((t, i) => (
          <Pressable
            key={t.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === selIdx }}
            onPress={() => setSel(i)}
            style={[styles.tab, i === selIdx && styles.tabOn]}
          >
            <Text style={styles.tabText} color={i === selIdx ? RW.ink : '#5E625E'}>
              {t.name}
            </Text>
          </Pressable>
        ))}
      </View>

      <RCard>
        <View style={styles.benHead}>
          <Text style={styles.benTitle} color={RW.ink}>
            Benefícios {ts.name}
          </Text>
          <RPill label={tag} />
        </View>
        {ts.benefits.map((b, i) => {
          const { title, detail } = splitBenefit(b);
          return (
            <View key={b} style={[styles.ben, i > 0 && styles.benLine]}>
              <View style={styles.check}>
                <Icon name="Check" size={14} strokeWidth={2.4} color={RW.limeInk} />
              </View>
              <View style={styles.benText}>
                <Text style={styles.benItem} color={RW.ink}>
                  {title}
                </Text>
                {detail ? (
                  <Text style={styles.benDetail} color={RW.muted}>
                    {detail}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
        <View style={styles.benEnd} />
      </RCard>

      <View style={styles.note}>
        <Icon name="Info" size={15} color={RW.muted} />
        <Text style={styles.noteText} color={RW.muted}>
          O nível é recalculado todo dia com os pontos ganhos nos últimos 12 meses.
        </Text>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', paddingTop: 18, paddingBottom: 14, paddingHorizontal: 6 },
  lineBase: {
    position: 'absolute',
    left: '12.5%',
    right: '12.5%',
    top: 30,
    height: 3,
    borderRadius: 999,
    backgroundColor: '#ECEEEA',
  },
  lineDone: {
    position: 'absolute',
    left: '12.5%',
    top: 30,
    height: 3,
    borderRadius: 999,
    backgroundColor: RW.ink,
  },
  step: { flex: 1, alignItems: 'center', gap: 8 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: RW.ink },
  dotNext: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginTop: -2,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    borderColor: RW.ink,
  },
  dotLocked: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: '#E3E7E0' },
  stepText: { alignItems: 'center', gap: 1 },
  stepName: { fontSize: 13, fontWeight: '700' },
  stepMuted: { fontWeight: '600' },
  stepMin: { fontSize: 11 },
  tabs: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 13, backgroundColor: '#ECEEEA' },
  tab: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#FFFFFF' },
  tabText: { fontSize: 13, fontWeight: '600' },
  benHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 4,
  },
  benTitle: {
    fontFamily: fontFamily.display,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  ben: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  benLine: { borderTopWidth: 1, borderTopColor: RW.line },
  check: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: RW.limeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benText: { flex: 1, gap: 1 },
  benItem: { fontSize: 14, fontWeight: '500' },
  benDetail: { fontSize: 12 },
  benEnd: { height: 4 },
  note: { flexDirection: 'row', gap: 8 },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17 },
});
