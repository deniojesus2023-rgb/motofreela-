import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAuth, useCity } from '@motofreela/auth';
import {
  AuthLayout,
  Button,
  EmptyState,
  Input,
  ListGroup,
  ListItem,
  SectionLabel,
  Text,
} from '@motofreela/ui/native';
import { draftStore, formatPoint, type Point } from '../../src/orders';
import { bagStore } from '../../src/food';
import { goBack } from '../../src/nav';

interface Result extends Point {
  source: 'salvo' | 'cidade';
}

/** Busca de endereço (MapsProvider mock: endereços salvos + lugares da cidade). */
export default function Endereco() {
  const { alvo, destino } = useLocalSearchParams<{
    alvo: 'pickup' | 'dropoff';
    destino?: string;
  }>();
  const { client, profile } = useAuth();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [picked, setPicked] = useState<Result | null>(null);
  const [number, setNumber] = useState('');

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

  const use = (p: Point) => {
    // Food: o endereço de entrega fica na sacola, sem mexer no pedido Express em rascunho.
    if (destino === 'food') bagStore.set({ dropoff: p });
    else draftStore.set(alvo === 'pickup' ? { pickup: p } : { dropoff: p });
    goBack();
  };

  const cityInfo = useCity(client, profile?.city_id);
  const saved = results.filter((r) => r.source === 'salvo');
  const city = results.filter((r) => r.source === 'cidade');

  return (
    <AuthLayout
      onBack={() => goBack()}
      title={alvo === 'pickup' ? 'Onde retirar?' : 'Para onde vai?'}
      footer={
        picked ? (
          <Button
            label="Usar este endereço"
            disabled={!number.trim()}
            onPress={() => use({ ...picked, number: number.trim() })}
          />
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
        </View>
      ) : (
        <>
          <Input
            label="Buscar rua, bairro ou comércio"
            value={q}
            onChangeText={setQ}
            autoFocus
            iconLeft="Search"
          />
          {saved.length ? (
            <>
              <SectionLabel>Seus endereços</SectionLabel>
              <ListGroup>
                {saved.map((r) => (
                  <ListItem
                    key={r.address_id ?? r.street}
                    icon={r.label?.toLowerCase() === 'casa' ? 'House' : 'Bookmark'}
                    title={r.label ?? r.street}
                    subtitle={formatPoint(r)}
                    onPress={() => use(r)}
                  />
                ))}
              </ListGroup>
            </>
          ) : null}
          {city.length ? (
            <>
              <SectionLabel>{cityInfo ? `Em ${cityInfo.name}` : 'Na sua cidade'}</SectionLabel>
              <ListGroup>
                {city.map((r) => (
                  <ListItem
                    key={`${r.street}-${r.lat}`}
                    icon="MapPin"
                    title={r.street}
                    subtitle={r.district}
                    onPress={() => setPicked(r)}
                  />
                ))}
              </ListGroup>
            </>
          ) : q.length > 2 && !saved.length ? (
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
