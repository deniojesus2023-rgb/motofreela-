import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@motofreela/auth';
import { MapButton, MapChips, MiniMap, type LatLng } from '@motofreela/ui/native';

/** Mapa cheio dos motoboys disponíveis (aberto pelo card "Perto de você"). */
export default function Mapa() {
  const { client, profile } = useAuth();
  const { height } = useWindowDimensions();
  const [couriers, setCouriers] = useState<LatLng[]>([]);

  useEffect(() => {
    if (!profile) return;
    const load = () =>
      client
        .rpc('nearby_couriers', { p_city: profile.city_id ?? '' })
        .then(({ data }) => setCouriers(data ?? []));
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [client, profile]);

  return (
    <View style={styles.flex}>
      <MiniMap
        others={couriers}
        route="none"
        height={height}
        padding={{ top: 120, bottom: 100 }}
        overlay={<MapChips items={[{ label: `${couriers.length} disponíveis`, dot: true }]} />}
      />
      <SafeAreaView edges={['top']} style={styles.bar}>
        <MapButton
          icon="ArrowLeft"
          accessibilityLabel="Voltar"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { position: 'absolute', top: 0, left: 16, right: 16, paddingTop: 8 },
});
