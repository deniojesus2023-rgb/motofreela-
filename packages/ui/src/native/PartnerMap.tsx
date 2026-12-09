import { useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Image as SvgImage, Path, Rect } from 'react-native-svg';
import { PARTNER_THEME, zoneSize, type DemandZone, type LatLng, type MapVariant } from '../../maps';
import { headingTracker, MOTINHA_SIZE, motinhaUri } from '../../maps/motinha';
import { PartnerGoogleMap } from './PartnerGoogleMap';
import { getMapsKey } from './Tracking';
import { LogoSymbol } from './Logo';
import { Text } from './Text';

export interface PartnerMapProps {
  variant: MapVariant;
  /** Posição do parceiro (centro do mapa). */
  me: LatLng | null;
  /** Ofertas abertas perto (retirada). */
  offers?: LatLng[];
  /** Muda a cada toque em "recentralizar". */
  recenter?: number;
  /** 'seta' = círculo branco com a seta (Início); 'simbolo' = símbolo; 'moto' = motinha. */
  pin?: 'moto' | 'simbolo' | 'seta';
  /** Altura do ponto do parceiro na tela (0 = topo, 1 = base). */
  focusY?: number;
  /** false = mapa parado (sem gestos). */
  interactive?: boolean;
  /** Áreas com mais pedidos: círculo verde claro com etiqueta. */
  zones?: DemandZone[];
}

/** Mapa em tela cheia do Início do parceiro (41a/41b). Sem chave do Google, mapa desenhado. */
export function PartnerMap({
  variant,
  me,
  offers = [],
  recenter = 0,
  pin = 'moto',
  focusY,
  interactive = true,
  zones = [],
}: PartnerMapProps) {
  const drawn = (
    <DrawnPartnerMap
      variant={variant}
      me={me}
      offers={offers}
      pin={pin}
      focusY={focusY ?? 0.45}
      zones={zones}
    />
  );
  const key = getMapsKey();
  if (Platform.OS !== 'web' || !key) return drawn;
  return (
    <PartnerGoogleMap
      apiKey={key}
      variant={variant}
      me={me}
      offers={offers}
      recenter={recenter}
      fallback={drawn}
      pin={pin}
      focusY={focusY ?? 0.42}
      interactive={interactive}
      zones={zones}
    />
  );
}

/** Gerador simples e fixo: o desenho das ruas é sempre o mesmo. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const VW = 370;
const VH = 824;
/** Pixels por km no mapa desenhado (ofertas a até ~1,6 km ficam visíveis). */
const PX_PER_KM = 110;

function DrawnPartnerMap({
  variant,
  me,
  offers,
  pin,
  focusY,
  zones = [],
}: Omit<PartnerMapProps, 'recenter' | 'interactive'> & { focusY: number }) {
  const t = PARTNER_THEME[variant];
  const [size, setSize] = useState({ w: VW, h: VH });
  const heading = useRef(headingTracker());
  const deg = me ? heading.current.next('me', me) : 0;
  // Quarteirões em grade: ruas brancas e quadras um pouco mais escuras que o fundo.
  const grid = useMemo(() => {
    const r = seeded(41);
    const xs = [-40, 62, 150, 288, 410];
    const ys = [-40, 150, 268, 440, 590, 720, 870];
    const blocks: { x: number; y: number; w: number; h: number }[] = [];
    for (let i = 0; i < xs.length - 1; i++)
      for (let j = 0; j < ys.length - 1; j++) {
        if (r() < 0.12) continue;
        const pad = 16;
        const x = xs[i]! + pad;
        const y = ys[j]! + pad;
        const w = xs[i + 1]! - xs[i]! - pad * 2;
        const h = ys[j + 1]! - ys[j]! - pad * 2;
        if (w > 20 && h > 20) blocks.push({ x, y, w, h });
      }
    const streets = [
      ...xs.slice(1, -1).map((x, i) => `M${x} -20 L${x + (i % 2 ? 6 : -4)} ${VH + 20}`),
      ...ys.slice(1, -1).map((y, i) => `M-20 ${y} L${VW + 20} ${y + (i % 2 ? -10 : 8)}`),
    ];
    return { blocks, streets };
  }, []);
  const cx = size.w / 2;
  const cy = size.h * focusY;
  const toScreen = (o: LatLng) => {
    if (!me) return null;
    const dx = (o.lng - me.lng) * 111.32 * Math.cos((me.lat * Math.PI) / 180) * PX_PER_KM;
    const dy = -(o.lat - me.lat) * 110.57 * PX_PER_KM;
    return { x: cx + dx, y: cy + dy };
  };
  const dots = (offers ?? [])
    .map(toScreen)
    .filter(
      (p): p is { x: number; y: number } =>
        p != null && p.x > 12 && p.x < size.w - 12 && p.y > 12 && p.y < size.h - 12,
    );
  const spots = zones
    .map((z) => ({ z, p: toScreen(z) }))
    .filter(
      (s): s is { z: DemandZone; p: { x: number; y: number } } =>
        s.p != null && s.p.x > -60 && s.p.x < size.w + 60 && s.p.y > -60 && s.p.y < size.h + 60,
    );
  const dark = variant === 'dark';

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: t.map.terrain }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      accessibilityLabel="Mapa perto de você"
      accessible
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${VW} ${VH}`}
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        <Rect width={VW} height={VH} fill={t.map.terrain} />
        {grid.blocks.map((k, i) => (
          <Rect key={i} x={k.x} y={k.y} width={k.w} height={k.h} rx={8} fill={t.map.block} />
        ))}
        {grid.streets.map((d) => (
          <Path key={d} d={d} stroke={t.map.street} strokeWidth={9} fill="none" />
        ))}
      </Svg>
      {/* Pontos e posição em coordenadas da tela (não escalam com o desenho). */}
      <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill} pointerEvents="none">
        {spots.map(({ z, p }, i) => (
          <Circle
            key={`z${i}`}
            cx={p.x}
            cy={p.y}
            r={zoneSize(z.strong) / 2 - 1}
            fill="#CBFA38"
            fillOpacity={dark ? 0.16 : 0.34}
            stroke={dark ? 'rgba(203,250,56,0.55)' : 'rgba(150,196,40,0.85)'}
            strokeWidth={2}
          />
        ))}
        {me && pin === 'seta' ? null : me && pin === 'simbolo' ? (
          <>
            <Circle cx={cx} cy={cy} r={46} fill="#CBFA38" opacity={t.halo[1]} />
            <Circle cx={cx} cy={cy} r={32} fill="#CBFA38" opacity={t.halo[0]} />
          </>
        ) : me ? (
          <>
            <Circle cx={cx} cy={cy} r={80} fill="#CBFA38" opacity={t.halo[1]} />
            <Circle cx={cx} cy={cy} r={48} fill="#CBFA38" opacity={t.halo[0]} />
          </>
        ) : null}
        {dots.map((d, i) => (
          <Circle key={`h${i}`} cx={d.x} cy={d.y} r={9} fill="#FFFFFF" opacity={0.12} />
        ))}
        {dots.map((d, i) => (
          <Circle
            key={`d${i}`}
            cx={d.x}
            cy={d.y}
            r={5.5}
            fill="#FFFFFF"
            stroke={t.offerStroke ?? undefined}
            strokeWidth={t.offerStroke ? 1 : 0}
          />
        ))}
      </Svg>
      {spots.map(({ z, p }, i) => (
        <View
          key={`zl${i}`}
          pointerEvents="none"
          testID="mapa-zona"
          style={[styles.zone, { left: p.x - 90, top: p.y - 15 }]}
        >
          <Text
            style={[
              styles.zoneText,
              !z.strong && {
                backgroundColor: dark ? '#151915' : '#FFFFFF',
                color: dark ? '#F4F6F2' : '#3B463C',
              },
            ]}
            numberOfLines={1}
          >
            {z.label}
          </Text>
        </View>
      ))}
      {me && pin === 'seta' ? (
        <View
          testID="mapa-parceiro"
          pointerEvents="none"
          style={[
            styles.arrow,
            { left: cx - 18, top: cy - 18, backgroundColor: dark ? '#151915' : '#FFFFFF' },
            Platform.OS === 'web'
              ? ({ boxShadow: '0 4px 14px rgba(19,23,19,.22)' } as object)
              : styles.arrowShadow,
          ]}
        >
          <Svg
            width={18}
            height={18}
            viewBox="0 0 24 24"
            style={{ transform: [{ rotate: `${deg}deg` }] }}
          >
            <Path d="M12 2 L20 21 L12 16.5 L4 21 Z" fill={dark ? '#F4F6F2' : '#2E3830'} />
          </Svg>
        </View>
      ) : me && pin === 'simbolo' ? (
        <View
          testID="mapa-parceiro"
          pointerEvents="none"
          style={[
            styles.pin,
            {
              left: cx - 25,
              top: cy - 25,
              borderColor: variant === 'dark' ? '#0C0F0C' : '#FFFFFF',
            },
          ]}
        >
          <LogoSymbol size={26} on="limao" />
        </View>
      ) : me ? (
        // A motinha vista de cima, virada para onde o parceiro está indo.
        <Svg
          testID="mapa-parceiro"
          width={size.w}
          height={size.h}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <G transform={`rotate(${deg} ${cx} ${cy})`}>
            <SvgImage
              href={motinhaUri}
              x={cx - MOTINHA_SIZE.w / 2}
              y={cy - MOTINHA_SIZE.h / 2}
              width={MOTINHA_SIZE.w}
              height={MOTINHA_SIZE.h}
            />
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  zone: { position: 'absolute', width: 180, alignItems: 'center' },
  zoneText: {
    backgroundColor: '#CBFA38',
    color: '#3B463C',
    borderRadius: 14,
    overflow: 'hidden',
    paddingHorizontal: 11,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: '700',
  },
  arrow: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowShadow: {
    shadowColor: '#131713',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  pin: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 4,
    backgroundColor: '#CBFA38',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
