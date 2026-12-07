import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import type { CatalogCourier } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Badge,
  Button,
  Card,
  Icon,
  SectionLabel,
  Skeleton,
  Text,
} from '@motofreela/ui/native';
import { brl, dayLabel, firstName, initials, isoDay } from '../../../src/shifts';
import { goBack } from '../../../src/nav';

type Pricing = {
  extra_hour: number;
  fuel_rule: 'incluso' | 'parte';
  fuel_allowance: number;
  per_delivery_package: number;
  min_delivery: number;
};
type Review = {
  id: string;
  stars: number;
  comment: string | null;
  tags: string[];
  created_at: string;
};
type Busy = { date: string | null; weekday: number | null; kind: 'disponivel' | 'bloqueado' };

/** 08 · Perfil profissional. */
export default function Profissional() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, profile } = useAuth();
  const [c, setC] = useState<CatalogCourier | null>(null);
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [busy, setBusy] = useState<Busy[]>([]);

  useEffect(() => {
    if (!id || !profile?.city_id) return;
    void client.rpc('courier_catalog', { p_city: profile.city_id }).then(({ data }) => {
      setC(((data as unknown as CatalogCourier[]) ?? []).find((x) => x.courier_id === id) ?? null);
    });
    void client
      .from('courier_pricing')
      .select('extra_hour, fuel_rule, fuel_allowance, per_delivery_package, min_delivery')
      .eq('courier_id', id)
      .maybeSingle()
      .then(({ data }) => setPricing(data as Pricing | null));
    void client
      .from('ratings')
      .select('id, stars, comment, tags, created_at')
      .eq('to_profile', id)
      .order('created_at', { ascending: false })
      .limit(3)
      .then(({ data }) => setReviews((data as Review[]) ?? []));
    void client
      .from('courier_availability')
      .select('date, weekday, kind')
      .eq('courier_id', id)
      .then(({ data }) => setBusy((data as Busy[]) ?? []));
  }, [client, id, profile?.city_id]);

  const days = Array.from({ length: 7 }, (_, i) => isoDay(i + 1));
  const status = (d: string) => {
    const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
    const rows = busy.filter((b) => b.date === d || (b.date === null && b.weekday === dow));
    if (rows.some((r) => r.kind === 'bloqueado'))
      return rows.some((r) => r.kind === 'disponivel') ? 'parcial' : 'ocupado';
    return 'livre';
  };

  return (
    <AuthLayout
      onBack={() => goBack('/turno/catalogo')}
      headerTitle="Perfil profissional"
      footer={
        c ? (
          <Button
            label="Contratar turno"
            trailing={brl(c.shift_price)}
            onPress={() =>
              router.push({ pathname: '/turno/contratar', params: { courier: c.courier_id } })
            }
          />
        ) : null
      }
    >
      {!c ? (
        <Skeleton height={220} rounded={18} />
      ) : (
        <>
          <View style={styles.head}>
            <View style={styles.avatar}>
              <Text variant="title1" color="#3B463C">
                {initials(c.full_name)}
              </Text>
            </View>
            <View style={styles.inline}>
              <Text variant="title1">{c.full_name}</Text>
              <Icon name="BadgeCheck" size={20} color={palette.success} />
            </View>
            <Text tone="secondary">
              ★ {Number(c.rating_avg).toFixed(1).replace('.', ',')} · {c.rating_count} avaliações ·{' '}
              {c.online ? 'online agora' : 'offline'}
            </Text>
          </View>
          <View style={styles.stats}>
            {[
              { t: 'serviços', v: c.deliveries_count.toLocaleString('pt-BR') },
              { t: 'comparece', v: `${c.show_rate}%` },
              { t: 'experiência', v: `${c.years_exp} ${c.years_exp === 1 ? 'ano' : 'anos'}` },
            ].map((s) => (
              <Card key={s.t} padding={10} style={styles.flex}>
                <Text variant="title3" align="center">
                  {s.v}
                </Text>
                <Text variant="caption" tone="secondary" align="center">
                  {s.t}
                </Text>
              </Card>
            ))}
          </View>
          {c.bio ? <Text>{c.bio}</Text> : null}

          <SectionLabel>Equipamentos</SectionLabel>
          <View style={styles.tags}>
            {c.vehicle_model ? <Badge label={c.vehicle_model} icon="Bike" tone="neutral" /> : null}
            {c.equipment.map((e) => (
              <Badge key={e} label={e} tone="neutral" />
            ))}
            {!c.equipment.length && !c.vehicle_model ? (
              <Text tone="secondary">Não informado.</Text>
            ) : null}
          </View>

          <SectionLabel>Disponibilidade · próximos dias</SectionLabel>
          <View style={styles.days}>
            {days.map((d) => {
              const s = status(d);
              return (
                <View
                  key={d}
                  style={[
                    styles.day,
                    {
                      backgroundColor:
                        s === 'livre'
                          ? palette.lime
                          : s === 'parcial'
                            ? palette.warningBg
                            : '#DADDD7',
                      opacity: s === 'ocupado' ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text variant="caption">{dayLabel(d, { weekday: 'short' })}</Text>
                  <Text variant="bodyStrong">{dayLabel(d, { day: 'numeric' })}</Text>
                </View>
              );
            })}
          </View>
          <Text variant="caption" tone="secondary">
            Verde: livre · Amarelo: parte do dia ocupada · Cinza: indisponível
          </Text>

          <SectionLabel>Preços</SectionLabel>
          <Card>
            {[
              [`Turno de ${c.shift_hours}h`, brl(c.shift_price)],
              ['Hora adicional', brl(c.extra_hour)],
              [
                'Combustível',
                pricing?.fuel_rule === 'parte'
                  ? `À parte · ${brl(pricing.fuel_allowance)}/turno`
                  : 'Incluso',
              ],
              ['Taxa por entrega (opcional)', pricing ? brl(pricing.per_delivery_package) : '–'],
            ].map(([k, v]) => (
              <View key={k} style={styles.line}>
                <Text tone="secondary">{k}</Text>
                <Text variant="bodyStrong">{v}</Text>
              </View>
            ))}
            <Text variant="caption" tone="secondary">
              No resumo da contratação entra a taxa da plataforma.
            </Text>
          </Card>

          <SectionLabel>Avaliações</SectionLabel>
          {reviews.length ? (
            reviews.map((r) => (
              <Card key={r.id} padding={12}>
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
                  <Text variant="caption" tone="secondary">
                    {' '}
                    {dayLabel(r.created_at.slice(0, 10), { day: 'numeric', month: 'short' })}
                  </Text>
                </View>
                {r.comment ? <Text style={{ marginTop: 4 }}>{r.comment}</Text> : null}
                {r.tags?.length ? (
                  <Text variant="caption" tone="secondary">
                    {r.tags.join(' · ')}
                  </Text>
                ) : null}
              </Card>
            ))
          ) : (
            <Text tone="secondary">
              {firstName(c.full_name)} ainda não tem avaliações escritas.
            </Text>
          )}
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { alignItems: 'center', gap: 4 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    borderColor: palette.lime,
    backgroundColor: '#F5F7F3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  days: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, alignItems: 'center', borderRadius: 12, paddingVertical: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
});
