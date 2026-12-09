import type { ReactNode } from 'react';
import type { DemandZone, LatLng, MapVariant } from '../../maps';

export interface PartnerGoogleMapProps {
  apiKey: string;
  variant: MapVariant;
  me: LatLng | null;
  offers: LatLng[];
  /** Muda a cada toque em "recentralizar". */
  recenter: number;
  fallback: ReactNode;
  /** 'simbolo' = círculo com o símbolo (Início 50); 'moto' = motinha virada para a direção. */
  pin?: 'moto' | 'simbolo';
  /** Altura do ponto do parceiro na tela (0 = topo, 1 = base). */
  focusY?: number;
  /** false = mapa parado, sem arrastar nem zoom. */
  interactive?: boolean;
  zones?: DemandZone[];
}

/** No app nativo o mapa real entra depois; por enquanto, o mapa desenhado. */
export function PartnerGoogleMap({ fallback }: PartnerGoogleMapProps) {
  return <>{fallback}</>;
}
