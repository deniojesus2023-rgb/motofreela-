import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth, useCity } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import {
  AuthLayout,
  Button,
  EmptyState,
  FormError,
  Input,
  ListGroup,
  ListItem,
  Text,
} from '@motofreela/ui/native';
import { draftStore, formatPoint, useDraft, type Point } from '../../src/orders';
import { PlaceRow, PointBox, PointSearch } from '../../src/PointFields';
import { bagStore } from '../../src/food';
import { goBack } from '../../src/nav';

interface Result extends Point {
  source: 'salvo' | 'cidade';
}

/** Busca de endereço (MapsProvider mock: endereços salvos + lugares da cidade). */
export default function Endereco() {
  const { alvo, destino, seguir, rotulo } = useLocalSearchParams<{
    alvo: 'pickup' | 'dropoff' | 'salvar';
    destino?: string;
    /** "novo": aberta direto da Início; ao escolher, segue para o pedido (voltar sai para a Início). */
    seguir?: string;
    /** Nome já preenchido ao salvar (atalhos Casa e Trabalho da Início). */
    rotulo?: string;
  }>();
  const { client, profile } = useAuth();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [picked, setPicked] = useState<Result | null>(null);
  const [number, setNumber] = useState('');
  const [label, setLabel] = useState(rotulo ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const salvar = alvo === 'salvar';
  const draft = useDraft();

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data } = await client.rpc('search_places', { p_query: q });
      setResults(
        (data ?? []).map((r) => ({
          source: r.source as Result['source'],
          address_id: r.address_id,
          label: r.label,
          street: r.street,
          number: r.number,
          district: r.district,
          lat: r.lat,
          lng: r.lng,
        })),
      );
    }, 250);
    return () => clearTimeout(t);
  }, [client, q]);

  // Endereços do Perfil: grava como salvo (favorito) do cliente.
  const save = async (p: Point) => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client.from('addresses').insert({
      owner_profile_id: profile.id,
      city_id: profile.city_id ?? '',
      label: label.trim() || null,
      street: p.street,
      number: p.number || 's/n',
      district: p.district,
      lat: p.lat,
      lng: p.lng,
      is_favorite: true,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    goBack('/enderecos');
  };

  const use = (p: Point) => {
    if (salvar) return void save(p);
    // Food: o endereço de entrega fica na sacola, sem mexer no pedido Express em rascunho.
    if (destino === 'food') bagStore.set({ dropoff: p });
    else draftStore.set(alvo === 'pickup' ? { pickup: p } : { dropoff: p });
    if (seguir === 'novo') router.replace('/pedido/novo');
    else goBack();
  };

  const cityInfo = useCity(client, profile?.city_id);
  const saved = results.filter((r) => r.source === 'salvo');
  const city = results.filter((r) => r.source === 'cidade');

  return (
    <AuthLayout
      onBack={() => goBack()}
      headerTitle={
        salvar ? 'Novo endereço' : alvo === 'pickup' ? 'Onde retirar?' : 'Para onde vai?'
      }
      footer={
        picked ? (
          <>
            <FormError message={error} />
            <Button
              label={salvar ? 'Salvar endereço' : 'Usar este endereço'}
              disabled={!number.trim() || busy}
              onPress={() => use({ ...picked, number: number.trim() })}
            />
          </>
        ) : undefined
      }
    >
      {picked ? (
        <View style={styles.gap}>
          <ListGroup>
            <ListItem
              icon="MapPin"
              title={picked.street}
              subtitle={cityInfo ? `${picked.district} · ${cityInfo.name}` : picked.district}
              right={
                <Text variant="small" onPress={() => setPicked(null)}>
                  Trocar
                </Text>
              }
            />
          </ListGroup>
          <Input
            label="Número"
            value={number}
            onChangeText={setNumber}
            keyboardType="default"
            autoFocus
            placeholder="88 ou s/n"
          />
          {salvar ? (
            <Input
              label="Nome (ex.: Casa, Trabalho)"
              value={label}
              onChangeText={setLabel}
              autoCapitalize="words"
              maxLength={40}
            />
          ) : null}
        </View>
      ) : (
        <>
          <View style={styles.gap}>
            {salvar ? (
              <PointSearch kind="to" label="Endereço" value={q} onChangeText={setQ} />
            ) : alvo === 'pickup' ? (
              <>
                <PointSearch kind="from" label="Retirada" value={q} onChangeText={setQ} />
                <PointBox
                  kind="to"
                  label="Destino"
                  value={draft.dropoff ? formatPoint(draft.dropoff) : null}
                  placeholder="Para onde vai?"
                />
              </>
            ) : (
              <>
                <PointBox
                  kind="from"
                  label="Retirada"
                  value={draft.pickup ? formatPoint(draft.pickup) : null}
                  placeholder="De onde sai?"
                />
                <PointSearch kind="to" label="Destino" value={q} onChangeText={setQ} />
              </>
            )}
          </View>
          <View>
            {[
              ...(salvar ? [] : saved).map((r) => ({ r, saved: true })),
              ...city.map((r) => ({ r, saved: false })),
            ].map(({ r, saved: isSaved }, i, all) => (
              <PlaceRow
                key={`${r.address_id ?? r.street}-${r.lat}-${i}`}
                icon={
                  isSaved ? (r.label?.toLowerCase() === 'casa' ? 'House' : 'Bookmark') : 'MapPin'
                }
                title={isSaved ? (r.label ?? r.street) : r.street}
                subtitle={
                  isSaved
                    ? formatPoint(r)
                    : cityInfo
                      ? `${r.district} · ${cityInfo.name}`
                      : r.district
                }
                last={i === all.length - 1}
                onPress={() => (isSaved ? use(r) : setPicked(r))}
              />
            ))}
          </View>
          {!city.length && q.length > 2 && !saved.length ? (
            <EmptyState
              icon="MapPinOff"
              title="Nada encontrado"
              description="Tente o nome da rua sem o número, ou um comércio conhecido."
            />
          ) : null}
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ gap: { gap: 12 } });
