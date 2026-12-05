'use client';

import { useRef } from 'react';
import { headingTracker, MOTINHA_SIZE, motinhaUri } from '@motofreela/ui/maps';
import { GoogleCityMap } from './google-city-map';

/** Mapa estilizado (SVG) com posições reais projetadas; troca pelo Google Maps quando houver chave. */
export interface MapPoint {
  lat: number;
  lng: number;
}
export function DrawnCityMap({
  couriers,
  orders,
  height = 460,
  onSelect,
  selected,
}: {
  couriers: (MapPoint & { id: string; name: string; busy: boolean })[];
  orders: { id: string; code: string; status: string; pickup: MapPoint; dropoff: MapPoint }[];
  height?: number;
  onSelect?: (id: string) => void;
  selected?: string | null;
}) {
  const heading = useRef(headingTracker());
  const W = 1000;
  const H = (W * height) / 700;
  // O mapa desenhado é escalado (viewBox 1000 de largura); a motinha fica ~1,3× maior.
  const mw = MOTINHA_SIZE.w * 1.3;
  const mh = MOTINHA_SIZE.h * 1.3;
  const pts = [...couriers, ...orders.flatMap((o) => [o.pickup, o.dropoff])];
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats, -20.02);
  const maxLat = Math.max(...lats, -19.97);
  const minLng = Math.min(...lngs, -44.45);
  const maxLng = Math.max(...lngs, -44.39);
  const pad = 50;
  const x = (lng: number) => pad + ((lng - minLng) / (maxLng - minLng || 1)) * (W - pad * 2);
  const y = (lat: number) => pad + ((maxLat - lat) / (maxLat - minLat || 1)) * (H - pad * 2);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full rounded-lg bg-[#E9ECE6]"
      style={{ height }}
      role="img"
      aria-label="Mapa ao vivo da cidade"
    >
      {Array.from({ length: 12 }, (_, i) => (
        <line
          key={`v${i}`}
          x1={(i * W) / 11}
          x2={(i * W) / 11 + 40}
          y1={0}
          y2={H}
          stroke="#fff"
          strokeWidth={10}
        />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <line
          key={`h${i}`}
          y1={(i * H) / 7}
          y2={(i * H) / 7 - 30}
          x1={0}
          x2={W}
          stroke="#fff"
          strokeWidth={8}
        />
      ))}
      <rect
        x={W * 0.62}
        y={H * 0.12}
        width={W * 0.16}
        height={H * 0.2}
        rx={18}
        fill="#D9F2A6"
        opacity={0.7}
      />
      <rect
        x={W * 0.08}
        y={H * 0.64}
        width={W * 0.14}
        height={H * 0.18}
        rx={18}
        fill="#D9F2A6"
        opacity={0.7}
      />
      {orders.map((o) => (
        <g key={o.id} onClick={() => onSelect?.(o.id)} className="cursor-pointer">
          <line
            x1={x(o.pickup.lng)}
            y1={y(o.pickup.lat)}
            x2={x(o.dropoff.lng)}
            y2={y(o.dropoff.lat)}
            stroke={selected === o.id ? '#131713' : '#5E655E'}
            strokeWidth={selected === o.id ? 5 : 3}
            strokeDasharray={
              o.status === 'buscando' || o.status === 'sem_profissionais' ? '10 8' : undefined
            }
          />
          <circle
            cx={x(o.pickup.lng)}
            cy={y(o.pickup.lat)}
            r={9}
            fill="#fff"
            stroke="#131713"
            strokeWidth={4}
          />
          <rect
            x={x(o.dropoff.lng) - 9}
            y={y(o.dropoff.lat) - 9}
            width={18}
            height={18}
            rx={4}
            fill="#CBFA38"
            stroke="#131713"
            strokeWidth={3}
          />
        </g>
      ))}
      {couriers.map((c) => {
        const cx = x(c.lng);
        const cy = y(c.lat);
        return (
          <g key={c.id} data-testid="mapa-motinha">
            {c.busy ? null : (
              <circle cx={cx} cy={cy} r={mw / 2 + 4} fill="#CBFA38" opacity={0.55} />
            )}
            <image
              href={motinhaUri}
              x={cx - mw / 2}
              y={cy - mh / 2}
              width={mw}
              height={mh}
              transform={`rotate(${heading.current.next(c.id, c)} ${cx} ${cy})`}
            />
            <text
              x={cx}
              y={cy - mh / 2 - 6}
              textAnchor="middle"
              fontSize={16}
              fontWeight={600}
              fill="#131713"
            >
              {c.name.split(' ')[0]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Mapa ao vivo: Google Maps no estilo 17a quando há chave; sem ela, o mapa desenhado. */
export function CityMap(props: Parameters<typeof DrawnCityMap>[0]) {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
  return key ? (
    <GoogleCityMap {...props} apiKey={key} fallback={<DrawnCityMap {...props} />} />
  ) : (
    <DrawnCityMap {...props} />
  );
}
