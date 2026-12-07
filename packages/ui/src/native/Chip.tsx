import { Pressable, StyleSheet, View } from 'react-native';
import { fontFamily, palette, radius, statusTone, type StatusTone } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ChipProps {
  label: string;
  icon?: IconName;
  selected?: boolean;
  onPress?: () => void;
  size?: 'md' | 'sm';
}

/** Chip selecionável (categorias, filtros, tags de avaliação). Ativo = grafite. */
export function Chip({ label, icon, selected, onPress, size = 'md' }: ChipProps) {
  const { colors, scheme, palette: pal } = useTheme();
  // Estilo 42a (Parceiro): selecionado sempre verde-limão com texto grafite.
  const lime = scheme === 'dark' || pal === 'parceiro';
  // Visual refinado (Cliente): selecionado em verde suave, os demais em cinza claro, sem borda.
  const soft = pal === 'cliente';
  const activeBg = soft ? colors.primarySoft : lime ? palette.lime : palette.graphite;
  const activeFg = soft ? colors.text : lime ? palette.graphite : '#FFFFFF';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { selected: !!selected } : undefined}
      onPress={onPress}
      hitSlop={size === 'sm' ? 4 : 1}
      style={({ pressed }) => [
        styles.chip,
        size === 'sm' ? styles.sm : styles.md,
        {
          backgroundColor: selected ? activeBg : soft ? colors.fill : colors.surface,
          borderColor: selected ? activeBg : soft ? colors.fill : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? activeFg : colors.text} /> : null}
      <Text
        style={{
          fontFamily: selected ? fontFamily.bodySemibold : fontFamily.bodyMedium,
          fontSize: size === 'sm' ? 13 : 14,
          color: selected ? activeFg : colors.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export interface BadgeProps {
  label: string;
  tone?: StatusTone;
  /** Ponto colorido antes do texto. */
  dot?: boolean;
  icon?: IconName;
}

/** Selo de status. Texto sempre escuro sobre fundo claro, nos dois modos. */
export function Badge({ label, tone = 'neutral', dot, icon }: BadgeProps) {
  const t = statusTone[tone];
  return (
    <View accessibilityRole="text" style={[styles.badge, { backgroundColor: t.bg }]}>
      {dot ? <View style={[styles.dot, { backgroundColor: t.fg }]} /> : null}
      {icon ? <Icon name={icon} size={13} color={t.fg} strokeWidth={2} /> : null}
      <Text
        style={{ fontFamily: fontFamily.bodySemibold, fontSize: 12, lineHeight: 16, color: t.fg }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  md: { height: 42, paddingLeft: 12, paddingRight: 14, borderRadius: radius.smPlus },
  sm: { height: 36, paddingHorizontal: 12, borderRadius: 12 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  dot: { width: 6, height: 6, borderRadius: 999 },
});
