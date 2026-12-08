import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Localização do cliente. Na primeira vez o navegador pede a permissão;
 * se a pessoa negar (ou não houver GPS), devolve null e o app segue normalmente.
 */
export function useMyLocation(): LatLng | null {
  const [pos, setPos] = useState<LatLng | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.geolocation) return;
    let alive = true;
    navigator.geolocation.getCurrentPosition(
      (p) => alive && setPos({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => undefined,
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 5 * 60 * 1000 },
    );
    return () => {
      alive = false;
    };
  }, []);
  return pos;
}

/** Endereço de pedido a partir da localização atual (o servidor completa o bairro). */
export const MY_LOCATION_LABEL = 'Minha localização atual';
export const myLocationPoint = (p: LatLng) => ({
  street: MY_LOCATION_LABEL,
  number: null,
  district: '',
  lat: p.lat,
  lng: p.lng,
});
