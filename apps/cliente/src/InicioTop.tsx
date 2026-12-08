import { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { fontFamily } from '@motofreela/ui';
import { Avatar, Icon, Text } from '@motofreela/ui/native';
import type { OrderStatus } from '@motofreela/core';
import type { CourierInfo } from './orders';
import { images, visual } from './visual';

/** Proporção (altura/largura) das ilustrações dos dois cartões, já recortadas. */
const ART_RATIO = { enviar: 480 / 600, buscar: 460 / 600 } as const;

/** Pílulas do topo: cidade, tempo de coleta e (quando há empresa) o modo da conta. */
export function TopPills({
  city,
  pickupMin,
  mode,
  onMode,
}: {
  city: string | null;
  pickupMin: number | null;
  mode?: string;
  onMode?: () => void;
}) {
  return (
    <View style={s.pills}>
      {city ? (
        <View style={s.pill}>
          <Icon name="MapPin" size={14} color={visual.ink} />
          <Text style={s.pillText}>{city}</Text>
        </View>
      ) : null}
      {pickupMin != null ? (
        <View style={[s.pill, { backgroundColor: visual.soft }]}>
          <View style={s.dot} />
          <Text style={s.pillText}>Coleta em ~{pickupMin} min</Text>
        </View>
      ) : null}
      {onMode && mode ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Conta: ${mode}`}
          onPress={onMode}
          style={s.pill}
        >
          <Text style={s.pillText}>{mode} ▾</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Título mais longo dos dois cards: os dois usam o mesmo tamanho. */
const LONGEST_TITLE = 'Buscar pra mim'.length;

/** Tamanho do título que cabe em uma linha no card (padding de 14 de cada lado). */
function titleFit(w: number) {
  if (!w) return null;
  const size = Math.min(18, Math.floor((w - 28) / (LONGEST_TITLE * 0.53)));
  return { fontSize: Math.max(13, size), lineHeight: Math.max(13, size) + 4 };
}

function Tile({
  title,
  sub,
  art,
  ratio,
  side,
  primary,
  onPress,
}: {
  title: string;
  sub: string;
  art: ImageSourcePropType;
  ratio: number;
  side: 'left' | 'right';
  primary?: boolean;
  onPress: () => void;
}) {
  const [w, setW] = useState(0);
  // Arte um pouco menor que antes (o card ficou mais baixo): o título não fica por cima.
  const artW = Math.round(w * 0.96);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      onPress={onPress}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={({ pressed }) => [
        s.tile,
        { backgroundColor: primary ? visual.lime : visual.fill, opacity: pressed ? 0.9 : 1 },
      ]}
    >
      {w ? (
        <Image
          source={art}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
          style={[
            s.art,
            { width: artW, height: Math.round(artW * ratio) },
            side === 'left' ? { left: -Math.round(w * 0.06) } : { right: -Math.round(w * 0.06) },
          ]}
        />
      ) : null}
      <View style={s.tileText}>
        <Text style={[s.tileTitle, titleFit(w)]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.tileSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

/** "Bom dia" / "Boa tarde" / "Boa noite" pelo horário do aparelho. */
export function greetingWord(d = new Date()): string {
  const h = d.getHours();
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Saudação curta, sempre em uma linha (encolhe a letra em telas estreitas). */
export function Greeting({ name }: { name: string | null }) {
  const [w, setW] = useState(0);
  const first = (name ?? '').trim().split(/\s+/)[0] ?? '';
  const hello = `${greetingWord()}${first ? `, ${first}` : ''}!`;
  const ask = 'O que vamos levar?';
  // Largura estimada por letra (fonte do título ≈ 0,58 em; texto ≈ 0,5 em): o maior tamanho que cabe.
  const size = w
    ? ([20, 19, 18, 17, 16, 15, 14].find(
        (f) => hello.length * f * 0.58 + (ask.length + 1) * f * 0.5 <= w,
      ) ?? 14)
    : 20;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} testID="inicio-saudacao">
      <Text
        style={[s.greet, { fontSize: size, lineHeight: Math.round(size * 1.3) }]}
        numberOfLines={1}
      >
        {hello} <Text style={[s.greetSub, { fontSize: size - 1 }]}>{ask}</Text>
      </Text>
    </View>
  );
}

/** Texto do card de entrega em andamento, pela etapa do pedido. */
export function activeLine(
  status: OrderStatus,
  courier: string | null,
  minutes: number | null,
): { title: string; sub: string | null } {
  const who = courier?.split(' ')[0] ?? 'O motoboy';
  const eta = minutes != null ? ` · ~${minutes} min` : '';
  switch (status) {
    case 'aceita':
    case 'a_caminho_retirada':
      return { title: `${who} está indo buscar`, sub: 'A caminho da coleta' };
    case 'coletado':
    case 'em_transito':
      return { title: `${who} está levando`, sub: `A caminho da entrega${eta}` };
    case 'sem_profissionais':
      return { title: 'Nenhum motoboy livre agora', sub: 'Toque para tentar de novo' };
    default:
      return { title: 'Procurando um motoboy', sub: 'Leva poucos minutos' };
  }
}

/** Card da entrega em andamento: motoboy, etapa, tempo e destino. */
export function ActiveOrderCard({
  status,
  code,
  destination,
  courier,
  minutes,
  onPress,
}: {
  status: OrderStatus;
  code: string;
  destination: string;
  courier: CourierInfo | null;
  minutes: number | null;
  onPress: () => void;
}) {
  const line = activeLine(status, courier?.name ?? null, minutes);
  const searching = !courier;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Entrega em andamento. ${line.title}. Acompanhar`}
      onPress={onPress}
      testID="inicio-em-andamento"
      style={({ pressed }) => [s.active, { opacity: pressed ? 0.92 : 1 }]}
    >
      {searching ? (
        <View style={s.activeIcon}>
          <Icon name="Search" size={20} color={visual.ink} />
        </View>
      ) : (
        <Avatar url={courier.avatar} name={courier.name} size={44} tone="soft" />
      )}
      <View style={s.activeText}>
        <Text style={s.activeTitle} numberOfLines={1}>
          {line.title}
        </Text>
        <Text style={s.activeSub} numberOfLines={1}>
          {line.sub}
        </Text>
        <Text style={s.activeDest} numberOfLines={1}>
          #{code} · {destination}
        </Text>
      </View>
      <View style={s.activeBtn}>
        <Icon name="ChevronRight" size={20} color={visual.ink} />
      </View>
    </Pressable>
  );
}

/** Os dois blocos principais: Enviar (ação principal, limão) e Buscar pra mim. */
export function SendTiles({ onSend, onFetch }: { onSend: () => void; onFetch: () => void }) {
  return (
    <View style={s.tiles}>
      <Tile
        title="Enviar"
        sub="Daqui para lá"
        art={images.enviar}
        ratio={ART_RATIO.enviar}
        side="left"
        primary
        onPress={onSend}
      />
      <Tile
        title="Buscar pra mim"
        sub="De lá para cá"
        art={images.buscar}
        ratio={ART_RATIO.buscar}
        side="right"
        onPress={onFetch}
      />
    </View>
  );
}

/** Rastrear por código e agendar. */
export function TrackRow({
  onTrack,
  onSchedule,
}: {
  onTrack: (code: string) => void;
  onSchedule: () => void;
}) {
  const [code, setCode] = useState('');
  return (
    <View style={s.trackRow}>
      <View style={s.track}>
        <Icon name="Search" size={18} color={visual.sub} />
        <TextInput
          value={code}
          onChangeText={setCode}
          onSubmitEditing={() => code.trim() && onTrack(code.trim())}
          returnKeyType="search"
          autoCapitalize="characters"
          placeholder="Rastrear código"
          placeholderTextColor={visual.sub}
          accessibilityLabel="Rastrear código"
          style={s.trackInput}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Agendar"
        onPress={onSchedule}
        style={s.schedule}
      >
        <Icon name="Calendar" size={18} color={visual.ink} />
        <Text style={s.scheduleText}>Agendar</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 99,
    backgroundColor: visual.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillText: { fontFamily: fontFamily.bodyMedium, fontSize: 14, color: visual.ink },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: visual.green },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    height: 176,
    borderRadius: 22,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 14,
  },
  art: { position: 'absolute', top: -4 },
  tileText: { gap: 2 },
  tileTitle: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.5,
    color: visual.ink,
  },
  tileSub: { fontSize: 13, lineHeight: 17, color: visual.ink },
  greet: {
    fontFamily: fontFamily.display,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.4,
    color: visual.ink,
  },
  greetSub: { fontFamily: fontFamily.body, color: visual.sub, letterSpacing: 0 },
  active: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: visual.line,
    backgroundColor: visual.bg,
  },
  activeIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: visual.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeText: { flex: 1, minWidth: 0 },
  activeTitle: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
  activeSub: { fontSize: 13, color: visual.green, fontFamily: fontFamily.bodyMedium },
  activeDest: { fontSize: 12.5, color: visual.sub },
  activeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: visual.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackRow: { flexDirection: 'row', gap: 8 },
  track: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: visual.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  trackInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fontFamily.body,
    fontSize: 15,
    color: visual.ink,
    padding: 0,
    outlineWidth: 0,
  },
  schedule: {
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: visual.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  scheduleText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
});
