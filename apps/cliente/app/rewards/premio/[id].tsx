import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { fontFamily, palette } from '@motofreela/ui';
import {
  AuthLayout,
  EmptyState,
  FormError,
  Icon,
  Modal,
  Skeleton,
  Text,
  playSound,
  useTheme,
} from '@motofreela/ui/native';
import { FoodPhoto } from '../../../src/FoodUI';
import { PRIZE_SELECT, pts, useMyRewards, type Prize } from '../../../src/rewards';
import { goBack } from '../../../src/nav';

/** Detalhe do prêmio e resgate (confirmação e código). */
export default function PremioDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const { data, reload } = useMyRewards();
  const [p, setP] = useState<Prize | null | undefined>(undefined);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; name: string } | null>(null);

  useEffect(() => {
    if (!id) return;
    void client
      .from('reward_prizes')
      .select(PRIZE_SELECT)
      .eq('id', id)
      .maybeSingle()
      .then(({ data: d }) => setP((d as unknown as Prize) ?? null));
  }, [client, id]);

  if (p === undefined || !data) {
    return (
      <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Prêmio">
        <Skeleton height={260} rounded={28} />
        <Skeleton height={120} rounded={20} />
      </AuthLayout>
    );
  }
  if (!p) {
    return (
      <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Prêmio">
        <EmptyState icon="Gift" title="Prêmio indisponível" description="Ele saiu do catálogo." />
      </AuthLayout>
    );
  }

  const balance = data.balance;
  const can = balance >= p.points_cost;
  const out = p.stock !== null && p.stock <= 0;
  const pct = Math.min(100, Math.round((balance / p.points_cost) * 100));
  const partner = p.restaurant?.name ?? p.partner_name ?? 'MotoFreela';
  const valid =
    p.category === 'produtos'
      ? `Retirada em até ${p.validity_days} dias`
      : `${p.validity_days} dias após o resgate`;

  const redeem = async () => {
    setBusy(true);
    setError(null);
    const { data: r, error: e } = await client.rpc('rewards_redeem', { p_prize: p.id });
    setBusy(false);
    setConfirm(false);
    if (e) return setError(rpcMessage(e));
    const res = r as unknown as { code: string; name: string };
    playSound('sucesso');
    setDone(res);
    void reload();
  };

  return (
    <AuthLayout
      onBack={() => goBack('/rewards')}
      headerTitle={partner}
      footer={
        <Pressable
          accessibilityRole="button"
          disabled={!can || out || busy}
          onPress={() => setConfirm(true)}
          style={[styles.cta, { backgroundColor: can && !out ? palette.lime : colors.fill }]}
        >
          <Text variant="bodyStrong" color={can && !out ? palette.graphite : colors.textSecondary}>
            {out
              ? 'Esgotado'
              : can
                ? `Resgatar por ${pts(p.points_cost)} pts`
                : `Faltam ${pts(p.points_cost - balance)} pts`}
          </Text>
        </Pressable>
      }
    >
      <FoodPhoto path={p.photo_path} style={styles.hero} radius={28} icon="Image" />
      <View style={styles.gap6}>
        <View style={styles.partner}>
          <Text variant="caption" color="#3F5200" style={styles.semi}>
            {partner}
          </Text>
        </View>
        <Text style={[styles.title, { color: colors.text }]}>{p.name}</Text>
        {p.description ? (
          <Text variant="body" tone="secondary">
            {p.description}
          </Text>
        ) : null}
      </View>

      <View style={[styles.box, { backgroundColor: colors.surface }]}>
        <View style={styles.between}>
          <Text variant="small" tone="secondary">
            Custa
          </Text>
          <Text style={[styles.cost, { color: colors.text }]}>{pts(p.points_cost)} pts</Text>
        </View>
        <View style={[styles.track, { backgroundColor: colors.fill }]}>
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>
        <View style={styles.between}>
          <Text variant="caption" tone="secondary">
            Seu saldo: {pts(balance)} pts
          </Text>
          <Text variant="caption" style={styles.semi} color={can ? '#166534' : '#92400E'}>
            {can
              ? `Sobram ${pts(balance - p.points_cost)} pts`
              : `Faltam ${pts(p.points_cost - balance)} pts`}
          </Text>
        </View>
      </View>

      {p.conditions.length ? (
        <View style={styles.gap8}>
          <Text variant="caption" tone="secondary" style={styles.caps}>
            Condições
          </Text>
          {p.conditions.map((c) => (
            <View key={c} style={styles.cond}>
              <View style={[styles.bullet, { backgroundColor: colors.text }]} />
              <Text variant="small" style={styles.flex}>
                {c}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={[styles.validity, { backgroundColor: colors.surface }]}>
        <Icon name="Clock" size={18} color={colors.text} />
        <View style={styles.flex}>
          <Text variant="body">Validade</Text>
          <Text variant="caption" tone="secondary">
            {valid}
          </Text>
        </View>
      </View>
      <FormError message={error} />

      <Modal
        visible={confirm}
        onClose={() => setConfirm(false)}
        icon="Gift"
        title="Confirmar resgate"
        description={`${p.name} · ${partner}`}
        confirmLabel={busy ? 'Resgatando…' : 'Confirmar resgate'}
        cancelLabel="Cancelar"
        onConfirm={() => void redeem()}
      >
        <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
          <View style={styles.between}>
            <Text variant="small" tone="secondary">
              Saldo atual
            </Text>
            <Text variant="small">{pts(balance)} pts</Text>
          </View>
          <View style={styles.between}>
            <Text variant="small" tone="secondary">
              Resgate
            </Text>
            <Text variant="small">− {pts(p.points_cost)} pts</Text>
          </View>
          <View style={[styles.between, styles.sheetTotal, { borderTopColor: colors.border }]}>
            <Text variant="bodyStrong">Saldo após</Text>
            <Text variant="bodyStrong">{pts(balance - p.points_cost)} pts</Text>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!done}
        onClose={() => setDone(null)}
        icon="Check"
        title="Resgatado!"
        description={`${done?.name ?? ''} já está em Meus benefícios. ${
          p.category === 'produtos'
            ? 'Nossa equipe vai combinar a entrega com você.'
            : 'Mostre o código no pedido ou ele será aplicado no Food.'
        }`}
        confirmLabel="Ver em Meus benefícios"
        cancelLabel="Fechar"
        onConfirm={() => {
          setDone(null);
          router.replace({ pathname: '/rewards/beneficios', params: { aba: 'resgatados' } });
        }}
      >
        <View style={styles.code}>
          <Text style={styles.codeText} color={palette.lime}>
            {done?.code}
          </Text>
        </View>
      </Modal>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  semi: { fontWeight: '600' },
  gap6: { gap: 6 },
  gap8: { gap: 8 },
  caps: { textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: '600' },
  hero: { height: 240 },
  partner: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: '#EDF8D2',
  },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.8,
    lineHeight: 29,
  },
  box: { gap: 10, padding: 14, borderRadius: 20 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  cost: { fontFamily: fontFamily.display, fontSize: 22, fontWeight: '700' },
  track: { height: 6, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999, backgroundColor: palette.graphite },
  cond: { flexDirection: 'row', gap: 10 },
  bullet: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  validity: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16 },
  cta: { height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sheet: { gap: 8, padding: 14, borderRadius: 14 },
  sheetTotal: { borderTopWidth: 1, paddingTop: 8 },
  code: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: palette.graphite,
  },
  codeText: { fontFamily: fontFamily.display, fontSize: 24, fontWeight: '700', letterSpacing: 2 },
});
