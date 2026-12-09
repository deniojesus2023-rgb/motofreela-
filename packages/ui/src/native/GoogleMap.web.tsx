/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  createHtmlMarker,
  drawRoute,
  fitTo,
  headingTracker,
  isVisible,
  loadGoogleMaps,
  onMapsAuthFailure,
  MAP_THEME,
  mapOptions,
  markerHtml,
  motinhaHtml,
  nearestIndex,
  pillHtml,
  rotateMotinha,
  type HtmlMarker,
  type LatLng,
  type MapVariant,
  type Padding,
} from '../../maps';

export interface GoogleMapViewProps {
  apiKey: string;
  variant: MapVariant;
  pickup?: LatLng | null;
  dropoff?: LatLng | null;
  courier?: LatLng | null;
  /** Motoboys livres (círculos). */
  others?: LatLng[];
  route?: 'solid' | 'dashed' | 'none';
  /** Caminho pelas ruas; sem ele, liga retirada e destino direto. */
  path?: LatLng[];
  /** "Chega às 09:12", abaixo do destino. */
  eta?: string | null;
  height: number;
  rounded: number;
  interactive?: boolean;
  padding?: Partial<Padding>;
  onPress?: () => void;
  /** Elementos por cima do mapa (chips, botões). */
  overlay?: ReactNode;
  /** Quando o mapa não carrega (sem internet, chave inválida). */
  fallback: ReactNode;
}

/** Mapa real (Google Maps JS) no estilo 17a/17c, para o app no navegador. */
export function GoogleMapView({
  apiKey,
  variant,
  pickup,
  dropoff,
  courier,
  others = [],
  route = 'solid',
  path,
  eta,
  height,
  rounded,
  interactive = true,
  padding,
  onPress,
  overlay,
  fallback,
}: GoogleMapViewProps) {
  const host = useRef<any>(null);
  const g = useRef<any>(null);
  const map = useRef<any>(null);
  const layers = useRef<{ markers: HtmlMarker[]; lines: any[] }>({ markers: [], lines: [] });
  const courierMarker = useRef<HtmlMarker | null>(null);
  const heading = useRef(headingTracker());
  const framed = useRef<string>('');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Cria o mapa uma vez.
  useEffect(() => {
    let alive = true;
    const off = onMapsAuthFailure(() => alive && setFailed(true));
    loadGoogleMaps(apiKey)
      .then((google) => {
        if (!alive || !host.current) return;
        g.current = google;
        map.current = new google.maps.Map(host.current, mapOptions(variant, interactive));
        setReady(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      off();
    };
  }, [apiKey]);

  // Troca de tema sem recriar o mapa (o fundo já tem a cor do terreno, sem piscar).
  useEffect(() => {
    if (ready) map.current.setOptions(mapOptions(variant, interactive));
  }, [ready, variant, interactive]);

  const line = path && path.length > 1 ? path : pickup && dropoff ? [pickup, dropoff] : [];
  const pathKey = line.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');
  const othersKey = others.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';');

  // Rota, retirada, destino, etiqueta e motoboys livres.
  useEffect(() => {
    if (!ready) return;
    const google = g.current;
    const m = map.current;
    layers.current.markers.forEach((x) => x.remove());
    layers.current.lines.forEach((x) => x.setMap(null));
    const markers: HtmlMarker[] = [];
    const lines: any[] = [];
    if (route !== 'none' && line.length > 1) {
      if (route === 'dashed') lines.push(...drawRoute(google, m, variant, line, 'searching'));
      else if (courier) {
        const i = nearestIndex(line, courier);
        if (i > 0) lines.push(...drawRoute(google, m, variant, line.slice(0, i + 1), 'done'));
        lines.push(...drawRoute(google, m, variant, line.slice(i), 'todo'));
      } else lines.push(...drawRoute(google, m, variant, line, 'todo'));
    }
    others.forEach((p) =>
      markers.push(
        createHtmlMarker(google, m, { position: p, html: markerHtml(variant, 'free'), zIndex: 5 }),
      ),
    );
    if (pickup) {
      markers.push(
        createHtmlMarker(google, m, {
          position: pickup,
          html: markerHtml(variant, 'origin'),
          zIndex: 6,
        }),
      );
    }
    if (dropoff) {
      markers.push(
        createHtmlMarker(google, m, {
          position: dropoff,
          html: markerHtml(variant, 'destination'),
          zIndex: 7,
        }),
      );
      if (eta) {
        markers.push(
          createHtmlMarker(google, m, {
            position: dropoff,
            html: pillHtml(variant, eta),
            zIndex: 8,
            offsetY: 32,
          }),
        );
      }
    }
    layers.current = { markers, lines };
  }, [
    ready,
    variant,
    route,
    pathKey,
    othersKey,
    eta,
    pickup?.lat,
    pickup?.lng,
    dropoff?.lat,
    dropoff?.lng,
    courier ? 1 : 0,
    courier && line.length > 1 ? nearestIndex(line, courier) : -1,
  ]);

  // Motoboy em entrega: anda suave entre as atualizações.
  useEffect(() => {
    if (!ready) return;
    if (!courier) {
      courierMarker.current?.remove();
      courierMarker.current = null;
      return;
    }
    // A motinha vista de cima, virada para onde ele está indo.
    const deg = heading.current.next('courier', courier);
    if (!courierMarker.current) {
      courierMarker.current = createHtmlMarker(g.current, map.current, {
        position: courier,
        html: motinhaHtml(deg),
        zIndex: 10,
      });
    } else {
      rotateMotinha(courierMarker.current.el, deg);
      courierMarker.current.setPosition(courier);
    }
  }, [ready, courier?.lat, courier?.lng]);

  useEffect(
    () => () => {
      courierMarker.current?.remove();
      layers.current.markers.forEach((x) => x.remove());
      layers.current.lines.forEach((x) => x.setMap(null));
    },
    [],
  );

  // Enquadramento: refaz quando a rota muda; com o motoboy, só se ele sair da área visível.
  useEffect(() => {
    if (!ready) return;
    const pts = [pickup, dropoff, courier, ...(pickup || dropoff ? [] : others)].filter(
      Boolean,
    ) as LatLng[];
    const pad: Padding = { top: 110, right: 48, bottom: 72, left: 48, ...padding };
    const key = `${pathKey}|${othersKey}|${pickup?.lat}|${dropoff?.lat}`;
    if (framed.current !== key) {
      framed.current = key;
      fitTo(g.current, map.current, [...pts, ...line], pad);
    } else if (courier && !isVisible(map.current, courier)) {
      fitTo(g.current, map.current, [...pts, ...line], pad);
    }
  }, [ready, pathKey, othersKey, courier?.lat, courier?.lng]);

  if (failed) return <>{fallback}</>;
  const body = (
    <View
      style={{
        height,
        borderRadius: rounded,
        overflow: 'hidden',
        backgroundColor: MAP_THEME[variant].terrain,
      }}
      accessibilityLabel="Mapa da entrega"
    >
      <View ref={host} style={StyleSheet.absoluteFill} />
      {overlay}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir o mapa" onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  );
}
