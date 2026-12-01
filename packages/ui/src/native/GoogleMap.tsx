import type { ReactNode } from 'react';
import type { LatLng, MapVariant, Padding } from '../../maps';

export interface GoogleMapViewProps {
  apiKey: string;
  variant: MapVariant;
  pickup?: LatLng | null;
  dropoff?: LatLng | null;
  courier?: LatLng | null;
  others?: LatLng[];
  route?: 'solid' | 'dashed' | 'none';
  path?: LatLng[];
  eta?: string | null;
  height: number;
  rounded: number;
  interactive?: boolean;
  padding?: Partial<Padding>;
  onPress?: () => void;
  overlay?: ReactNode;
  fallback: ReactNode;
}

/**
 * No app nativo (lojas) o mapa real entra com react-native-maps numa próxima etapa;
 * por enquanto mostra o mapa desenhado. Na web, ver GoogleMap.web.tsx.
 */
export function GoogleMapView({ fallback }: GoogleMapViewProps) {
  return <>{fallback}</>;
}
