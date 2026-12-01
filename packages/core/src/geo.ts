export interface LatLng {
  lat: number;
  lng: number;
}

/** Distância em linha reta (km), igual a public.haversine_km no banco. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * Distância estimada de rota (km, 1 casa): linha reta × 1,3, mínimo 0,5.
 * Mesmo cálculo de create_express_order enquanto o MapsProvider real não está ligado.
 */
export function estimateRouteKm(a: LatLng, b: LatLng): number {
  return Math.max(0.5, Math.round(haversineKm(a, b) * 1.3 * 10) / 10);
}

/** Minutos estimados de moto (20 km/h). */
export const estimateMinutes = (km: number): number => Math.max(1, Math.ceil(km * 3));

/** Decodifica uma polyline do Google (precisão 5) em pontos. */
export function decodePolyline(encoded: string): LatLng[] {
  const pts: LatLng[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let result = 0;
    let shift = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) {
    lat += next();
    lng += next();
    pts.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return pts;
}
