import { useEffect, useState } from 'react';
import type { MotoFreelaClient } from '@motofreela/db';

export interface CityInfo {
  id: string;
  name: string;
  uf: string;
}

const cache = new Map<string, CityInfo>();

/**
 * Cidade do cadastro da pessoa (nada de cidade fixa no app: o MotoFreela atende várias cidades).
 * Devolve null enquanto carrega ou quando a conta ainda não tem cidade.
 */
export function useCity(
  client: MotoFreelaClient,
  cityId: string | null | undefined,
): CityInfo | null {
  const [city, setCity] = useState<CityInfo | null>(cityId ? (cache.get(cityId) ?? null) : null);
  useEffect(() => {
    if (!cityId) return setCity(null);
    const hit = cache.get(cityId);
    if (hit) return setCity(hit);
    let alive = true;
    void client
      .from('cities')
      .select('id, name, uf')
      .eq('id', cityId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        cache.set(cityId, data as CityInfo);
        if (alive) setCity(data as CityInfo);
      });
    return () => {
      alive = false;
    };
  }, [client, cityId]);
  return city;
}
