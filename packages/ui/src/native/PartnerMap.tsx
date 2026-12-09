import { useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Image as SvgImage,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { PARTNER_THEME, type DemandZone, type LatLng, type MapVariant } from '../../maps';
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
  /** 'simbolo' = círculo verde-limão com o símbolo (Início 50); 'moto' = motinha. */
  pin?: 'moto' | 'simbolo';
  /** Altura do ponto do parceiro na tela (0 = topo, 1 = base). */
  focusY?: number;
  /** false = mapa parado (sem gestos). */
  interactive?: boolean;
  /** Áreas com mais pedidos: mancha verde suave com etiqueta. */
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
  const streets = useMemo(() => {
    const r = seeded(41);
    return Array.from({ length: 48 }, () => {
      const x = r() * VW;
      const y = r() * VH;
      const a = r() * Math.PI;
      const len = 80 + r() * 180;
      return {
        d: `M${x.toFixed(0)} ${y.toFixed(0)} L${(x + Math.cos(a) * len).toFixed(0)} ${(y + Math.sin(a) * len).toFixed(0)}`,
        w: 2 + r() * 2,
      };
    });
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
  const glow = variant === 'dark' ? 0.32 : 0.55;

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
        {[
          [40, 330, 46, 38],
          [150, 470, 32, 26],
          [300, 560, 48, 40],
          [200, 650, 36, 30],
          [330, 160, 40, 30],
          [30, 700, 30, 40],
        ].map(([x, y, w, h], i) => (
          <Rect key={i} x={x} y={y} width={w} height={h} rx={6} fill={t.map.park} opacity={0.9} />
        ))}
        {streets.map((s, i) => (
          <Path
            key={i}
            d={s.d}
            stroke={t.map.street}
            strokeWidth={s.w}
            strokeLinecap="round"
            fill="none"
          />
        ))}
        {[
          'M-20 380 C80 360 180 420 400 380',
          'M100 -10 C120 200 90 500 170 860',
          'M300 -10 C280 300 200 520 150 860',
          'M-20 620 C120 580 240 660 400 600',
          'M-20 160 L400 250',
        ].map((d) => (
          <Path
            key={d}
            d={d}
            stroke={t.map.avenue}
            strokeWidth={7}
            strokeLinecap="round"
            fill="none"
          />
        ))}
      </Svg>
      {/* Pontos e posição em coordenadas da tela (não escalam com o desenho). */}
      <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="zona" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#CBFA38" stopOpacity={glow} />
            <Stop offset="1" stopColor="#CBFA38" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {spots.map(({ p }, i) => (
          <Circle key={`z${i}`} cx={p.x} cy={p.y} r={110} fill="url(#zona)" />
        ))}
        {me && pin === 'simbolo' ? (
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
          style={[styles.zone, { left: p.x - 90, top: p.y - 14 }]}
        >
          <Text style={styles.zoneText} numberOfLines={1}>
            {z.label}
          </Text>
        </View>
      ))}
      {me && pin === 'simbolo' ? (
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
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 12.5,
    fontWeight: '700',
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
