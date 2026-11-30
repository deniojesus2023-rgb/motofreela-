import { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { fontFamily, palette, radius } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

// ─── Código de 6 dígitos + teclado ──────────────────────────────────────────

export interface CodeInputProps {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  /** "erro" pinta as caixas de vermelho; "ok" de verde. */
  state?: 'normal' | 'erro' | 'ok';
  hint?: string;
}

/** Caixas do código. Aceita digitação física/colar (input invisível) e o teclado da tela. */
export function CodeInput({ value, onChange, length = 6, state = 'normal', hint }: CodeInputProps) {
  const { colors } = useTheme();
  const ref = useRef<TextInput>(null);
  useEffect(() => {
    if (Platform.OS === 'web') ref.current?.focus();
  }, []);
  const border = state === 'erro' ? colors.error : state === 'ok' ? colors.success : colors.text;
  return (
    <View style={styles.codeWrap}>
      <Pressable
        onPress={() => ref.current?.focus()}
        style={styles.codeRow}
        accessibilityRole="none"
      >
        {Array.from({ length }, (_, i) => {
          const ch = value[i];
          const active = i === value.length && state === 'normal';
          return (
            <View
              key={i}
              style={[
                styles.codeBox,
                {
                  backgroundColor: colors.surface,
                  borderColor:
                    state !== 'normal' && value.length === length
                      ? border
                      : active
                        ? colors.text
                        : colors.inputBorder,
                  borderWidth: active || (state !== 'normal' && value.length === length) ? 1.5 : 1,
                },
              ]}
            >
              <Text style={styles.codeChar}>{ch ?? ''}</Text>
            </View>
          );
        })}
        <TextInput
          ref={ref}
          value={value}
          onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={length}
          accessibilityLabel={`Código de ${length} números`}
          caretHidden
          showSoftInputOnFocus={false}
          style={styles.hiddenInput}
        />
      </Pressable>
      {hint ? (
        <Text
          variant="small"
          tone={state === 'erro' ? 'error' : state === 'ok' ? 'success' : 'secondary'}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** Teclado numérico da tela (1–9, 0 e apagar), como nas referências. */
export function Keypad({ onKey, disabled }: { onKey: (k: string) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  return (
    <View style={styles.keypad}>
      {keys.map((k, i) =>
        k === '' ? (
          <View key={i} style={styles.key} />
        ) : (
          <Pressable
            key={i}
            disabled={disabled}
            onPress={() => onKey(k)}
            accessibilityRole="button"
            accessibilityLabel={k === 'del' ? 'Apagar' : k}
            style={({ pressed }) => [
              styles.key,
              {
                backgroundColor: k === 'del' ? 'transparent' : colors.fill,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            {k === 'del' ? (
              <Icon name="Delete" size={22} />
            ) : (
              <Text style={styles.keyText}>{k}</Text>
            )}
          </Pressable>
        ),
      )}
    </View>
  );
}

// ─── Escolhas ───────────────────────────────────────────────────────────────

export interface RadioCardProps {
  title: string;
  description: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}

/** Cartão de opção (A2 — escolha do perfil). */
export function RadioCard({ title, description, icon, selected, onPress }: RadioCardProps) {
  const { colors, scheme } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}. ${description}`}
      onPress={onPress}
      style={[
        styles.radioCard,
        {
          backgroundColor: selected ? colors.primarySoft : colors.surface,
          borderColor: selected ? colors.text : colors.border,
          borderWidth: selected ? 1.5 : 1,
        },
      ]}
    >
      <View style={[styles.radioIcon, { backgroundColor: selected ? palette.lime : colors.fill }]}>
        <Icon name={icon} size={20} color={selected ? palette.graphite : colors.text} />
      </View>
      <View style={styles.flex}>
        <Text
          variant="bodyStrong"
          color={selected && scheme === 'light' ? palette.graphite : undefined}
        >
          {title}
        </Text>
        <Text variant="small" tone="secondary">
          {description}
        </Text>
      </View>
      <View style={[styles.radioDot, { borderColor: selected ? colors.text : colors.inputBorder }]}>
        {selected ? <View style={[styles.radioDotIn, { backgroundColor: colors.text }]} /> : null}
      </View>
    </Pressable>
  );
}

export function Checkbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      hitSlop={6}
      style={styles.check}
    >
      <View
        style={[
          styles.checkBox,
          {
            borderColor: checked ? colors.text : colors.inputBorder,
            backgroundColor: checked ? colors.text : colors.surface,
          },
        ]}
      >
        {checked ? <Icon name="Check" size={14} color={colors.surface} strokeWidth={2.4} /> : null}
      </View>
      <View style={styles.flex}>{children}</View>
    </Pressable>
  );
}

// ─── Progresso e destaques ──────────────────────────────────────────────────

/** Barra de etapas segmentada (C2/C3): concluídas em grafite, atual em limão. */
export function StepProgress({
  total,
  current,
  done,
}: {
  total: number;
  current: number;
  done?: number;
}) {
  const { colors } = useTheme();
  const d = done ?? current - 1;
  return (
    <View accessibilityLabel={`Etapa ${current} de ${total}`} style={styles.progress}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={[
            styles.progressSeg,
            {
              backgroundColor:
                i < d ? colors.text : i === current - 1 ? palette.lime : colors.inputBorder,
            },
          ]}
        />
      ))}
    </View>
  );
}

/** Ícone em quadrado de destaque (B2 "Tudo pronto", C4 "Em análise"). */
export function HeroIcon({
  name,
  tone = 'lime',
}: {
  name: IconName;
  tone?: 'lime' | 'warning' | 'success';
}) {
  const bg =
    tone === 'lime' ? palette.lime : tone === 'warning' ? palette.warningBg : palette.success;
  const fg = tone === 'success' ? '#FFFFFF' : palette.graphite;
  return (
    <View style={[styles.hero, { backgroundColor: bg }]}>
      <Icon name={name} size={24} color={fg} />
    </View>
  );
}

/** Mensagem de erro de formulário (ícone + texto vermelho). */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View accessibilityLiveRegion="polite" style={styles.formError}>
      <Icon name="CircleAlert" size={15} color={palette.error} />
      <Text variant="small" tone="error" style={styles.flex}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  codeWrap: { gap: 10 },
  codeRow: { flexDirection: 'row', gap: 8 },
  codeBox: {
    flex: 1,
    height: 52,
    maxWidth: 56,
    borderRadius: radius.smPlus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeChar: { fontFamily: fontFamily.display, fontSize: 22 },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1, outlineWidth: 0 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  key: {
    width: '31.5%',
    height: 52,
    borderRadius: radius.smPlus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontFamily: fontFamily.displaySemibold, fontSize: 20 },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
  },
  radioIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 22,
    height: 22,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDotIn: { width: 10, height: 10, borderRadius: 999 },
  check: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    minHeight: 44,
    paddingVertical: 4,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  progress: { flexDirection: 'row', gap: 6 },
  progressSeg: { flex: 1, height: 4, borderRadius: 999 },
  hero: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formError: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

// ─── Stepper (− valor +) ────────────────────────────────────────────────────

export interface StepperProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  max?: number;
  format: (v: number) => string;
}

/** Ajuste fino com − e + (Meus preços). */
export function Stepper({
  label,
  value,
  onChange,
  step,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  format,
}: StepperProps) {
  const { colors } = useTheme();
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)));
  const btn = (icon: IconName, delta: number, a11y: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a11y} ${label}`}
      onPress={() => set(value + delta)}
      style={({ pressed }) => [
        stepperStyles.btn,
        { borderColor: colors.text, backgroundColor: colors.surface, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Icon name={icon} size={18} />
    </Pressable>
  );
  return (
    <View style={stepperStyles.row} accessibilityLabel={`${label}: ${format(value)}`}>
      <Text variant="bodyStrong" style={stepperStyles.label}>
        {label}
      </Text>
      {btn('Minus', -step, 'Diminuir')}
      <Text style={stepperStyles.value}>{format(value)}</Text>
      {btn('Plus', step, 'Aumentar')}
    </View>
  );
}

const stepperStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  label: { flex: 1 },
  btn: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { width: 88, textAlign: 'center', fontFamily: fontFamily.displaySemibold, fontSize: 16 },
});
