import type { ReactNode } from 'react';
import type { LatLng, MapVariant } from '../../maps';

export interface PartnerGoogleMapProps {
  apiKey: string;
  variant: MapVariant;
  me: LatLng | null;
  offers: LatLng[];
  /** Muda a cada toque em "recentralizar". */
  recenter: number;
  fallback: ReactNode;
}

/** No app nativo o mapa real entra depois; por enquanto, o mapa desenhado. */
export function PartnerGoogleMap({ fallback }: PartnerGoogleMapProps) {
  return <>{fallback}</>;
}
