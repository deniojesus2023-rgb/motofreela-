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
import { Icon, Text } from '@motofreela/ui/native';
import { images, visual } from './visual';

const HAND_RATIO = 344 / 540;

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

function Tile({
  title,
  sub,
  art,
  side,
  primary,
  onPress,
}: {
  title: string;
  sub: string;
  art: ImageSourcePropType;
  side: 'left' | 'right';
  primary?: boolean;
  onPress: () => void;
}) {
  const [w, setW] = useState(0);
  const artW = Math.round(w * 1.02);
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
            { width: artW, height: Math.round(artW * HAND_RATIO) },
            side === 'left' ? { left: -Math.round(w * 0.04) } : { right: -Math.round(w * 0.04) },
          ]}
        />
      ) : null}
      <View style={s.tileText}>
        <Text style={s.tileTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.tileSub} numberOfLines={1}>
          {sub}
        </Text>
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
        side="left"
        primary
        onPress={onSend}
      />
      <Tile
        title="Buscar pra mim"
        sub="De lá para cá"
        art={images.buscar}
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
    height: 168,
    borderRadius: 24,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 14,
  },
  art: { position: 'absolute', top: 2 },
  tileText: { gap: 2 },
  tileTitle: {
    fontFamily: fontFamily.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: visual.ink,
  },
  tileSub: { fontSize: 13.5, lineHeight: 18, color: visual.ink },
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
