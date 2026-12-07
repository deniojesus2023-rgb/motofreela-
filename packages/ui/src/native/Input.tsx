import { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { fontFamily, fontSize, radius, sizes } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  /** Rótulo pequeno dentro do campo, acima do valor (padrão das telas). */
  label: string;
  helper?: string;
  error?: string;
  iconLeft?: IconName;
  multiline?: boolean;
}

export const Input = forwardRef<TextInput, InputProps>(function Input(
  { label, helper, error, iconLeft, multiline, onFocus, onBlur, ...rest },
  ref,
) {
  const { colors, palette: pal } = useTheme();
  const [focused, setFocused] = useState(false);
  // Visual do Cliente: campo preenchido, sem borda; foco com contorno verde.
  const filled = pal === 'cliente';
  const borderColor = error
    ? colors.error
    : filled
      ? focused
        ? '#8DB600'
        : 'transparent'
      : focused
        ? colors.text
        : colors.inputBorder;

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.box,
          {
            backgroundColor: filled && !focused ? colors.fill : colors.surface,
            borderColor,
            borderWidth: filled ? 2 : 1,
            borderRadius: filled ? 18 : radius.md,
            minHeight: multiline ? 96 : sizes.input,
          },
        ]}
      >
        {iconLeft ? <Icon name={iconLeft} size={18} color={colors.textSecondary} /> : null}
        <View style={styles.inner}>
          <Text variant="caption" tone="secondary">
            {label}
          </Text>
          <TextInput
            ref={ref}
            accessibilityLabel={label}
            accessibilityHint={error ?? helper}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.text}
            multiline={multiline}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[
              styles.input,
              { color: colors.text, textAlignVertical: multiline ? 'top' : 'center' },
            ]}
            {...rest}
          />
        </View>
      </View>
      {error || helper ? (
        <View style={styles.helper}>
          <Icon
            name={error ? 'CircleAlert' : 'Info'}
            size={14}
            color={error ? colors.error : colors.textSecondary}
          />
          <Text variant="caption" tone={error ? 'error' : 'secondary'} style={styles.flex}>
            {error ?? helper}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

export interface SwitchProps {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel: string;
}

/** Toggle 46×28 do design (não usa o Switch nativo para manter o visual idêntico). */
export function Switch({ value, onValueChange, accessibilityLabel }: SwitchProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      hitSlop={8}
      style={[styles.switch, { backgroundColor: value ? colors.text : colors.inputBorder }]}
    >
      <View
        style={[
          styles.knob,
          {
            backgroundColor: value ? colors.primary : '#FFFFFF',
            transform: [{ translateX: value ? 18 : 0 }],
          },
        ]}
      />
    </Pressable>
  );
}

export interface SegmentedProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel: string;
  /** "sm": 36 px (abas do Perfil 20c e Aparência). */
  size?: 'md' | 'sm';
}

/** Controle segmentado (combustível incluso/à parte, Aparência claro/escuro/sistema). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  size = 'md',
}: SegmentedProps<T>) {
  const sm = size === 'sm';
  const { colors, scheme } = useTheme();
  const selectedBg = scheme === 'dark' ? colors.bg : colors.surface;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.seg, sm && styles.segSm, { backgroundColor: colors.fill }]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[
              styles.segItem,
              sm && styles.segItemSm,
              { backgroundColor: on ? selectedBg : 'transparent' },
            ]}
          >
            <Text
              style={{
                fontFamily: sm ? fontFamily.bodySemibold : fontFamily.bodyBold,
                fontSize: sm ? 13 : fontSize.small,
                color: on ? colors.text : colors.textSecondary,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  inner: { flex: 1, gap: 2 },
  input: {
    // No navegador, o foco já aparece na borda da caixa; remove o anel padrão do input.
    outlineWidth: 0,
    fontFamily: fontFamily.bodyMedium,
    fontSize: fontSize.body,
    padding: 0,
    margin: 0,
    minHeight: 22,
  },
  helper: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingHorizontal: 4 },
  flex: { flex: 1 },
  switch: { width: 46, height: 28, borderRadius: 999, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 999 },
  seg: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: radius.sm },
  segItem: {
    flex: 1,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segSm: { borderRadius: 13, gap: 2 },
  segItemSm: { height: 36, borderRadius: 10 },
});
