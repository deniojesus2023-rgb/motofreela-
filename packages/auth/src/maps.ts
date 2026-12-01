import { useEffect, useState } from 'react';
import { fetchRoute, type MotoFreelaClient, type RouteInfo } from '@motofreela/db';

type P = { lat: number; lng: number } | null | undefined;

/** Rota pelas ruas entre dois pontos (para desenhar no mapa). Sem mapas reais, `path` vem vazio. */
export function useRoute(client: MotoFreelaClient, a: P, b: P): RouteInfo | null {
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const key = a && b ? `${a.lat},${a.lng},${b.lat},${b.lng}` : '';
  useEffect(() => {
    if (!a || !b) {
      setRoute(null);
      return;
    }
    let alive = true;
    void fetchRoute(client, a, b).then((r) => alive && setRoute(r));
    return () => {
      alive = false;
    };
    // `key` resume os pontos.
  }, [client, key]);
  return route;
}

/** "Chega às 09:12" daqui a `minutes` minutos (horário de Brasília). */
export function arrivalLabel(minutes: number, now = new Date()): string {
  const t = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(now.getTime() + minutes * 60_000));
  return `Chega às ${t}`;
}
