import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { fontFamily, palette } from '@motofreela/ui';
import {
  AuthLayout,
  FormError,
  Icon,
  Skeleton,
  Text,
  playSound,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { pts } from '../../src/rewards';
import { goBack } from '../../src/nav';

interface Mission {
  id: string;
  title: string;
  description: string;
  icon: string;
  goal: number;
  metric: string;
  reward_points: number;
  period: 'mensal' | 'unica';
  progress: number;
  completed_at: string | null;
  claimed_at: string | null;
}

/** Para onde "Avançar" leva em cada tipo de missão. */
const ADVANCE: Record<string, string> = {
  indicacoes: '/rewards/indique',
};

/** Missões: progresso do mês e "Receber" os pontos de cada uma concluída. */
export default function Missoes() {
  const { client } = useAuth();
  const { colors } = useTheme();
  const [list, setList] = useState<Mission[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await client.rpc('my_missions');
    if (e) return setError(rpcMessage(e));
    setList((data as unknown as Mission[]) ?? []);
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const claim = async (m: Mission) => {
    setBusy(m.id);
    setError(null);
    const { error: e } = await client.rpc('rewards_claim_mission', { p_mission: m.id });
    setBusy(null);
    if (e) return setError(rpcMessage(e));
    playSound('sucesso');
    setToast(`+${pts(m.reward_points)} pts · missão concluída`);
    setTimeout(() => setToast(null), 2500);
    await load();
  };

  const done = (list ?? []).filter((m) => m.claimed_at).length;
  const left = (list ?? []).filter((m) => !m.claimed_at).reduce((s, m) => s + m.reward_points, 0);

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Missões">
      <View style={styles.hero}>
        <View style={[styles.flex, styles.gap2]}>
          <Text variant="small" color="#A9ADA9">
            Concluídas este mês
          </Text>
          <Text style={styles.heroValue} color="#FFFFFF">
            {list ? `${done} de ${list.length}` : '…'}
          </Text>
          <Text variant="caption" color={palette.lime}>
            Até {pts(left)} pts ainda disponíveis
          </Text>
        </View>
        <View style={styles.dots}>
          {(list ?? []).map((m) => (
            <View
              key={m.id}
              style={[styles.dot, { backgroundColor: m.claimed_at ? palette.lime : '#2C312C' }]}
            />
          ))}
        </View>
      </View>
      <FormError message={error} />

      {!list
        ? [0, 1, 2].map((i) => <Skeleton key={i} height={100} rounded={20} />)
        : list.map((m) => {
            const complete = m.progress >= m.goal;
            const claimed = !!m.claimed_at;
            const pct = Math.round((Math.min(m.progress, m.goal) / m.goal) * 100);
            return (
              <View key={m.id} style={[styles.card, { backgroundColor: colors.surface }]}>
                <View style={styles.row}>
                  <View
                    style={[
                      styles.icon,
                      {
                        backgroundColor: claimed
                          ? palette.graphite
                          : complete
                            ? palette.lime
                            : colors.fill,
                      },
                    ]}
                  >
                    <Icon
                      name={m.icon as IconName}
                      size={19}
                      color={claimed ? palette.lime : palette.graphite}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{m.title}</Text>
                    <Text variant="caption" tone="secondary">
                      {m.description}
                    </Text>
                  </View>
                  <View style={styles.reward}>
                    <Text style={styles.rewardText} color="#3F5200">
                      +{pts(m.reward_points)} pts
                    </Text>
                  </View>
                </View>
                <View style={styles.row}>
                  <View style={[styles.track, { backgroundColor: colors.fill }]}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${pct}%`,
                          backgroundColor: complete ? '#16A34A' : palette.graphite,
                        },
                      ]}
                    />
                  </View>
                  <Text variant="caption" style={styles.prog}>
                    {Math.min(m.progress, m.goal)}/{m.goal}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${claimed ? 'Concluída' : complete ? 'Receber' : 'Avançar'}: ${m.title}`}
                    disabled={claimed || busy === m.id}
                    onPress={() =>
                      complete
                        ? void claim(m)
                        : router.push((ADVANCE[m.metric] ?? '/(tabs)/food') as never)
                    }
                    style={[
                      styles.btn,
                      {
                        backgroundColor: claimed
                          ? colors.fill
                          : complete
                            ? palette.lime
                            : palette.graphite,
                      },
                    ]}
                  >
                    <Text
                      variant="caption"
                      style={styles.semi}
                      color={
                        claimed ? colors.textSecondary : complete ? palette.graphite : '#FFFFFF'
                      }
                    >
                      {claimed
                        ? 'Concluída'
                        : complete
                          ? busy === m.id
                            ? '…'
                            : 'Receber'
                          : 'Avançar'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}

      {toast ? (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Icon name="Check" size={16} color={palette.lime} />
          <Text variant="small" color="#FFFFFF" style={styles.semi}>
            {toast}
          </Text>
        </View>
      ) : null}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap2: { gap: 2 },
  semi: { fontWeight: '600' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: palette.graphite,
  },
  heroValue: { fontFamily: fontFamily.display, fontSize: 26, fontWeight: '700' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, width: 110 },
  dot: { width: 18, height: 26, borderRadius: 8 },
  card: { gap: 12, padding: 14, borderRadius: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  reward: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: '#EDF8D2' },
  rewardText: { fontSize: 12, fontWeight: '700' },
  track: { flex: 1, height: 8, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  prog: { width: 34, textAlign: 'right', fontWeight: '600' },
  btn: { height: 34, paddingHorizontal: 12, borderRadius: 11, justifyContent: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: palette.graphite,
  },
});
