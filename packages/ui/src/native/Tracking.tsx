import { useRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Image as SvgImage, Path, Polyline, Rect } from 'react-native-svg';
import { fontFamily, palette, radius } from '../tokens';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';
import { GoogleMapView } from './GoogleMap';
import { headingTracker, MOTINHA_SIZE, motinhaUri } from '../../maps/motinha';
import type { MapVariant, Padding } from '../../maps';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MiniMapProps {
  pickup?: LatLng | null;
  dropoff?: LatLng | null;
  courier?: LatLng | null;
  /** Motoboys online (Início). */
  others?: LatLng[];
  /** "dashed" para pedido cancelado / sem profissionais. */
  route?: 'solid' | 'dashed' | 'none';
  height?: number;
  rounded?: number;
  /** 17a (claro) ou 17c (escuro). Cliente e painel: sempre claro. */
  variant?: MapVariant;
  /** Caminho pelas ruas (fetchRoute); sem ele, a rota liga retirada e destino. */
  path?: LatLng[];
  /** Etiqueta abaixo do destino, ex.: "Chega às 09:12". */
  eta?: string | null;
  /** Arrastar e dar zoom (padrão: sim). */
  interactive?: boolean;
  /** Folga do enquadramento (ex.: altura da folha inferior em `bottom`). */
  padding?: Partial<Padding>;
  onPress?: () => void;
  /** Chips e botões por cima do mapa. */
  overlay?: ReactNode;
}

let mapsKey = '';
/** Chave do Google Maps (EXPO_PUBLIC_GOOGLE_MAPS_KEY). Sem chave, o mapa é desenhado. */
export function setMapsKey(key: string | undefined) {
  mapsKey = key ?? '';
}
export const getMapsKey = () => mapsKey;

/** Mapa da entrega: Google Maps no estilo da marca, ou o mapa desenhado (sem chave / nativo). */
export function MiniMap(props: MiniMapProps) {
  const { height = 240, rounded = 0, variant = 'light' } = props;
  const drawn = <DrawnMap {...props} />;
  if (Platform.OS !== 'web' || !mapsKey) {
    return props.overlay || props.onPress ? (
      <Pressable disabled={!props.onPress} onPress={props.onPress} style={{ position: 'relative' }}>
        {drawn}
        {props.overlay}
      </Pressable>
    ) : (
      drawn
    );
  }
  return (
    <GoogleMapView
      apiKey={mapsKey}
      variant={variant}
      pickup={props.pickup}
      dropoff={props.dropoff}
      courier={props.courier}
      others={props.others}
      route={props.route}
      path={props.path}
      eta={props.eta}
      height={height}
      rounded={rounded}
      interactive={props.interactive}
      padding={props.padding}
      onPress={props.onPress}
      overlay={props.overlay}
      fallback={drawn}
    />
  );
}

const W = 360;

/**
 * Mapa estilizado (como nas referências) com posições reais projetadas.
 * Será trocado por react-native-maps com Google quando houver chave (Etapa 10).
 */
function DrawnMap({
  pickup,
  dropoff,
  courier,
  others = [],
  route = 'solid',
  height = 240,
  rounded = 0,
}: MiniMapProps) {
  const heading = useRef(headingTracker());
  const deg = courier ? heading.current.next('courier', courier) : 0;
  const pts = [pickup, dropoff, courier, ...others].filter(Boolean) as LatLng[];
  const H = (W * height) / 360;
  const pad = 46;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats, -19.995);
  const maxLat = Math.max(...lats, -19.975);
  const minLng = Math.min(...lngs, -44.44);
  const maxLng = Math.max(...lngs, -44.415);
  const sx = (W - pad * 2) / Math.max(maxLng - minLng, 0.002);
  const sy = (H - pad * 2) / Math.max(maxLat - minLat, 0.002);
  const s = Math.min(sx, sy);
  const ox = (W - (maxLng - minLng) * s) / 2;
  const oy = (H - (maxLat - minLat) * s) / 2;
  const proj = (p: LatLng) => ({ x: ox + (p.lng - minLng) * s, y: oy + (maxLat - p.lat) * s });

  const a = pickup ? proj(pickup) : null;
  const b = dropoff ? proj(dropoff) : null;
  const c = courier ? proj(courier) : null;
  // Rota em "L" como nas telas (uma virada), da retirada ao destino.
  const routePts =
    a && b
      ? `${a.x},${a.y} ${b.x - (b.x - a.x) * 0.25},${a.y - (a.y - b.y) * 0.15} ${b.x - (b.x - a.x) * 0.2},${b.y} ${b.x},${b.y}`
      : '';

  return (
    <View
      style={{ height, borderRadius: rounded, overflow: 'hidden' }}
      accessibilityLabel="Mapa da entrega"
      accessible
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <Rect x={0} y={0} width={W} height={H} fill="#E6E9E2" />
        <G>
          {[
            [18, 14, 92, 58],
            [128, 10, 110, 48],
            [262, 22, 84, 70],
            [14, 104, 70, 86],
            [104, 92, 120, 64],
            [246, 118, 104, 56],
            [30, 214, 120, 70],
            [170, 182, 90, 92],
            [280, 196, 70, 84],
          ].map(([x, y, w, h], i) => (
            <Rect
              key={i}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={10}
              fill={i === 5 ? '#DDF3B0' : '#DCE0D8'}
            />
          ))}
        </G>
        <Path
          d={`M0 ${H * 0.3} L${W} ${H * 0.26} M0 ${H * 0.62} L${W} ${H * 0.66} M${W * 0.3} 0 L${W * 0.34} ${H} M${W * 0.68} 0 L${W * 0.72} ${H}`}
          stroke="#FFFFFF"
          strokeWidth={14}
        />
        {route !== 'none' && routePts ? (
          <Polyline
            points={routePts}
            fill="none"
            stroke={palette.graphite}
            strokeWidth={route === 'dashed' ? 4 : 5}
            strokeDasharray={route === 'dashed' ? '2 8' : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={route === 'dashed' ? 0.55 : 1}
          />
        ) : null}
        {others.map((p, i) => {
          const q = proj(p);
          return (
            <Rect
              key={i}
              x={q.x - 6}
              y={q.y - 6}
              width={12}
              height={12}
              rx={4}
              fill={palette.graphite}
              stroke={palette.lime}
              strokeWidth={2.5}
            />
          );
        })}
        {a ? (
          <G>
            <Circle cx={a.x} cy={a.y} r={16} fill={palette.lime} opacity={0.45} />
            <Circle
              cx={a.x}
              cy={a.y}
              r={9}
              fill="#FFFFFF"
              stroke={palette.graphite}
              strokeWidth={5}
            />
          </G>
        ) : null}
        {b ? (
          <Rect
            x={b.x - 9}
            y={b.y - 9}
            width={18}
            height={18}
            rx={5}
            fill={palette.lime}
            stroke={palette.graphite}
            strokeWidth={4}
          />
        ) : null}
        {c ? (
          // A motinha vista de cima, virada para onde ele está indo.
          <G transform={`rotate(${deg} ${c.x} ${c.y})`}>
            <SvgImage
              href={motinhaUri}
              x={c.x - MOTINHA_SIZE.w / 2}
              y={c.y - MOTINHA_SIZE.h / 2}
              width={MOTINHA_SIZE.w}
              height={MOTINHA_SIZE.h}
              testID="mapa-motinha"
            />
          </G>
        ) : null}
      </Svg>
    </View>
  );
}

/** Retirada (anel) → destino (quadrado limão). */
export function RouteSummary({ pickup, dropoff }: { pickup: string; dropoff: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.route}>
      <View style={styles.routeRow}>
        <View style={[styles.ring, { borderColor: colors.text }]} />
        <Text variant="small" style={styles.flex} numberOfLines={1}>
          {pickup}
        </Text>
      </View>
      <View style={styles.routeRow}>
        <View style={styles.square} />
        <Text variant="small" style={styles.flex} numberOfLines={1}>
          {dropoff}
        </Text>
      </View>
    </View>
  );
}

/** Barra de progresso do acompanhamento (5 segmentos). */
export function TrackProgress({
  done,
  tone = 'dark',
}: {
  done: number;
  tone?: 'dark' | 'success' | 'muted';
}) {
  const { colors, palette: pal } = useTheme();
  const cliente = pal === 'cliente';
  const on = tone === 'success' ? palette.success : cliente ? '#8DB600' : colors.text;
  return (
    <View style={styles.progress} accessibilityLabel={`${done} de 5 etapas`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <View
          key={i}
          style={[
            styles.seg,
            { backgroundColor: tone !== 'muted' && i < done ? on : colors.inputBorder },
          ]}
        />
      ))}
    </View>
  );
}

/** Selo de tempo estimado ("6 min"). */
export function EtaBadge({ minutes }: { minutes: number }) {
  return (
    <View style={styles.eta} accessibilityLabel={`${minutes} minutos`}>
      <Text style={styles.etaNum}>{minutes}</Text>
      <Text style={styles.etaMin}>min</Text>
    </View>
  );
}

export interface CourierCardProps {
  name: string;
  rating: number;
  deliveries: number;
  vehicle?: string | null;
  plate?: string | null;
  onChat?: () => void;
  onCall?: () => void;
}

export function CourierCard({
  name,
  rating,
  deliveries,
  vehicle,
  plate,
  onChat,
  onCall,
}: CourierCardProps) {
  const { colors, palette: pal } = useTheme();
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  if (pal === 'cliente') {
    const sub = [
      `${rating.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`,
      vehicle?.split(' ')[0],
      plate,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <View style={styles.courier}>
        <View style={[styles.cAvatar, { backgroundColor: colors.fill }]}>
          <Text style={[styles.cAvatarText, { color: colors.text }]}>{initials}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={[styles.cName, { color: colors.text }]}>{name}</Text>
          <Text style={[styles.cSub, { color: colors.textSecondary }]} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        {onChat ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mensagem"
            onPress={onChat}
            style={[styles.cRound, { backgroundColor: colors.fill }]}
          >
            <Icon name="MessageCircle" size={19} color={colors.text} />
          </Pressable>
        ) : null}
        {onCall ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ligar"
            onPress={onCall}
            style={[styles.cRound, { backgroundColor: colors.fill }]}
          >
            <Icon name="Phone" size={19} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <View style={styles.courier}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials}</Text>
        <View style={styles.verified}>
          <Icon name="Check" size={11} color={palette.graphite} strokeWidth={3} />
        </View>
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong">{name}</Text>
        <View style={styles.inline}>
          <Icon name="Star" size={13} color={palette.warning} fill={palette.warning} />
          <Text variant="caption" tone="tertiary">
            {rating.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
            · {deliveries.toLocaleString('pt-BR')} entregas
          </Text>
        </View>
        {vehicle || plate ? (
          <View style={styles.inline}>
            {vehicle ? (
              <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flexShrink}>
                {vehicle}
              </Text>
            ) : null}
            {plate ? (
              <View style={[styles.plate, { borderColor: colors.text }]}>
                <Text style={styles.plateText}>{plate}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      {onChat ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mensagem"
          onPress={onChat}
          style={[styles.round, { borderColor: colors.text }]}
        >
          <Icon name="MessageCircle" size={18} />
        </Pressable>
      ) : null}
      {onCall ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ligar"
          onPress={onCall}
          style={[styles.round, styles.call]}
        >
          <Icon name="Phone" size={18} color={palette.lime} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Código de entrega para o cliente mostrar ao motoboy. */
export function SecurityCodeCard({ code }: { code: string }) {
  const { colors, palette: pal } = useTheme();
  if (pal === 'cliente') {
    return (
      <View
        style={[styles.cCode, { backgroundColor: colors.primarySoft }]}
        accessibilityLabel={`Código de entrega ${code.split('').join(' ')}`}
      >
        <Text style={[styles.cCodeText, { color: colors.textSecondary }]}>
          Quem recebe informa este código ao motoboy
        </Text>
        <View style={styles.cCodePill}>
          <Text style={[styles.cCodeDigits, { color: colors.text }]}>{code}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.codeCard}>
      <View style={styles.codeHead}>
        <View style={styles.inline}>
          <Icon name="ShieldCheck" size={18} color={palette.graphite} />
          <Text variant="bodyStrong" color={palette.graphite}>
            Código de entrega
          </Text>
        </View>
        <Text variant="caption" color={palette.graphite} style={styles.codeNote}>
          Destinatário também recebeu
        </Text>
      </View>
      <View style={styles.codeDigits} accessibilityLabel={`Código ${code.split('').join(' ')}`}>
        {code.split('').map((d, i) => (
          <View key={i} style={styles.digit}>
            <Text style={styles.digitText}>{d}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Estrelas de 1 a 5. */
export function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { colors, palette: pal } = useTheme();
  const cliente = pal === 'cliente';
  return (
    <View
      style={styles.stars}
      accessibilityRole="adjustable"
      accessibilityLabel={`Nota ${value} de 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          onPress={() => onChange(n)}
          accessibilityRole="button"
          accessibilityLabel={`${n} estrela${n > 1 ? 's' : ''}`}
          hitSlop={4}
        >
          <Icon
            name="Star"
            size={cliente ? 38 : 34}
            color={
              cliente
                ? n <= value
                  ? '#8DB600'
                  : colors.text
                : n <= value
                  ? palette.warning
                  : colors.inputBorder
            }
            fill={
              cliente
                ? n <= value
                  ? '#CBFA38'
                  : 'none'
                : n <= value
                  ? palette.warning
                  : colors.inputBorder
            }
          />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cAvatarText: { fontFamily: fontFamily.display, fontSize: 15 },
  cName: { fontFamily: fontFamily.display, fontSize: 17 },
  cSub: { fontSize: 13, marginTop: 1 },
  cRound: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cCode: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18 },
  cCodeText: { flex: 1, fontSize: 14, lineHeight: 20 },
  cCodePill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  cCodeDigits: {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontWeight: '700',
    fontSize: 28,
    letterSpacing: 4,
  },
  chips: { position: 'absolute', left: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 8,
    backgroundColor: palette.lime,
    borderWidth: 1.5,
    borderColor: palette.graphite,
  },
  mapBtn: {
    minWidth: 44,
    height: 44,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  route: { gap: 10 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ring: { width: 12, height: 12, borderRadius: 999, borderWidth: 3 },
  square: {
    width: 12,
    height: 12,
    borderRadius: 3,
    backgroundColor: palette.lime,
    borderWidth: 2,
    borderColor: palette.graphite,
  },
  progress: { flexDirection: 'row', gap: 6 },
  seg: { flex: 1, height: 4, borderRadius: 999 },
  eta: {
    width: 48,
    height: 48,
    borderRadius: radius.smPlus,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etaNum: { fontFamily: fontFamily.display, fontSize: 18, lineHeight: 20, color: palette.graphite },
  etaMin: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 12,
    lineHeight: 14,
    color: palette.graphite,
  },
  courier: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.smPlus,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fontFamily.display, fontSize: 16, color: palette.lime },
  verified: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 7,
    backgroundColor: palette.lime,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plate: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1 },
  plateText: { fontFamily: fontFamily.bodySemibold, fontSize: 12, letterSpacing: 0.5 },
  round: {
    width: 44,
    height: 44,
    borderRadius: radius.smPlus,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  call: { backgroundColor: palette.graphite, borderColor: palette.graphite },
  codeCard: { backgroundColor: palette.limeSoft, borderRadius: radius.lg, padding: 14, gap: 12 },
  codeHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  codeNote: { flexShrink: 1, textAlign: 'right' },
  codeDigits: { flexDirection: 'row', gap: 8 },
  digit: {
    flex: 1,
    height: 56,
    borderRadius: radius.smPlus,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitText: { fontFamily: fontFamily.display, fontSize: 26, color: palette.graphite },
  stars: { flexDirection: 'row', gap: 10 },
});

/** Chips por cima do mapa (canto inferior esquerdo): "● 4 disponíveis", "Coleta ~6 min". */
export function MapChips({
  items,
  variant = 'light',
  corner = 'bottomLeft',
}: {
  items: { label: string; dot?: boolean }[];
  variant?: MapVariant;
  corner?: 'bottomLeft' | 'topLeft';
}) {
  const dark = variant === 'dark';
  return (
    <View
      pointerEvents="none"
      style={[styles.chips, corner === 'topLeft' ? { top: 12 } : { bottom: 12 }]}
    >
      {items.map((c) => (
        <View
          key={c.label}
          style={[styles.chip, { backgroundColor: dark ? '#1C211C' : '#FFFFFF' }]}
        >
          {c.dot ? <View style={styles.chipDot} /> : null}
          <Text
            variant="small"
            style={{ fontFamily: fontFamily.bodySemibold }}
            color={dark ? '#FFFFFF' : palette.graphite}
          >
            {c.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Botão quadrado por cima do mapa (voltar, #MF-XXXX): 44 px, raio 14. */
export function MapButton({
  variant = 'light',
  label,
  icon,
  onPress,
  accessibilityLabel,
}: {
  variant?: MapVariant;
  label?: string;
  icon?: 'ArrowLeft' | 'X';
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const dark = variant === 'dark';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={!onPress}
      onPress={onPress}
      style={[
        styles.mapBtn,
        { backgroundColor: dark ? '#1C211C' : '#FFFFFF', paddingHorizontal: label ? 14 : 0 },
      ]}
    >
      {icon ? <Icon name={icon} size={20} color={dark ? '#FFFFFF' : palette.graphite} /> : null}
      {label ? (
        <Text
          variant="small"
          style={{ fontFamily: fontFamily.bodySemibold }}
          color={dark ? '#FFFFFF' : palette.graphite}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}
