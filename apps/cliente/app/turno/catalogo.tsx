import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import type { CatalogCourier } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Skeleton,
  Text,
} from '@motofreela/ui/native';
import { brl, initials } from '../../src/shifts';
import { goBack } from '../../src/nav';

type Filtro = 'online' | 'nota' | 'combustivel' | 'bau' | 'experiencia';
const FILTROS: { key: Filtro; label: string }[] = [
  { key: 'online', label: 'Online agora' },
  { key: 'nota', label: 'Nota 4,8+' },
  { key: 'combustivel', label: 'Combustível incluso' },
  { key: 'bau', label: 'Com baú' },
  { key: 'experiencia', label: '3+ anos' },
];

/** 07 · Catálogo de motoboys para contratar por turno. */
export default function Catalogo() {
  const { client, profile } = useAuth();
  const [list, setList] = useState<CatalogCourier[] | null>(null);
  const [on, setOn] = useState<Filtro[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!profile?.city_id) return;
      void client
        .rpc('courier_catalog', { p_city: profile.city_id })
        .then(({ data }) => setList((data as unknown as CatalogCourier[]) ?? []));
    }, [client, profile?.city_id]),
  );

  const shown = useMemo(
    () =>
      (list ?? []).filter(
        (c) =>
          c.shift_price != null &&
          (!on.includes('online') || c.online) &&
          (!on.includes('nota') || Number(c.rating_avg) >= 4.8) &&
          (!on.includes('combustivel') || c.fuel_rule === 'incluso') &&
          (!on.includes('bau') || c.equipment.some((e) => /ba[uú]/i.test(e))) &&
          (!on.includes('experiencia') || c.years_exp >= 3),
      ),
    [list, on],
  );

  return (
    <AuthLayout
      onBack={() => goBack()}
      headerTitle="Contratar motoboy"
      subtitle="Escolha o profissional, a data e o horário. Ele confirma em até 10 minutos."
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {FILTROS.map((f) => (
          <Chip
            key={f.key}
            label={f.label}
            size="sm"
            selected={on.includes(f.key)}
            onPress={() =>
              setOn((l) => (l.includes(f.key) ? l.filter((x) => x !== f.key) : [...l, f.key]))
            }
          />
        ))}
      </ScrollView>
      {list === null ? (
        <>
          <Skeleton height={150} rounded={18} />
          <Skeleton height={150} rounded={18} />
        </>
      ) : !shown.length ? (
        <Card>
          <EmptyState
            icon="SearchX"
            title="Ninguém com todos esses filtros"
            description="Tire algum filtro para ver mais profissionais."
            actionLabel="Limpar filtros"
            onAction={() => setOn([])}
          />
        </Card>
      ) : (
        shown.map((c) => (
          <Card
            key={c.courier_id}
            onPress={() =>
              router.push({ pathname: '/turno/profissional/[id]', params: { id: c.courier_id } })
            }
            accessibilityLabel={`Ver perfil de ${c.full_name}`}
          >
            <View style={styles.row}>
              <View style={styles.avatar}>
                <Text variant="title3" color={palette.lime}>
                  {initials(c.full_name)}
                </Text>
                {c.online ? <View style={styles.onlineDot} /> : null}
              </View>
              <View style={styles.flex}>
                <Text variant="title3">{c.full_name}</Text>
                <View style={styles.inline}>
                  <Icon name="Star" size={13} color={palette.warning} fill={palette.warning} />
                  <Text variant="small" tone="secondary">
                    {Number(c.rating_avg).toFixed(1).replace('.', ',')} · {c.rating_count}{' '}
                    avaliações
                  </Text>
                </View>
              </View>
              <View style={styles.price}>
                <Text variant="caption" tone="secondary">
                  Turno {c.shift_hours}h
                </Text>
                <Text variant="title3">{brl(c.shift_price)}</Text>
              </View>
            </View>
            <View style={styles.stats}>
              {[
                { t: 'Comparece', v: `${c.show_rate}%` },
                { t: 'Experiência', v: `${c.years_exp} ${c.years_exp === 1 ? 'ano' : 'anos'}` },
                { t: 'Entregas', v: c.deliveries_count.toLocaleString('pt-BR') },
              ].map((s) => (
                <View key={s.t} style={styles.stat}>
                  <Text variant="caption" tone="secondary">
                    {s.t}
                  </Text>
                  <Text variant="bodyStrong">{s.v}</Text>
                </View>
              ))}
            </View>
            <View style={styles.tags}>
              <Badge
                label={c.fuel_rule === 'incluso' ? 'Combustível incluso' : 'Combustível à parte'}
                tone={c.fuel_rule === 'incluso' ? 'success' : 'neutral'}
              />
              {c.vehicle_model ? <Badge label={c.vehicle_model} tone="neutral" /> : null}
              {c.equipment.slice(0, 2).map((e) => (
                <Badge key={e} label={e} tone="neutral" />
              ))}
            </View>
            <Button
              label="Ver perfil"
              variant="outline"
              size="sm"
              onPress={() =>
                router.push({ pathname: '/turno/profissional/[id]', params: { id: c.courier_id } })
              }
              style={{ marginTop: 12 }}
            />
          </Card>
        ))
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { gap: 8, paddingRight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: palette.success,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  price: { alignItems: 'flex-end' },
  stats: { flexDirection: 'row', gap: 8, marginTop: 12 },
  stat: { flex: 1, backgroundColor: '#F3F4F1', borderRadius: 12, padding: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
});
