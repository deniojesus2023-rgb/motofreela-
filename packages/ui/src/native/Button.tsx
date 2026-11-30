import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { fontFamily, palette, radius, sizes } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export type ButtonVariant =
  | 'primary'
  | 'dark'
  | 'inverse'
  | 'outline'
  | 'outlineLight'
  | 'dashed'
  | 'secondary'
  | 'ghost'
  | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconLeft?: IconName;
  /** Ícone em quadrado grafite à direita (ex.: "Continuar →"). */
  iconRight?: IconName;
  /** Pílula grafite à direita com texto limão (ex.: valor "R$ 15,26"). */
  trailing?: string;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

const heights: Record<ButtonSize, number> = {
  sm: sizes.buttonSm,
  md: sizes.button,
  lg: sizes.buttonLg,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  iconLeft,
  iconRight,
  trailing,
  loading,
  disabled,
  fullWidth = true,
  accessibilityHint,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;

  const look: Record<ButtonVariant, { bg: string; fg: string; border?: string; dashed?: boolean }> =
    {
      primary: { bg: colors.primary, fg: colors.onPrimary },
      dark: { bg: colors.text, fg: colors.primary },
      /** Grafite com texto branco (ex.: "Continuar com Apple"). */
      inverse: { bg: palette.graphite, fg: '#FFFFFF' },
      outline: { bg: 'transparent', fg: colors.text, border: colors.text },
      /** Contornado branco para fundo grafite (C1). */
      outlineLight: { bg: 'transparent', fg: '#FFFFFF', border: '#FFFFFF' },
      dashed: { bg: 'transparent', fg: colors.text, border: palette.placeholder, dashed: true },
      secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
      ghost: { bg: 'transparent', fg: colors.text },
      danger: { bg: colors.surface, fg: colors.error, border: colors.border },
    };
  const l =
    inactive && variant === 'primary'
      ? { bg: colors.fill, fg: colors.textSecondary }
      : look[variant];
  const hasSide = Boolean(iconRight || trailing);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={trailing ? `${label}, ${trailing}` : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      hitSlop={size === 'sm' ? 4 : 0}
      style={({ pressed }) => [
        styles.base,
        {
          height: heights[size],
          minHeight: sizes.touch,
          borderRadius: size === 'sm' ? radius.smPlus : size === 'lg' ? radius.mdPlus : radius.md,
          backgroundColor: l.bg,
          borderColor: 'border' in l ? l.border : undefined,
          borderWidth: 'border' in l && l.border ? 1.5 : 0,
          borderStyle: 'dashed' in l && l.dashed ? 'dashed' : 'solid',
          justifyContent: hasSide ? 'space-between' : 'center',
          paddingLeft: hasSide ? 20 : 16,
          paddingRight: hasSide ? 8 : 16,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          opacity: pressed ? 0.85 : inactive && variant !== 'primary' ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={l.fg} />
      ) : (
        <>
          <View style={styles.row}>
            {iconLeft ? <Icon name={iconLeft} size={18} color={l.fg} /> : null}
            <Text
              style={{
                color: l.fg,
                fontFamily: hasSide
                  ? fontFamily.display
                  : variant === 'primary'
                    ? fontFamily.bodyBold
                    : fontFamily.bodySemibold,
                fontSize: hasSide ? 16 : size === 'sm' ? 14 : 15,
              }}
            >
              {label}
            </Text>
          </View>
          {trailing ? (
            <View style={[styles.side, styles.trailing, { backgroundColor: palette.graphite }]}>
              <Text style={{ color: palette.lime, fontFamily: fontFamily.display, fontSize: 15 }}>
                {trailing}
              </Text>
            </View>
          ) : iconRight ? (
            <View
              style={[
                styles.side,
                { width: heights[size] - 16, backgroundColor: palette.graphite },
              ]}
            >
              <Icon name={iconRight} size={18} color={palette.lime} />
            </View>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export interface IconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: 'outline' | 'plain' | 'dark';
  badge?: boolean;
  size?: number;
}

/** Botão de ícone 44×44, raio 14 (voltar, fechar, notificações). */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'outline',
  badge,
  size = sizes.iconButton,
}: IconButtonProps) {
  const { colors, scheme } = useTheme();
  const bg =
    variant === 'dark'
      ? scheme === 'dark'
        ? colors.ink
        : palette.graphite
      : variant === 'plain'
        ? 'transparent'
        : colors.surface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconBtn,
        {
          width: size,
          height: size,
          backgroundColor: bg,
          borderColor: colors.border,
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Icon name={icon} size={20} color={variant === 'dark' ? palette.lime : colors.text} />
      {badge ? <View style={[styles.badgeDot, { borderColor: colors.surface }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  side: {
    alignSelf: 'stretch',
    marginVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trailing: { paddingHorizontal: 12 },
  iconBtn: { borderRadius: radius.smPlus, alignItems: 'center', justifyContent: 'center' },
  badgeDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: palette.error,
    borderWidth: 2,
  },
});
