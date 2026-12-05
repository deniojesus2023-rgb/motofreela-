'use client';

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  createHtmlMarker,
  drawRoute,
  fitTo,
  headingTracker,
  loadGoogleMaps,
  MAP_THEME,
  mapOptions,
  markerHtml,
  motinhaHtml,
  pillHtml,
  rotateMotinha,
  type HtmlMarker,
  type LatLng,
} from '@motofreela/ui/maps';

interface Props {
  apiKey: string;
  fallback: ReactNode;
  couriers: (LatLng & { id: string; name: string; busy: boolean })[];
  orders: { id: string; code: string; status: string; pickup: LatLng; dropoff: LatLng }[];
  height?: number;
  onSelect?: (id: string) => void;
  selected?: string | null;
}

const V = 'light' as const;
const PAD = { top: 72, right: 72, bottom: 72, left: 48 };

/** Motinha vista de cima; livre ganha um halo limão (em entrega, sem halo). */
const courierHtml = (deg: number, busy: boolean) => motinhaHtml(deg, busy ? undefined : '#CBFA38');

/** Mapa ao vivo do painel (Google Maps JS, estilo 17a). */
export function GoogleCityMap({
  apiKey,
  fallback,
  couriers,
  orders,
  height = 460,
  onSelect,
  selected,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const g = useRef<any>(null);
  const map = useRef<any>(null);
  const layer = useRef<{ markers: HtmlMarker[]; lines: any[] }>({ markers: [], lines: [] });
  const people = useRef(new Map<string, { dot: HtmlMarker; pill: HtmlMarker; busy: boolean }>());
  const heading = useRef(headingTracker());
  const framed = useRef(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadGoogleMaps(apiKey)
      .then((google) => {
        if (!alive || !host.current) return;
        g.current = google;
        map.current = new google.maps.Map(host.current, mapOptions(V, true));
        setReady(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [apiKey]);

  // Pedidos: rota (tracejada enquanto busca motoboy), retirada e destino.
  const ordersKey = JSON.stringify(orders.map((o) => [o.id, o.status, selected === o.id]));
  useEffect(() => {
    if (!ready) return;
    const google = g.current;
    const m = map.current;
    layer.current.markers.forEach((x) => x.remove());
    layer.current.lines.forEach((x) => x.setMap(null));
    const markers: HtmlMarker[] = [];
    const lines: any[] = [];
    for (const o of orders) {
      const searching = o.status === 'buscando' || o.status === 'sem_profissionais';
      lines.push(
        ...drawRoute(google, m, V, [o.pickup, o.dropoff], searching ? 'searching' : 'todo'),
      );
      const click = () => onSelect?.(o.id);
      markers.push(
        createHtmlMarker(google, m, {
          position: o.pickup,
          html: markerHtml(V, 'origin'),
          zIndex: 6,
          onClick: click,
        }),
        createHtmlMarker(google, m, {
          position: o.dropoff,
          html: markerHtml(V, 'destination'),
          zIndex: 7,
          onClick: click,
        }),
      );
      if (selected === o.id) {
        markers.push(
          createHtmlMarker(google, m, {
            position: o.dropoff,
            html: pillHtml(V, o.code),
            zIndex: 9,
            offsetY: 32,
          }),
        );
      }
    }
    layer.current = { markers, lines };
    const sel = orders.find((o) => o.id === selected);
    if (sel) fitTo(google, m, [sel.pickup, sel.dropoff], PAD);
  }, [ready, ordersKey]);

  // Motoboys: anda suave entre atualizações; nome numa pílula acima.
  const couriersKey = JSON.stringify(couriers.map((c) => [c.id, c.lat, c.lng, c.busy, c.name]));
  useEffect(() => {
    if (!ready) return;
    const google = g.current;
    const m = map.current;
    const seen = new Set<string>();
    for (const c of couriers) {
      seen.add(c.id);
      const deg = heading.current.next(c.id, c);
      const first = c.name.split(' ')[0] ?? c.name;
      const cur = people.current.get(c.id);
      if (!cur) {
        people.current.set(c.id, {
          busy: c.busy,
          dot: createHtmlMarker(google, m, {
            position: c,
            html: courierHtml(deg, c.busy),
            zIndex: c.busy ? 11 : 10,
          }),
          pill: createHtmlMarker(google, m, {
            position: c,
            html: pillHtml(V, first),
            zIndex: 12,
            offsetY: -34,
          }),
        });
      } else {
        if (cur.busy !== c.busy) {
          cur.dot.setHtml(courierHtml(deg, c.busy));
          cur.busy = c.busy;
        } else rotateMotinha(cur.dot.el, deg);
        cur.dot.setPosition(c);
        cur.pill.setPosition(c);
      }
    }
    for (const [id, p] of people.current) {
      if (!seen.has(id)) {
        p.dot.remove();
        p.pill.remove();
        people.current.delete(id);
        heading.current.forget(id);
      }
    }
    if (!framed.current && (couriers.length || orders.length)) {
      framed.current = true;
      fitTo(google, m, [...couriers, ...orders.flatMap((o) => [o.pickup, o.dropoff])], PAD);
    }
  }, [ready, couriersKey]);

  if (failed) return <>{fallback}</>;
  const free = couriers.filter((c) => !c.busy).length;
  const searching = orders.filter((o) => o.status === 'buscando').length;
  const zoom = (d: number) => map.current?.setZoom((map.current.getZoom() ?? 14) + d);
  return (
    <div
      className="relative overflow-hidden rounded-lg"
      style={{ height, background: MAP_THEME.light.terrain }}
      aria-label="Mapa ao vivo"
    >
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
        {[
          { label: `${free} livres`, dot: 'bg-lime ring-2 ring-graphite' },
          { label: `${couriers.length - free} em entrega`, dot: 'bg-graphite' },
          {
            label: `${searching} buscando`,
            dot: 'border-2 border-dashed border-graphite bg-white',
          },
        ].map((c) => (
          <span
            key={c.label}
            className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 text-caption font-semibold shadow-sm"
          >
            <span className={`size-2.5 rounded-full ${c.dot}`} />
            {c.label}
          </span>
        ))}
      </div>
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          aria-label="Aproximar"
          onClick={() => zoom(1)}
          className="grid size-10 place-items-center rounded-[14px] bg-white shadow-sm hover:bg-fill"
        >
          <Plus className="size-[18px]" strokeWidth={1.8} />
        </button>
        <button
          type="button"
          aria-label="Afastar"
          onClick={() => zoom(-1)}
          className="grid size-10 place-items-center rounded-[14px] bg-white shadow-sm hover:bg-fill"
        >
          <Minus className="size-[18px]" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
