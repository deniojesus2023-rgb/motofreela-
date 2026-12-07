import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { fontFamily } from '@motofreela/ui';
import { Icon, Text } from '@motofreela/ui/native';
import { visual } from './visual';

/** Marcador da retirada (anel) ou do destino (quadrado), em verde de traço. */
export function Marker({ kind }: { kind: 'from' | 'to' }) {
  return kind === 'from' ? <View style={s.ring} /> : <View style={s.square} />;
}

/** Campo somente leitura de retirada ou destino (cinza claro, com rótulo pequeno). */
export function PointBox({
  kind,
  label,
  value,
  placeholder,
  onPress,
  right,
  accessibilityLabel,
}: {
  kind: 'from' | 'to';
  label: string;
  value?: string | null;
  placeholder?: string;
  onPress?: () => void;
  right?: ReactNode;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel}
      disabled={!onPress}
      onPress={onPress}
      style={s.box}
    >
      <Marker kind={kind} />
      <View style={s.flex}>
        <Text style={s.label}>{label}</Text>
        <Text style={value ? s.value : s.placeholder} numberOfLines={1}>
          {value || placeholder}
        </Text>
      </View>
      {right}
    </Pressable>
  );
}

/** Campo ativo de busca: borda verde, rótulo pequeno e botão de limpar. */
export function PointSearch({
  kind,
  label,
  value,
  onChangeText,
}: {
  kind: 'from' | 'to';
  label: string;
  value: string;
  onChangeText: (v: string) => void;
}) {
  return (
    <View style={[s.box, s.active]}>
      <Marker kind={kind} />
      <View style={s.flex}>
        <Text style={s.label}>{label}</Text>
        <TextInput
          autoFocus
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel="Buscar rua, bairro ou comércio"
          placeholder="Rua, bairro ou comércio"
          placeholderTextColor="#8E978F"
          style={s.input}
        />
      </View>
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpar busca"
          hitSlop={10}
          onPress={() => onChangeText('')}
          style={s.clear}
        >
          <Icon name="X" size={14} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Linha de resultado: ícone em círculo, título forte, apoio e divisória a partir do texto. */
export function PlaceRow({
  icon,
  title,
  subtitle,
  last,
  onPress,
}: {
  icon: 'MapPin' | 'Bookmark' | 'House';
  title: string;
  subtitle: string;
  last?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={s.rowWrap}
    >
      <View style={s.circle}>
        <Icon name={icon} size={18} color={visual.ink} />
      </View>
      <View style={[s.rowBody, !last && s.rowLine]}>
        <Text style={s.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.rowSub} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  box: {
    minHeight: 56,
    borderRadius: 18,
    backgroundColor: visual.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  active: { backgroundColor: visual.bg, borderColor: visual.green },
  ring: { width: 10, height: 10, borderRadius: 99, borderWidth: 3, borderColor: visual.green },
  square: { width: 10, height: 10, borderRadius: 2, backgroundColor: visual.green },
  label: { fontSize: 12, lineHeight: 16, color: visual.sub },
  value: { fontFamily: fontFamily.bodyMedium, fontSize: 15, lineHeight: 20, color: visual.ink },
  placeholder: { fontSize: 15, lineHeight: 20, color: '#8E978F' },
  input: {
    fontFamily: fontFamily.bodyMedium,
    fontSize: 15,
    lineHeight: 20,
    color: visual.ink,
    padding: 0,
    outlineWidth: 0,
  },
  clear: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#8E978F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: visual.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, minWidth: 0, paddingVertical: 12, justifyContent: 'center' },
  rowLine: { borderBottomWidth: 1, borderBottomColor: visual.line },
  rowTitle: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 16,
    lineHeight: 22,
    color: visual.ink,
  },
  rowSub: { fontSize: 13, lineHeight: 18, color: visual.sub },
});

/** Botão principal lima (56px, raio 18), com rótulo à esquerda e detalhe à direita (seta ou valor). */
export function LimeButton({
  label,
  right,
  disabled,
  onPress,
}: {
  label: string;
  right?: ReactNode;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[lime.btn, disabled && lime.off]}
    >
      <Text style={lime.label}>{label}</Text>
      {right}
    </Pressable>
  );
}

const lime = StyleSheet.create({
  btn: {
    height: 56,
    borderRadius: 18,
    backgroundColor: visual.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  off: { opacity: 0.45 },
  label: { fontFamily: fontFamily.bodySemibold, fontSize: 17, color: visual.ink },
});

/** Rua e número, sem bairro (como nos campos de retirada e destino). */
export const streetLine = (p: { street: string; number?: string | null }) =>
  p.number ? `${p.street}, ${p.number}` : p.street;
