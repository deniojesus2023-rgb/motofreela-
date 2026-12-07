import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage, type CatalogCourier, type ShiftQuoteResult } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  Card,
  Chip,
  FormError,
  Input,
  ListGroup,
  ListItem,
  SectionLabel,
  Skeleton,
  Stepper,
  Switch,
  Text,
} from '@motofreela/ui/native';
import { formatPoint, type Point } from '../../src/orders';
import { brl, dayLabel, hh, initials, isoDay } from '../../src/shifts';
import { useCompanyMode } from '../../src/company';
import { goBack } from '../../src/nav';
import { LimeButton } from '../../src/PointFields';

const PRESETS = [
  { label: 'Manhã', start: 9, hours: 4 },
  { label: 'Tarde', start: 13, hours: 4 },
  { label: 'Dia todo', start: 9, hours: 8 },
];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 6h às 21h

/** 09 · Contratação por turno. */
export default function Contratar() {
  const { courier, slug } = useLocalSearchParams<{ courier: string; slug?: string }>();
  /** Contratação pelo perfil público: 0% de comissão, processamento do pagamento à parte. */
  const direct = !!slug;
  const { client, profile } = useAuth();
  const { company } = useCompanyMode();
  const [c, setC] = useState<CatalogCourier | null>(null);
  const [day, setDay] = useState(isoDay(1));
  const [start, setStart] = useState(18);
  const [hours, setHours] = useState(5);
  const [perDelivery, setPerDelivery] = useState(false);
  const [notes, setNotes] = useState('');
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<Point[]>([]);
  const [place, setPlace] = useState<Point | null>(null);
  const [quote, setQuote] = useState<ShiftQuoteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const end = Math.min(start + hours, 24);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => isoDay(i)), []);

  useEffect(() => {
    if (!profile?.city_id || !courier) return;
    void client.rpc('courier_catalog', { p_city: profile.city_id }).then(({ data }) => {
      const found =
        ((data as unknown as CatalogCourier[]) ?? []).find((x) => x.courier_id === courier) ?? null;
      setC(found);
      if (found?.shift_hours) setHours(found.shift_hours);
    });
  }, [client, courier, profile?.city_id]);

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data } = await client.rpc('search_places', { p_query: q });
      const list = (data ?? []).map((r) => ({
        address_id: r.address_id,
        label: r.label,
        street: r.street,
        number: r.number,
        district: r.district,
        lat: r.lat,
        lng: r.lng,
      }));
      setPlaces(list.slice(0, 5));
      if (!place && !q && list[0]) setPlace(list[0]);
    }, 250);
    return () => clearTimeout(t);
  }, [client, q, place]);

  useEffect(() => {
    if (!courier) return;
    setQuote(null);
    void client
      .rpc(direct ? 'quote_shift_direct' : 'quote_shift', {
        p_courier: courier,
        p_start: hh(start),
        p_end: end >= 24 ? '23:59' : hh(end),
        p_include_per_delivery: perDelivery,
      })
      .then(({ data, error: e }) => {
        if (e) setError(rpcMessage(e));
        else {
          setError(null);
          setQuote(data as unknown as ShiftQuoteResult);
        }
      });
  }, [client, courier, start, end, perDelivery, direct]);

  const submit = async () => {
    if (!courier || !place) return;
    setBusy(true);
    setError(null);
    const p_address = place.address_id
      ? { address_id: place.address_id }
      : {
          street: place.street,
          number: place.number,
          district: place.district,
          lat: place.lat,
          lng: place.lng,
          label: place.label,
        };
    const args = {
      p_courier: courier,
      p_date: day,
      p_start: hh(start),
      p_end: end >= 24 ? '23:59' : hh(end),
      p_address,
      p_include_per_delivery: perDelivery,
      p_notes: notes || undefined,
      p_company: company?.id,
    };
    const { data, error: e } = direct
      ? await client.rpc('create_shift_direct', { ...args, p_slug: slug })
      : await client.rpc('create_shift', {
          p_courier: courier,
          p_date: day,
          p_start: hh(start),
          p_end: end >= 24 ? '23:59' : hh(end),
          p_address,
          p_include_per_delivery: perDelivery,
          p_notes: notes || undefined,
          p_company: company?.id,
        });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    router.replace({ pathname: '/turno/[id]', params: { id: (data as { id: string }).id } });
  };

  const today = isoDay(0);
  const nowH = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  );
  const hourOk = (h: number) => day !== today || h > nowH;

  return (
    <AuthLayout
      onBack={() => goBack('/turno/catalogo')}
      headerTitle="Motoboy por turno"
      footer={
        <LimeButton
          label="Solicitar motoboy"
          right={<Text style={styles.limeRight}>{busy ? '…' : quote ? brl(quote.total) : ''}</Text>}
          disabled={!quote || !place || !hourOk(start) || busy}
          onPress={() => void submit()}
        />
      }
    >
      <Text style={styles.intro}>Um profissional fixo para suas entregas durante o período.</Text>
      <Card>
        <View style={styles.row}>
          <View style={styles.avatar}>
            <Text variant="title3" color="#3B463C">
              {initials(c?.full_name)}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text variant="title3">{c?.full_name ?? '…'}</Text>
            <Text variant="small" tone="secondary">
              {quote ? `${brl(quote.hourly_rate)}/h` : '–'} · {c?.show_rate ?? '–'}% de
              comparecimento
            </Text>
          </View>
          <Button
            label="Trocar"
            variant="ghost"
            size="sm"
            onPress={() => router.replace('/turno/catalogo')}
          />
        </View>
      </Card>

      <SectionLabel>Data</SectionLabel>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {days.map((d) => (
          <Chip
            key={d}
            label={d === today ? 'Hoje' : dayLabel(d)}
            selected={d === day}
            onPress={() => setDay(d)}
            size="sm"
          />
        ))}
      </ScrollView>

      <SectionLabel>Turno</SectionLabel>
      <View>
        {PRESETS.filter((p) => hourOk(p.start)).map((p) => {
          const on = start === p.start && hours === p.hours;
          return (
            <Pressable
              key={p.label}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${p.label}, ${hh(p.start)} às ${hh(p.start + p.hours)}`}
              onPress={() => {
                setStart(p.start);
                setHours(p.hours);
              }}
              style={[styles.preset, on && styles.presetOn]}
            >
              <Text style={styles.presetName}>{p.label}</Text>
              <Text style={styles.presetTime}>
                {hh(p.start)} – {hh(p.start + p.hours)}
              </Text>
              <Text style={styles.presetPrice}>{on && quote ? brl(quote.total) : ''}</Text>
            </Pressable>
          );
        })}
      </View>

      <SectionLabel>Ou escolha o início</SectionLabel>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {HOURS.filter(hourOk).map((h) => (
          <Chip
            key={h}
            label={`${h}h`}
            selected={h === start}
            onPress={() => setStart(h)}
            size="sm"
          />
        ))}
      </ScrollView>
      <Card padding={14}>
        <Stepper
          label="Duração"
          value={hours}
          onChange={setHours}
          step={1}
          min={1}
          max={Math.min(14, 24 - start)}
          format={(v) => `${v}h · até ${Math.min(start + v, 24)}h`}
        />
      </Card>

      <SectionLabel>Endereço de apresentação</SectionLabel>
      <Input
        label="Buscar endereço"
        value={q}
        onChangeText={setQ}
        placeholder="Rua, lugar ou endereço salvo"
      />
      <ListGroup>
        {places.map((p) => (
          <ListItem
            key={`${p.address_id ?? ''}${p.street}${p.number}`}
            icon={place && formatPoint(place) === formatPoint(p) ? 'CircleCheck' : 'MapPin'}
            title={p.label ?? p.street}
            subtitle={formatPoint(p)}
            onPress={() => setPlace(p)}
          />
        ))}
      </ListGroup>

      <SectionLabel>Condições</SectionLabel>
      <Card>
        <View style={styles.line}>
          <Text style={styles.flex}>Combustível</Text>
          <Text variant="bodyStrong">
            {quote
              ? quote.fuel_included
                ? 'Incluso no valor'
                : `À parte · ${brl(quote.fuel_amount)}`
              : '–'}
          </Text>
        </View>
        <View style={styles.line}>
          <View style={styles.flex}>
            <Text>Pagar taxa por entrega</Text>
            <Text variant="caption" tone="secondary">
              Pacote de {quote ? brl(quote.per_delivery_package) : '–'} por turno, para entregas
              feitas durante o turno.
            </Text>
          </View>
          <Switch
            value={perDelivery}
            onValueChange={setPerDelivery}
            accessibilityLabel="Pagar taxa por entrega"
          />
        </View>
      </Card>

      <SectionLabel>Observações</SectionLabel>
      <Input
        label="Para o profissional (opcional)"
        value={notes}
        onChangeText={setNotes}
        placeholder="Ex.: entregas no centro, chegar 10 min antes"
        multiline
      />

      <SectionLabel>Resumo</SectionLabel>
      {quote ? (
        <Card>
          {[
            [
              `Profissional · ${quote.base_hours}h × ${brl(quote.hourly_rate)}`,
              brl(quote.courier_amount),
            ],
            [
              quote.extra_hours ? `Horas adicionais · ${quote.extra_hours}h` : 'Horas adicionais',
              quote.extra_hours ? brl(quote.extra_amount) : '—',
            ],
            ['Ajuda de combustível', quote.fuel_amount ? brl(quote.fuel_amount) : 'Inclusa'],
            [
              'Taxa por entrega',
              quote.per_delivery_amount ? brl(quote.per_delivery_amount) : 'Não incluída',
            ],
            ...(direct
              ? [
                  ['Comissão MotoFreela', brl(0)],
                  ['Processamento do pagamento', brl(quote.fees)],
                ]
              : [
                  [
                    `Taxa da plataforma (${Math.round(quote.platform_fee_pct * 100)}%)`,
                    brl(quote.fees),
                  ],
                ]),
          ].map(([k, v]) => (
            <View key={k} style={styles.line}>
              <Text tone="secondary" style={styles.flex}>
                {k}
              </Text>
              <Text>{v}</Text>
            </View>
          ))}
          <View style={[styles.line, styles.total]}>
            <Text variant="title3" style={styles.flex}>
              Total
            </Text>
            <Text variant="title3">{brl(quote.total)}</Text>
          </View>
          <Text variant="caption" tone="secondary">
            {dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })} · {start}h às{' '}
            {Math.min(end, 24)}h. Cobrado só se o profissional aceitar.
          </Text>
        </Card>
      ) : (
        <Skeleton height={180} rounded={18} />
      )}
      <FormError message={error} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  intro: { fontSize: 15, lineHeight: 21, color: '#687269' },
  limeRight: { fontFamily: fontFamily.bodySemibold, fontSize: 17, color: '#3B463C' },
  preset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  presetOn: { backgroundColor: '#F5F7F3', borderColor: '#8DB600' },
  presetName: { fontFamily: fontFamily.bodySemibold, fontSize: 16, color: '#3B463C', minWidth: 74 },
  presetTime: { flex: 1, fontSize: 14, color: '#687269' },
  presetPrice: { fontFamily: fontFamily.bodySemibold, fontSize: 16, color: '#3B463C' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F5F7F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { gap: 8, paddingRight: 20 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  total: { borderTopWidth: 1, borderTopColor: '#E6E8E3', marginTop: 6, paddingTop: 10 },
});
