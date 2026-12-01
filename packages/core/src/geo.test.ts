import { describe, expect, it } from 'vitest';
import { decodePolyline, estimateRouteKm, haversineKm } from './geo';

describe('distância', () => {
  it('haversine e estimativa de rota', () => {
    const casa = { lat: -19.985, lng: -44.4279 };
    const vila = { lat: -20.0059, lng: -44.4092 };
    expect(haversineKm(casa, vila)).toBeCloseTo(3.03, 1);
    expect(estimateRouteKm(casa, vila)).toBe(3.9); // igual ao servidor (teste de fluxo: 3,9 km)
    expect(estimateRouteKm(casa, casa)).toBe(0.5);
  });
});

describe('decodePolyline', () => {
  it('decodifica o exemplo da documentação do Google', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });
});
