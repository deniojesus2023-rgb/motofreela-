import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAuth, useCity } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Avatar,
  Button,
  Card,
  Chip,
  FormError,
  Input,
  SectionLabel,
  Skeleton,
  Stepper,
  Text,
  PaletteScope,
} from '@motofreela/ui/native';
import { supabase } from '../src/supabase';
import { initials } from '../src/work';
import { PageBlock } from '../src/PageBlock';
import { goBack } from '../src/nav';

const EQUIPAMENTOS = [
  'Baú',
  'Bag térmica',
  'Capa de chuva',
  'Suporte de celular',
  'Cadeado',
  'Capacete extra',
];

type Info = {
  bio: string | null;
  years_exp: number;
  deliveries_count: number;
  show_rate: number;
  rating_avg: number;
  created_at: string;
};

/** 08 · Perfil profissional: o que os clientes veem no catálogo. */
function PerfilProfissionalScreen() {
  const { publicar } = useLocalSearchParams<{ publicar?: string }>();
  const { client, profile } = useAuth();
  const city = useCity(client, profile?.city_id);
  const [info, setInfo] = useState<Info | null>(null);
  const [bio, setBio] = useState('');
  const [years, setYears] = useState(0);
  const [equip, setEquip] = useState<string[]>([]);
  const [moto, setMoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!profile) return;
    void supabase
      .from('couriers')
      .select('bio, years_exp, deliveries_count, show_rate, rating_avg, created_at')
      .eq('profile_id', profile.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        setInfo(data as Info);
        setBio(data.bio ?? '');
        setYears(data.years_exp);
      });
    void supabase
      .from('courier_equipment')
      .select('item')
      .eq('courier_id', profile.id)
      .then(({ data }) => setEquip((data ?? []).map((e) => e.item)));
    void supabase
      .from('courier_vehicles')
      .select('model, year, color, plate')
      .eq('courier_id', profile.id)
      .limit(1)
      .maybeSingle()
      .then(
        ({ data }) =>
          data &&
          setMoto(`${data.model} · ${data.year ?? ''} · ${data.color ?? ''} · ${data.plate}`),
      );
  }, [profile]);

  const save = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    setOk(false);
    const up = await supabase
      .from('couriers')
      .update({ bio: bio.trim() || null, years_exp: years })
      .eq('profile_id', profile.id);
    const del = await supabase.from('courier_equipment').delete().eq('courier_id', profile.id);
    const ins = equip.length
      ? await supabase
          .from('courier_equipment')
          .insert(equip.map((item) => ({ courier_id: profile.id, item })))
      : { error: null };
    setBusy(false);
    const e = up.error ?? del.error ?? ins.error;
    if (e) setError(rpcMessage(e));
    else setOk(true);
  };

  const since = info
    ? new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' })
        .format(new Date(info.created_at))
        .replace('. de ', '/')
        .replace(' de ', '/')
    : '';
  return (
    <AuthLayout
      onBack={() => goBack()}
      headerTitle="Perfil profissional"
      footer={<Button label="Salvar perfil" loading={busy} onPress={() => void save()} />}
    >
      {!info ? (
        <Skeleton height={200} rounded={18} />
      ) : (
        <>
          {profile ? (
            <PageBlock
              courierId={profile.id}
              autoPublish={publicar === '1'}
              fullName={profile.full_name}
              initials={initials(profile.full_name)}
              summary={{
                bio:
                  [years ? `${years} ${years === 1 ? 'ano' : 'anos'}` : null, bio.trim() || null]
                    .filter(Boolean)
                    .join(' · ')
                    .slice(0, 90) || 'Conte sua experiência abaixo',
                equipment:
                  [moto?.split(' · ')[0], ...equip].filter(Boolean).join(' · ') ||
                  'Cadastre abaixo',
              }}
            />
          ) : null}
          <SectionLabel>Dados do perfil</SectionLabel>
          <View style={styles.head}>
            <Avatar url={profile?.avatar_url} name={profile?.full_name} size={84} radius={42} />
            <Text variant="title2">{profile?.full_name}</Text>
            <Text tone="secondary">
              Parceiro desde {since}
              {city ? ` · ${city.name}` : ''}
            </Text>
          </View>
          <View style={styles.stats}>
            {[
              [info.deliveries_count.toLocaleString('pt-BR'), 'serviços'],
              [`${info.show_rate}%`, 'comparece'],
              [`${years} ${years === 1 ? 'ano' : 'anos'}`, 'experiência'],
            ].map(([v, t]) => (
              <Card key={t} padding={10} style={styles.flex}>
                <Text variant="title3" align="center">
                  {v}
                </Text>
                <Text variant="caption" tone="secondary" align="center">
                  {t}
                </Text>
              </Card>
            ))}
          </View>
          <SectionLabel>Apresentação</SectionLabel>
          <Input
            label="Conte sua experiência"
            value={bio}
            onChangeText={setBio}
            multiline
            maxLength={400}
            placeholder="Ex.: faço entregas na cidade e região há 4 anos, com cuidado com itens frágeis."
          />
          <Card padding={14}>
            <Stepper
              label="Anos de experiência"
              value={years}
              onChange={setYears}
              step={1}
              min={0}
              max={40}
              format={(v) => `${v} ${v === 1 ? 'ano' : 'anos'}`}
            />
          </Card>
          <SectionLabel>Minha moto</SectionLabel>
          <Card padding={14}>
            <Text>{moto ?? 'Não cadastrada'}</Text>
          </Card>
          <SectionLabel>Equipamentos</SectionLabel>
          <View style={styles.chips}>
            {EQUIPAMENTOS.map((e) => (
              <Chip
                key={e}
                label={e}
                selected={equip.includes(e)}
                onPress={() =>
                  setEquip((l) => (l.includes(e) ? l.filter((x) => x !== e) : [...l, e]))
                }
              />
            ))}
          </View>
          {ok ? (
            <Text variant="small" tone="secondary" align="center">
              Perfil salvo. Os clientes já veem as mudanças no catálogo.
            </Text>
          ) : null}
          <FormError message={error} />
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
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stats: { flexDirection: 'row', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

/** Perfil e telas ligadas a ele ficam com a paleta de antes (fora do estilo 42a). */
export default function PerfilProfissional() {
  return (
    <PaletteScope palette="padrao">
      <PerfilProfissionalScreen />
    </PaletteScope>
  );
}
