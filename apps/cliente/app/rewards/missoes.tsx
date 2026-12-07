import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  BottomSheet,
  Button,
  FormError,
  Icon,
  ProgressRing,
  Skeleton,
  Text,
  playSound,
  type IconName,
} from '@motofreela/ui/native';
import { goBack } from '../../src/nav';
import { pts } from '../../src/rewards';
import { RCard, RLabel, RSummary, RW } from '../../src/RewardsKit';
import degraus from '../../assets/images/missoes-degraus.png';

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
const monthBR = () =>
  Number(
    new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'America/Sao_Paulo' }).format(
      new Date(),
    ),
  ) - 1;

/** Como avançar em cada tipo de missão (abre na janela de baixo). */
function howTo(m: Mission): { text: string; cta: string; go: string } {
  const left = Math.max(0, m.goal - m.progress);
  switch (m.metric) {
    case 'primeiro_pedido':
      return {
        text: 'Faça qualquer pedido no Food. Assim que ele for entregue, a missão fica pronta para receber.',
        cta: 'Abrir o Food',
        go: '/(tabs)/food',
      };
    case 'restaurantes_distintos':
      return {
        text: `Peça em restaurantes diferentes neste mês. Falta${left === 1 ? '' : 'm'} ${left} restaurante${left === 1 ? '' : 's'}; conta quando o pedido é entregue.`,
        cta: 'Ver restaurantes',
        go: '/(tabs)/food',
      };
    case 'fim_de_semana':
      return {
        text: `Pedidos do Food feitos de sexta a domingo contam. Falta${left === 1 ? '' : 'm'} ${left} pedido${left === 1 ? '' : 's'} neste mês.`,
        cta: 'Abrir o Food',
        go: '/(tabs)/food',
      };
    case 'indicacoes':
      return {
        text: 'Mande seu link para um amigo. A missão conta quando o primeiro pedido dele for entregue.',
        cta: 'Indicar um amigo',
        go: '/rewards/indique',
      };
    default:
      return {
        text: `Cada pedido do Food entregue neste mês conta 1. Falta${left === 1 ? '' : 'm'} ${left} pedido${left === 1 ? '' : 's'}.`,
        cta: 'Abrir o Food',
        go: '/(tabs)/food',
      };
  }
}

/** 27b · Missões: resumo com anel, cada missão com seu anel; a concluída vira "Receber". */
export default function Missoes() {
  // Em tela estreita o anel encolhe um pouco para o resumo e a ilustração caberem lado a lado.
  const ring = useWindowDimensions().width < 360 ? 64 : 76;
  const { client } = useAuth();
  const [list, setList] = useState<Mission[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Mission | null>(null);
  const [burst, setBurst] = useState<{ id: string; pts: number } | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await client.rpc('my_missions');
    if (e) return setError(rpcMessage(e));
    setError(null);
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
    setBurst({ id: m.id, pts: m.reward_points });
    setTimeout(() => setBurst(null), 1200);
    await load();
  };

  const month = monthBR();
  const done = (list ?? []).filter((m) => m.completed_at).length;
  const left = (list ?? []).filter((m) => !m.claimed_at).reduce((s, m) => s + m.reward_points, 0);
  const active = (list ?? []).filter((m) => !m.claimed_at);
  const claimed = (list ?? []).filter((m) => m.claimed_at);

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Missões">
      {!list && !error ? (
        <RCard style={styles.loading}>
          <Skeleton width={76} height={76} rounded={38} />
          <View style={styles.flexGap}>
            <Skeleton width={140} height={12} />
            <Skeleton width={180} height={20} />
          </View>
        </RCard>
      ) : list ? (
        <RSummary
          ringSize={ring}
          ring={
            <ProgressRing
              size={ring}
              stroke={6}
              inset={12}
              progress={list.length ? done / list.length : 0}
            >
              <Text style={styles.ringNum} color={RW.ink}>
                {done}/{list.length}
              </Text>
            </ProgressRing>
          }
          label={`Concluídas em ${MONTHS[month]}`}
          title={`${pts(left)} pts ainda disponíveis`}
          line={`Renova em 1º de ${MONTHS[(month + 1) % 12]}`}
          art={{ source: degraus, ratio: 329 / 360 }}
        />
      ) : null}

      {error ? (
        <RCard style={styles.errorCard}>
          <FormError message={error} />
          <Button label="Tentar de novo" variant="outline" size="sm" onPress={() => void load()} />
        </RCard>
      ) : null}

      {active.length ? (
        <>
          <RLabel>Em andamento</RLabel>
          <RCard>
            {active.map((m, i) => (
              <MissionRow
                key={m.id}
                m={m}
                first={i === 0}
                busy={busy === m.id}
                burst={burst?.id === m.id ? burst.pts : null}
                onClaim={() => void claim(m)}
                onOpen={() => setOpen(m)}
              />
            ))}
          </RCard>
        </>
      ) : null}

      {claimed.length ? (
        <>
          <RLabel>Concluídas</RLabel>
          <RCard>
            {claimed.map((m, i) => (
              <MissionRow
                key={m.id}
                m={m}
                first={i === 0}
                burst={burst?.id === m.id ? burst.pts : null}
                onOpen={() => setOpen(m)}
              />
            ))}
          </RCard>
        </>
      ) : null}

      <Text style={styles.note} color={RW.muted}>
        Toque numa missão para ver como avançar. Os pontos entram assim que o pedido é entregue.
      </Text>

      <BottomSheet visible={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''}>
        {open ? (
          <View style={styles.sheet}>
            <Text variant="body" color={RW.muted}>
              {open.claimed_at
                ? `Você já recebeu os ${pts(open.reward_points)} pts desta missão${open.period === 'mensal' ? '. Ela renova no começo do próximo mês.' : '.'}`
                : open.completed_at
                  ? `Missão concluída! Toque em Receber para ganhar ${pts(open.reward_points)} pts.`
                  : howTo(open).text}
            </Text>
            {!open.completed_at ? (
              <Button
                label={howTo(open).cta}
                onPress={() => {
                  const go = howTo(open).go;
                  setOpen(null);
                  router.push(go as never);
                }}
              />
            ) : null}
          </View>
        ) : null}
      </BottomSheet>
    </AuthLayout>
  );
}

function MissionRow({
  m,
  first,
  busy,
  burst,
  onClaim,
  onOpen,
}: {
  m: Mission;
  first: boolean;
  busy?: boolean;
  burst?: number | null;
  onClaim?: () => void;
  onOpen: () => void;
}) {
  const complete = !!m.completed_at || m.progress >= m.goal;
  const claimed = !!m.claimed_at;
  const progress = Math.min(1, m.progress / Math.max(1, m.goal));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.title}. ${m.description}. ${claimed ? 'Recebido' : complete ? 'Pronta para receber' : `${m.progress} de ${m.goal}`}`}
      onPress={onOpen}
      style={[styles.row, !first && styles.rowLine]}
    >
      <ProgressRing
        size={44}
        stroke={4}
        inset={6}
        progress={complete || claimed ? 1 : progress}
        centerBg={complete || claimed ? RW.lime : RW.fill}
      >
        <Icon
          name={complete || claimed ? 'Check' : (m.icon as IconName)}
          size={16}
          strokeWidth={complete || claimed ? 2.4 : undefined}
          color={RW.ink}
        />
      </ProgressRing>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} color={RW.ink}>
          {m.title}
        </Text>
        <Text style={styles.rowDesc} color={RW.muted} numberOfLines={2}>
          {m.description}
        </Text>
      </View>
      <View style={styles.right}>
        {claimed ? (
          <Text style={styles.recv} color={RW.muted}>
            Recebido
          </Text>
        ) : complete ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Receber: ${m.title}`}
            disabled={busy}
            onPress={onClaim}
            style={styles.claim}
          >
            <Text style={styles.claimText} color="#FFFFFF">
              {busy ? '…' : 'Receber'}
            </Text>
          </Pressable>
        ) : (
          <>
            <Text style={styles.rewardPts} color={RW.ink}>
              +{pts(m.reward_points)}
            </Text>
            <Text style={styles.prog} color={RW.muted}>
              {Math.min(m.progress, m.goal)}/{m.goal}
            </Text>
          </>
        )}
        {burst ? <Burst pts={burst} /> : null}
      </View>
    </Pressable>
  );
}

/** "+250 pts" subindo e sumindo depois de receber. */
function Burst({ pts: value }: { pts: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1000, useNativeDriver: true }).start();
  }, [v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.burst,
        {
          opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -28] }) }],
        },
      ]}
    >
      <Text style={styles.burstText} color={palette.graphite}>
        +{pts(value)} pts
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  flexGap: { flex: 1, gap: 8 },
  errorCard: { padding: 16, gap: 10, alignItems: 'flex-start' },
  ringNum: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowLine: { borderTopWidth: 1, borderTopColor: RW.line },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowDesc: { fontSize: 12, lineHeight: 16 },
  right: { width: 58, alignItems: 'flex-end', gap: 3 },
  rewardPts: { fontSize: 13, fontWeight: '600' },
  prog: { fontSize: 11 },
  recv: { fontSize: 12, fontWeight: '600' },
  claim: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: RW.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimText: { fontSize: 12, fontWeight: '600' },
  burst: {
    position: 'absolute',
    right: 0,
    top: -6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: RW.lime,
  },
  burstText: { fontSize: 12, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 17 },
  sheet: { gap: 16, paddingBottom: 8 },
});
