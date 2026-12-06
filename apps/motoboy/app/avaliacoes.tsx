import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@motofreela/auth';
import { formatRelativeDay } from '@motofreela/core';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Card,
  Chip,
  EmptyState,
  Icon,
  Skeleton,
  Text,
  useTheme,
  PaletteScope,
} from '@motofreela/ui/native';
import { supabase } from '../src/supabase';
import { goBack } from '../src/nav';

type Rating = {
  id: string;
  stars: number;
  tags: string[];
  comment: string | null;
  created_at: string;
  order_id: string | null;
  shift_id: string | null;
};
type Filtro = 'todas' | '5' | '4' | 'baixas' | 'comentario';

/** 08 · Avaliações recebidas. */
function AvaliacoesScreen() {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const [list, setList] = useState<Rating[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  useEffect(() => {
    if (!profile) return;
    void supabase
      .from('ratings')
      .select('id, stars, tags, comment, created_at, order_id, shift_id')
      .eq('to_profile', profile.id)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => setList((data as Rating[]) ?? []));
  }, [profile]);

  const all = list ?? [];
  const avg = all.length ? all.reduce((s, r) => s + r.stars, 0) / all.length : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: all.filter((r) => r.stars === n).length }));
  const tags = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of all) for (const t of r.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [all]);
  const shown = all.filter((r) =>
    filtro === 'todas'
      ? true
      : filtro === '5'
        ? r.stars === 5
        : filtro === '4'
          ? r.stars === 4
          : filtro === 'baixas'
            ? r.stars <= 3
            : !!r.comment,
  );

  return (
    <AuthLayout onBack={() => goBack()} headerTitle="Avaliações">
      {list === null ? (
        <Skeleton height={160} rounded={18} />
      ) : (
        <>
          <Card>
            <View style={styles.row}>
              <View style={styles.center}>
                <Text variant="display">{avg.toFixed(1).replace('.', ',')}</Text>
                <View style={styles.inline}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Icon
                      key={i}
                      name="Star"
                      size={14}
                      color={palette.warning}
                      fill={i <= Math.round(avg) ? palette.warning : 'none'}
                    />
                  ))}
                </View>
                <Text variant="caption" tone="secondary">
                  {all.length} avaliações
                </Text>
              </View>
              <View style={styles.flex}>
                {dist.map((d) => (
                  <View key={d.n} style={styles.inline}>
                    <Text variant="caption" style={styles.n}>
                      {d.n}
                    </Text>
                    <View style={[styles.track, { backgroundColor: colors.fill }]}>
                      <View
                        style={[
                          styles.fill,
                          { width: `${all.length ? (d.c / all.length) * 100 : 0}%` },
                        ]}
                      />
                    </View>
                    <Text variant="caption" tone="secondary" style={styles.c}>
                      {d.c}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </Card>
          {tags.length ? (
            <View style={styles.tags}>
              {tags.map(([t, n]) => (
                <View key={t} style={[styles.tag, { backgroundColor: colors.primarySoft }]}>
                  <Text variant="small">
                    {t} · {n}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.tags}>
            {(
              [
                ['todas', 'Todas'],
                ['5', '5 estrelas'],
                ['4', '4 estrelas'],
                ['baixas', '3 ou menos'],
                ['comentario', 'Com comentário'],
              ] as const
            ).map(([k, l]) => (
              <Chip
                key={k}
                size="sm"
                label={l}
                selected={filtro === k}
                onPress={() => setFiltro(k)}
              />
            ))}
          </View>
          {shown.length ? (
            shown.slice(0, 50).map((r) => (
              <Card key={r.id} padding={14}>
                <View style={[styles.inline, { justifyContent: 'space-between' }]}>
                  <View style={styles.inline}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Icon
                        key={i}
                        name="Star"
                        size={13}
                        color={palette.warning}
                        fill={i <= r.stars ? palette.warning : 'none'}
                      />
                    ))}
                  </View>
                  <Text variant="caption" tone="secondary">
                    {r.shift_id ? 'Turno' : 'Entrega'} · {formatRelativeDay(new Date(r.created_at))}
                  </Text>
                </View>
                {r.comment ? <Text style={{ marginTop: 6 }}>{r.comment}</Text> : null}
                {r.tags?.length ? (
                  <Text variant="caption" tone="secondary" style={{ marginTop: 4 }}>
                    {r.tags.join(' · ')}
                  </Text>
                ) : null}
              </Card>
            ))
          ) : (
            <EmptyState
              icon="Star"
              title="Nenhuma avaliação aqui"
              description="As avaliações dos clientes aparecem depois de cada entrega."
            />
          )}
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  center: { alignItems: 'center', gap: 2 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  n: { width: 10 },
  c: { width: 28, textAlign: 'right' },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: palette.warning },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
});

/** Perfil e telas ligadas a ele ficam com a paleta de antes (fora do estilo 42a). */
export default function Avaliacoes() {
  return (
    <PaletteScope palette="padrao">
      <AvaliacoesScreen />
    </PaletteScope>
  );
}
