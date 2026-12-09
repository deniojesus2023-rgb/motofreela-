/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  createHtmlMarker,
  demandZoneHtml,
  headingTracker,
  loadGoogleMaps,
  onMapsAuthFailure,
  offerDotHtml,
  PARTNER_THEME,
  partnerMapOptions,
  partnerMeHtml,
  partnerArrowHtml,
  partnerPinHtml,
  rotateArrow,
  rotateMotinha,
  type HtmlMarker,
} from '../../maps';
import type { PartnerGoogleMapProps } from './PartnerGoogleMap';

export type { PartnerGoogleMapProps } from './PartnerGoogleMap';

/** Mapa em tela cheia do Início do parceiro (Google Maps JS, estilo 41a/41b). */
export function PartnerGoogleMap({
  apiKey,
  variant,
  me,
  offers,
  recenter,
  fallback,
  pin = 'moto',
  focusY = 0.42,
  interactive = true,
  zones = [],
}: PartnerGoogleMapProps) {
  const meHtml = () =>
    pin === 'seta'
      ? partnerArrowHtml(variant, deg.current)
      : pin === 'simbolo'
        ? partnerPinHtml(variant)
        : partnerMeHtml(variant, deg.current);
  const host = useRef<any>(null);
  const g = useRef<any>(null);
  const map = useRef<any>(null);
  const meMarker = useRef<HtmlMarker | null>(null);
  const dots = useRef<HtmlMarker[]>([]);
  const areas = useRef<HtmlMarker[]>([]);
  const centered = useRef(false);
  /** O mapa acompanha o parceiro enquanto ele não arrasta o mapa. */
  const following = useRef(true);
  const heading = useRef(headingTracker());
  const deg = useRef(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const off = onMapsAuthFailure(() => alive && setFailed(true));
    loadGoogleMaps(apiKey)
      .then((google) => {
        if (!alive || !host.current) return;
        g.current = google;
        map.current = new google.maps.Map(host.current, partnerMapOptions(variant, interactive));
        // Arrastou o mapa: para de seguir até tocar em centralizar.
        map.current.addListener('dragstart', () => {
          following.current = false;
        });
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
    if (!ready) return;
    map.current.setOptions({
      styles: partnerMapOptions(variant).styles,
      backgroundColor: PARTNER_THEME[variant].map.terrain,
    });
    meMarker.current?.setHtml(meHtml());
    dots.current.forEach((d) => d.setHtml(offerDotHtml(variant)));
  }, [ready, variant]);

  // Painel recolhido: arrasta e dá zoom com os dedos. Painel aberto: mapa parado.
  useEffect(() => {
    if (!ready) return;
    map.current.setOptions({
      gestureHandling: interactive ? 'greedy' : 'none',
      draggable: interactive,
    });
  }, [ready, interactive]);

  useEffect(() => {
    if (!ready || !me) return;
    // A motinha aponta para onde o parceiro está indo.
    deg.current = heading.current.next('me', me);
    if (!meMarker.current)
      meMarker.current = createHtmlMarker(g.current, map.current, {
        position: me,
        html: meHtml(),
        zIndex: 5,
      });
    else {
      if (pin === 'moto') rotateMotinha(meMarker.current.el, deg.current);
      if (pin === 'seta') rotateArrow(meMarker.current.el, deg.current);
      meMarker.current.setPosition(me);
    }
    if (!centered.current) {
      centered.current = true;
      map.current.setCenter(me);
      lift();
    } else if (following.current) {
      map.current.panTo(me);
      lift();
    }
  }, [ready, me?.lat, me?.lng]);

  useEffect(() => {
    if (ready && me && recenter) {
      following.current = true;
      map.current.panTo(me);
      lift();
    }
  }, [recenter]);

  /** Põe o ponto do parceiro na altura `focusY` da tela (fora dos controles por cima). */
  function lift() {
    const h = (host.current as unknown as HTMLElement | null)?.clientHeight ?? 0;
    if (h) map.current.panBy(0, Math.round(h * (0.5 - focusY)));
  }

  const offersKey = offers.map((o) => `${o.lat.toFixed(5)},${o.lng.toFixed(5)}`).join(';');
  useEffect(() => {
    if (!ready) return;
    dots.current.forEach((d) => d.remove());
    dots.current = offers.map((o) =>
      createHtmlMarker(g.current, map.current, {
        position: o,
        html: offerDotHtml(variant),
        zIndex: 4,
      }),
    );
  }, [ready, offersKey]);

  const zonesKey = zones.map((z) => `${z.lat},${z.lng},${z.label},${z.strong}`).join(';');
  useEffect(() => {
    if (!ready) return;
    areas.current.forEach((d) => d.remove());
    areas.current = zones.map((z) =>
      createHtmlMarker(g.current, map.current, {
        position: z,
        html: demandZoneHtml(z.label, variant, z.strong),
        zIndex: 1,
      }),
    );
  }, [ready, zonesKey, variant]);

  useEffect(
    () => () => {
      meMarker.current?.remove();
      dots.current.forEach((d) => d.remove());
      areas.current.forEach((d) => d.remove());
    },
    [],
  );

  if (failed) return <>{fallback}</>;
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: PARTNER_THEME[variant].map.terrain }]}
    >
      <View ref={host} style={StyleSheet.absoluteFill} />
    </View>
  );
}
