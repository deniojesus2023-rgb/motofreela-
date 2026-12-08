import { useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { fontFamily } from '@motofreela/ui';
import { Icon, Text, type IconName } from '@motofreela/ui/native';
import { images, visual } from './visual';

const lift = Platform.OS === 'web' ? ({ boxShadow: visual.shadowCss } as object) : visual.shadow;

/** Título da home, com o grifo verde-limão sob "a entrega?". */
export function InicioTitle() {
  return (
    <View style={s.titleWrap}>
      <Text style={s.title} accessibilityRole="header">
        Para onde vai
      </Text>
      <View style={s.marked}>
        <View style={s.mark} />
        <Text style={s.title}>a entrega?</Text>
      </View>
    </View>
  );
}

/** Retirada, destino e quando: o ponto de partida do pedido. */
export function Composer({
  pickup,
  onDestino,
  onAgendar,
}: {
  pickup: string | null;
  onDestino: () => void;
  onAgendar: () => void;
}) {
  return (
    <View style={[s.composer, lift]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Trocar a retirada"
        onPress={onDestino}
        style={[s.stop, { height: 56 }]}
      >
        <View style={s.ring} />
        <View style={s.flex}>
          <Text style={s.small}>Retirada</Text>
          <Text style={s.pickup} numberOfLines={1}>
            {pickup ?? 'De onde sai?'}
          </Text>
        </View>
        <Text style={s.trocar}>Trocar</Text>
        <View style={s.connector} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Informar destino"
        onPress={onDestino}
        style={[s.stop, s.to]}
      >
        <View style={s.square} />
        <Text style={s.destino}>Informar destino</Text>
        <View style={s.go}>
          <Icon name="ArrowRight" size={22} color={visual.ink} strokeWidth={2} />
        </View>
      </Pressable>
      <View style={s.when}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Entrega agora"
          onPress={onDestino}
          style={s.whenItem}
        >
          <Icon name="Clock" size={16} color={visual.ink} />
          <Text style={s.whenText}>Agora ▾</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agendar entrega"
          onPress={onAgendar}
          style={s.whenItem}
        >
          <Icon name="CalendarDays" size={16} color={visual.sub} />
          <Text style={[s.whenText, { color: visual.sub }]}>Agendar</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Atalho de endereço favorito: ilustração 3D (Casa, Trabalho) ou ícone. */
export function PlaceChip({
  label,
  address,
  onPress,
}: {
  label: string;
  address: string;
  onPress: () => void;
}) {
  const key = label.toLowerCase();
  const art = key === 'casa' ? images.casa : key === 'trabalho' ? images.trabalho : null;
  const fallback: IconName = 'MapPin';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${address}`}
      onPress={onPress}
      style={s.place}
    >
      {art ? (
        <Image
          source={art}
          resizeMode="contain"
          style={s.placeArt}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[s.placeSlot, s.placeIcon]}>
          <Icon name={fallback} size={20} color={visual.ink} />
        </View>
      )}
      <View style={s.flex}>
        <Text style={s.placeTitle} numberOfLines={1}>
          {label}
        </Text>
        <Text style={s.address} numberOfLines={1}>
          {address}
        </Text>
      </View>
    </Pressable>
  );
}

const GAP = 10;

/** Um serviço de "Mais serviços": ilustração redonda com o nome embaixo. */
function Service({
  label,
  art,
  size,
  onPress,
}: {
  label: string;
  art: ImageSourcePropType;
  size: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.service, pressed && s.pressed]}
    >
      <Image
        source={art}
        resizeMode="contain"
        style={{ width: size, height: size }}
        accessibilityIgnoresInvertColors
      />
      <Text style={s.serviceLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** "Mais serviços": três atalhos com ilustração redonda (comida, retirar compra, motoboy por turno). */
export function MoreServices({
  onFood,
  onSchedule,
  onShift,
}: {
  onFood: () => void;
  onSchedule: () => void;
  onShift: () => void;
}) {
  // Tamanho do círculo pela largura disponível: três por linha, um pouco menores (no máximo 104 px).
  const [w, setW] = useState(0);
  const size = Math.min(104, Math.floor(((w - GAP * 2) / 3) * 0.86));
  return (
    <View style={s.services} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <>
          <Service label="Pedir comida" art={images.hamburguer} size={size} onPress={onFood} />
          <Service label="Agendar" art={images.agendar} size={size} onPress={onSchedule} />
          <Service label="Motoboy por turno" art={images.motoboy} size={size} onPress={onShift} />
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  services: { flexDirection: 'row', gap: GAP, minHeight: 130 },
  service: { flex: 1, alignItems: 'center', gap: 8 },
  pressed: { opacity: 0.85 },
  serviceLabel: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: -0.2,
    color: visual.ink,
    textAlign: 'center',
  },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  cityName: { fontSize: 13, color: visual.sub },
  modePill: {
    marginLeft: 8,
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 99,
    backgroundColor: visual.fill,
    justifyContent: 'center',
  },
  modeText: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: visual.ink },
  flex: { flex: 1, minWidth: 0 },
  small: { fontSize: 13, lineHeight: 18, color: visual.sub },
  titleWrap: { marginTop: 14, alignSelf: 'flex-start' },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -1.4,
    color: visual.ink,
  },
  marked: { alignSelf: 'flex-start' },
  mark: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 24,
    height: 9,
    backgroundColor: visual.lime,
  },
  composer: {
    backgroundColor: visual.bg,
    borderWidth: 1,
    borderColor: visual.line,
    borderRadius: 24,
    padding: 6,
  },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 8 },
  to: { height: 68, backgroundColor: visual.fill, borderRadius: 18 },
  ring: {
    width: 10,
    height: 10,
    borderRadius: 99,
    borderWidth: 3,
    borderColor: visual.green,
  },
  square: { width: 10, height: 10, borderRadius: 2, backgroundColor: visual.green },
  connector: {
    position: 'absolute',
    left: 19,
    top: 36,
    height: 32,
    width: 1.5,
    backgroundColor: visual.connector,
  },
  pickup: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 16,
    lineHeight: 22,
    color: visual.ink,
  },
  trocar: { fontSize: 13, color: visual.sub, paddingRight: 8 },
  destino: {
    flex: 1,
    fontFamily: fontFamily.display,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.45,
    color: visual.ink,
  },
  go: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: visual.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  when: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 0,
  },
  whenItem: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36 },
  whenText: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: visual.ink },
  place: {
    flex: 1,
    minWidth: 0,
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 8,
    paddingRight: 6,
    borderRadius: 20,
    backgroundColor: visual.fill,
  },
  placeSlot: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  placeArt: { width: 40, height: 40 },
  address: { fontSize: 11.5, lineHeight: 16, color: visual.sub },
  placeIcon: {
    borderRadius: 14,
    backgroundColor: visual.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeTitle: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 14,
    lineHeight: 20,
    color: visual.ink,
  },
});

/** Cidade e modo da conta (Pessoal ou empresa). */
export function CityRow({
  city,
  mode,
  onMode,
}: {
  city: string | null;
  mode: string;
  onMode?: () => void;
}) {
  return (
    <View style={s.cityRow}>
      {city ? (
        <>
          <Icon name="MapPin" size={14} color={visual.sub} />
          <Text style={s.cityName}>{city}</Text>
        </>
      ) : null}
      <Pressable
        accessibilityRole={onMode ? 'button' : 'text'}
        accessibilityLabel={`Conta: ${mode}`}
        disabled={!onMode}
        onPress={onMode}
        hitSlop={8}
        style={s.modePill}
      >
        <Text style={s.modeText}>
          {mode}
          {onMode ? ' ▾' : ''}
        </Text>
      </Pressable>
    </View>
  );
}
