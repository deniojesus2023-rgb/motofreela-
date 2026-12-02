import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import { AuthLayout, EmptyState, Skeleton, Text, useTheme } from '@motofreela/ui/native';
import { FoodPhoto } from '../../src/FoodUI';
import { CATEGORY_LABEL, PRIZE_SELECT, pts, useMyRewards, type Prize } from '../../src/rewards';
import { goBack } from '../../src/nav';

const CHIPS: { label: string; k: Prize['category'] | null }[] = [
  { label: 'Todos', k: null },
  { label: 'Comida', k: 'comida' },
  { label: 'Entregas', k: 'entregas' },
  { label: 'Cupons', k: 'cupons' },
  { label: 'Produtos', k: 'produtos' },
];

/** Catálogo de prêmios: filtro por categoria e grade com o custo em pontos. */
export default function Catalogo() {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { data } = useMyRewards();
  const [prizes, setPrizes] = useState<Prize[] | null>(null);
  const [cat, setCat] = useState<Prize['category'] | null>(null);
  const balance = data?.balance ?? 0;

  useEffect(() => {
    void client
      .from('reward_prizes')
      .select(PRIZE_SELECT)
      .eq('active', true)
      .order('position')
      .then(({ data: d }) => setPrizes((d as unknown as Prize[]) ?? []));
  }, [client]);

  const shown = (prizes ?? []).filter((p) => !cat || p.category === cat);

  return (
    <AuthLayout
      onBack={() => goBack('/rewards')}
      headerTitle="Catálogo de prêmios"
      headerRight={
        <View style={styles.balance}>
          <Text variant="small" color={palette.lime} style={styles.semi}>
            {data ? `${pts(balance)} pts` : '…'}
          </Text>
        </View>
      }
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.chips}
      >
        {CHIPS.map((c) => {
          const on = cat === c.k;
          return (
            <Pressable
              key={c.label}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setCat(c.k)}
              style={[styles.chip, { backgroundColor: on ? palette.graphite : colors.surface }]}
            >
              <Text variant="small" style={styles.semi} color={on ? '#FFFFFF' : colors.text}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!prizes ? (
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.cell}>
              <Skeleton height={230} rounded={20} />
            </View>
          ))}
        </View>
      ) : !shown.length ? (
        <EmptyState
          icon="Gift"
          title="Nenhum prêmio nesta categoria"
          description="Novos prêmios entram no catálogo com frequência."
        />
      ) : (
        <View style={styles.grid}>
          {shown.map((p) => {
            const ok = balance >= p.points_cost;
            const out = p.stock !== null && p.stock <= 0;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}, ${pts(p.points_cost)} pontos`}
                onPress={() =>
                  router.push({ pathname: '/rewards/premio/[id]', params: { id: p.id } })
                }
                style={[styles.cell, styles.card, { backgroundColor: colors.surface }]}
              >
                <View>
                  <FoodPhoto path={p.photo_path} style={styles.photo} radius={14} icon="Image" />
                  <View style={styles.catTag}>
                    <Text style={styles.catText} color={palette.graphite}>
                      {CATEGORY_LABEL[p.category]}
                    </Text>
                  </View>
                </View>
                <View style={styles.info}>
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {p.restaurant?.name ?? p.partner_name ?? 'MotoFreela'}
                  </Text>
                  <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
                    {p.name}
                  </Text>
                  <Text style={[styles.cost, { color: colors.text }]}>
                    {pts(p.points_cost)} pts
                  </Text>
                </View>
                <View
                  style={[styles.cta, { backgroundColor: ok && !out ? palette.lime : colors.fill }]}
                >
                  <Text
                    variant="caption"
                    style={styles.semi}
                    color={ok && !out ? palette.graphite : colors.textSecondary}
                  >
                    {out ? 'Esgotado' : ok ? 'Resgatar' : `Faltam ${pts(p.points_cost - balance)}`}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  semi: { fontWeight: '600' },
  balance: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: palette.graphite,
    justifyContent: 'center',
  },
  bleed: { marginHorizontal: -20, flexGrow: 0 },
  chips: { gap: 6, paddingHorizontal: 20 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48.4%' },
  card: { gap: 10, padding: 8, paddingBottom: 12, borderRadius: 20 },
  photo: { height: 120 },
  catTag: {
    position: 'absolute',
    left: 6,
    top: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  catText: { fontSize: 10, fontWeight: '600' },
  info: { gap: 2, paddingHorizontal: 4 },
  name: { lineHeight: 18 },
  cost: { fontFamily: fontFamily.display, fontSize: 15, fontWeight: '700', paddingTop: 2 },
  cta: {
    marginHorizontal: 4,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
