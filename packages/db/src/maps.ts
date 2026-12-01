import { decodePolyline, type LatLng } from '@motofreela/core';
import type { MotoFreelaClient } from './client';

export interface RouteInfo {
  km: number;
  minutes: number;
  /** Caminho pelas ruas (Google Routes). Sem mapas reais ligados, vem vazio. */
  path: LatLng[];
  source: 'google' | 'estimativa';
}

const cache = new Map<string, Promise<RouteInfo | null>>();
const key = (a: LatLng, b: LatLng) =>
  [a.lat, a.lng, b.lat, b.lng].map((v) => v.toFixed(4)).join(',');

/** Rota entre dois pontos pela Edge Function `maps` (com cache na memória do app). */
export function fetchRoute(
  client: MotoFreelaClient,
  a: LatLng,
  b: LatLng,
): Promise<RouteInfo | null> {
  const k = key(a, b);
  const hit = cache.get(k);
  if (hit) return hit;
  const p = client.functions
    .invoke('maps', { body: { action: 'route', from: a, to: b } })
    .then(({ data, error }) => {
      if (error || !data) return null;
      const d = data as {
        km: number;
        minutes: number;
        source: RouteInfo['source'];
        polyline?: string;
      };
      return {
        km: d.km,
        minutes: d.minutes,
        source: d.source,
        path: d.polyline ? decodePolyline(d.polyline) : [],
      };
    })
    .catch(() => null);
  cache.set(k, p);
  // Falhou: tenta de novo na próxima vez.
  void p.then((r) => {
    if (!r) cache.delete(k);
  });
  return p;
}
