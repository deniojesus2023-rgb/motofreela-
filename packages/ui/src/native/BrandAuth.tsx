import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Path } from 'react-native-svg';
import { isValidPhoneBR, maskPhoneInput } from '@motofreela/core';
import { fontFamily, palette } from '../tokens';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { Text } from './Text';
import { webDevice } from './pwa';

/**
 * Telas de entrada (boas-vindas, celular e código) do design "Login Aprovado".
 * Cliente sempre claro, parceiro sempre escuro, independentemente do tema do app.
 */
export type BrandVariant = 'light' | 'dark';

const LIME = palette.lime;
const INK = palette.graphite;

const THEMES = {
  light: {
    bg: '#FFFFFF',
    ink: '#3B463C',
    text2: '#687269',
    mute: '#687269',
    surface: '#F5F7F3',
    border: '#F5F7F3',
    focus: palette.green,
    key: '#F5F7F3',
    stroke: '#EBEEE8',
    disabledBg: '#EBEEE8',
    dotDone: palette.green,
    dotNext: '#EBEEE8',
    googleBg: '#F5F7F3',
    googleFg: '#3B463C',
    appleBg: '#3B463C',
    appleFg: '#FFFFFF',
  },
  dark: {
    bg: INK,
    ink: '#FFFFFF',
    text2: '#A9ADA9',
    mute: '#8C918C',
    surface: '#1C211C',
    border: '#2C312C',
    focus: LIME,
    key: '#1C211C',
    stroke: '#232923',
    disabledBg: '#262C26',
    dotDone: LIME,
    dotNext: '#2C312C',
    googleBg: '#1C211C',
    googleFg: '#FFFFFF',
    appleBg: '#FFFFFF',
    appleFg: INK,
  },
} as const;

const NATIVE = Platform.OS !== 'web';
const tap = () => {
  if (NATIVE) Haptics.selectionAsync().catch(() => undefined);
};
/** Tira o contorno de foco padrão do navegador nos campos próprios. */
const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

// ─── Símbolo de fundo ───────────────────────────────────────────────────────

/** Símbolo da marca grande, atrás do conteúdo, preenchendo o topo da tela. */
export function BrandBackdrop({
  variant,
  size = 460,
  top = -90,
}: {
  variant: BrandVariant;
  size?: number;
  top?: number;
}) {
  const t = THEMES[variant];
  const place: ViewStyle =
    variant === 'dark' ? { left: -150, top } : { right: -150, top, transform: [{ scaleX: -1 }] };
  return (
    <View pointerEvents="none" style={[styles.backdrop, { width: size, height: size }, place]}>
      <Svg viewBox="0 0 48 48" width={size} height={size}>
        <Path
          d="M8 25 C8 16 12 11 18 11 L26.5 36"
          fill="none"
          stroke={t.stroke}
          strokeWidth={7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M31.5 11 L40 36"
          fill="none"
          stroke={t.stroke}
          strokeWidth={7}
          strokeLinecap="round"
        />
        <Circle cx={8} cy={37} r={4} fill={LIME} />
      </Svg>
    </View>
  );
}

// ─── Etapas ─────────────────────────────────────────────────────────────────

/** Pílulas de progresso: a atual mais larga em verde-limão. */
export function StepDots({
  step,
  total = 3,
  variant = 'light',
}: {
  step: number;
  total?: number;
  variant?: BrandVariant;
}) {
  const t = THEMES[variant];
  return (
    <View style={styles.dots} accessible accessibilityLabel={`Etapa ${step} de ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        return (
          <View
            key={n}
            style={[
              styles.dot,
              n === step
                ? { width: 18, backgroundColor: LIME }
                : { backgroundColor: n < step ? t.dotDone : t.dotNext },
            ]}
          />
        );
      })}
    </View>
  );
}

// ─── Peças ──────────────────────────────────────────────────────────────────

function BackButton({ variant, onPress }: { variant: BrandVariant; onPress: () => void }) {
  const t = THEMES[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      onPress={onPress}
      style={({ pressed }) => [
        styles.back,
        { backgroundColor: t.surface, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Icon name="ArrowLeft" size={20} color={t.ink} strokeWidth={1.8} />
    </Pressable>
  );
}

/** Botão principal verde-limão (56px) ou de texto (52px). */
export function BrandButton({
  variant,
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  style,
}: {
  variant: BrandVariant;
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'text';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = THEMES[variant];
  const off = disabled || loading;
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        primary ? styles.primary : styles.textBtn,
        primary && { backgroundColor: disabled ? t.disabledBg : LIME },
        { opacity: pressed ? 0.8 : loading ? 0.7 : 1 },
        style,
      ]}
    >
      <Text
        style={[
          styles.btnLabel,
          primary ? { fontSize: 16 } : { fontSize: 15 },
          { color: primary ? (disabled ? t.mute : INK) : t.ink },
        ]}
      >
        {loading ? 'Aguarde…' : label}
      </Text>
    </Pressable>
  );
}

/** Texto com um link sublinhado no fim ("Prefere e-mail? Entrar com e-mail e senha"). */
function InlineLink({
  variant,
  text,
  link,
  onPress,
  size = 14,
  color,
}: {
  variant: BrandVariant;
  text: string;
  link: string;
  onPress: () => void;
  size?: number;
  color?: string;
}) {
  const t = THEMES[variant];
  return (
    <Text style={[styles.center, { fontSize: size, color: color ?? t.text2 }]}>
      {text}{' '}
      <RNText
        accessibilityRole="link"
        onPress={onPress}
        style={{
          fontFamily: fontFamily.bodySemibold,
          color: t.ink,
          textDecorationLine: 'underline',
        }}
      >
        {link}
      </RNText>
    </Text>
  );
}

// ─── Moldura ────────────────────────────────────────────────────────────────

function BrandShell({
  variant,
  onBack,
  step,
  backdropSize,
  backdropTop,
  badge,
  children,
  bottomPad = 32,
  gap = 22,
}: {
  variant: BrandVariant;
  onBack?: () => void;
  step?: number;
  backdropSize?: number;
  backdropTop?: number;
  badge?: ReactNode;
  children: ReactNode;
  bottomPad?: number;
  gap?: number;
}) {
  const t = THEMES[variant];
  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: t.bg }]}>
      <StatusBar style={variant === 'dark' ? 'light' : 'dark'} />
      {/* No claro (visual novo) a tela é limpa: sem o símbolo grande e com o conteúdo no topo. */}
      {variant === 'dark' ? (
        <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
          <BrandBackdrop variant={variant} size={backdropSize} top={backdropTop} />
        </View>
      ) : null}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {onBack || step || badge ? (
          <View style={styles.topRow}>
            {onBack ? <BackButton variant={variant} onPress={onBack} /> : <View />}
            {step ? <StepDots step={step} total={3} variant={variant} /> : badge}
          </View>
        ) : null}
        {variant === 'dark' ? <View style={styles.flex} /> : null}
        <View
          style={[
            styles.bottom,
            { gap, paddingBottom: bottomPad },
            variant === 'light' && styles.topPad,
          ]}
        >
          {children}
        </View>
        {variant === 'dark' ? null : <View style={styles.flex} />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Heading({
  variant,
  title,
  text,
  size = 32,
}: {
  variant: BrandVariant;
  title: ReactNode;
  text?: ReactNode;
  size?: number;
}) {
  const t = THEMES[variant];
  return (
    <View style={styles.heading}>
      <Text
        accessibilityRole="header"
        style={[
          styles.h,
          {
            fontSize: size,
            lineHeight: Math.round(size * (size >= 36 ? 1.04 : 1.08)),
            letterSpacing: size * (size >= 36 ? -0.04 : -0.035),
            color: t.ink,
          },
        ]}
      >
        {title}
      </Text>
      {text ? (
        <Text style={[styles.lead, { color: t.text2 }]} dataDetectorType="none">
          {text}
        </Text>
      ) : null}
    </View>
  );
}

// ─── 15a / 15b · Boas-vindas ────────────────────────────────────────────────

export interface BrandWelcomeProps {
  variant: BrandVariant;
  title: ReactNode;
  text: string;
  primary: { label: string; onPress: () => void };
  secondary: { label: string; onPress: () => void };
  /** Etiqueta no topo direito (parceiro). */
  badge?: string;
  /** Linha com link embaixo dos botões. */
  footLink?: { text: string; link: string; onPress: () => void };
}

export function BrandWelcome({
  variant,
  title,
  text,
  primary,
  secondary,
  badge,
  footLink,
}: BrandWelcomeProps) {
  const t = THEMES[variant];
  return (
    <BrandShell
      variant={variant}
      backdropSize={520}
      backdropTop={-40}
      gap={24}
      badge={
        badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : undefined
      }
    >
      <View style={styles.welcomeHead}>
        <Logo size={20} symbol={false} on={variant === 'dark' ? 'escuro' : 'claro'} />
        <Heading variant={variant} title={title} text={text} size={36} />
      </View>
      <View style={styles.gap8}>
        <BrandButton variant={variant} label={primary.label} onPress={primary.onPress} />
        <BrandButton
          variant={variant}
          kind="text"
          label={secondary.label}
          onPress={secondary.onPress}
        />
        {footLink ? (
          <InlineLink
            variant={variant}
            text={footLink.text}
            link={footLink.link}
            onPress={footLink.onPress}
            size={13}
            color={t.mute}
          />
        ) : null}
      </View>
    </BrandShell>
  );
}

/** Destaque em verde-limão dentro de um título ("Receba no Pix."). */
export function LimeWord({ children }: { children: ReactNode }) {
  return <RNText style={{ color: LIME }}>{children}</RNText>;
}

// ─── 16a / 16c · Qual é o seu celular? ──────────────────────────────────────

export interface PhoneStepProps {
  variant?: BrandVariant;
  /** Mostra as pílulas de etapa (2 de 3). */
  showSteps?: boolean;
  onBack?: () => void;
  text?: string;
  /** Envia o código; deve lançar Error com mensagem amigável se falhar. */
  onSubmit: (phone: string) => Promise<void>;
  onGoogle?: () => void;
  onApple?: () => void;
  onEmail?: () => void;
  initialPhone?: string;
}

const isIOS = Platform.OS === 'ios' || (Platform.OS === 'web' && webDevice() === 'ios');

export function PhoneStep({
  variant = 'light',
  showSteps = true,
  onBack,
  text = 'Enviamos um código por SMS para confirmar que é você.',
  onSubmit,
  onGoogle,
  onApple,
  onEmail,
  initialPhone = '',
}: PhoneStepProps) {
  const t = THEMES[variant];
  const [phone, setPhone] = useState(maskPhoneInput(initialPhone));
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const digits = phone.replace(/\D/g, '').length;
  const ready = digits === 10 || digits === 11;

  const submit = async () => {
    if (!ready || busy) return;
    if (!isValidPhoneBR(phone, { mobileOnly: true })) {
      setError('Confira o número: celular com DDD.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(phone);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar o código.');
    } finally {
      setBusy(false);
    }
  };

  const showApple = !!onApple && isIOS;
  return (
    <BrandShell variant={variant} onBack={onBack} step={showSteps ? 2 : undefined}>
      <Heading variant={variant} title="Qual é o seu celular?" text={text} />
      <View
        style={[
          styles.field,
          {
            backgroundColor: t.surface,
            borderColor: error ? '#DC2626' : focused ? t.focus : t.border,
          },
        ]}
      >
        <View style={[styles.prefix, { borderRightColor: t.border }]}>
          <Text style={[styles.prefixText, { color: t.ink }]}>+55</Text>
        </View>
        <View style={styles.fieldBody}>
          <Text style={[styles.fieldLabel, { color: t.mute }]}>Celular com DDD</Text>
          <TextInput
            value={phone}
            onChangeText={(v) => {
              setPhone(maskPhoneInput(v));
              if (error) setError(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="(00) 00000-0000"
            placeholderTextColor={t.mute}
            keyboardType="phone-pad"
            inputMode="tel"
            textContentType="telephoneNumber"
            autoComplete="tel-national"
            autoFocus
            returnKeyType="send"
            onSubmitEditing={submit}
            selectionColor={LIME}
            cursorColor={LIME}
            dataDetectorTypes="none"
            accessibilityLabel="Celular com DDD"
            style={[styles.fieldInput, { color: t.ink }, noOutline]}
          />
        </View>
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <View style={styles.gap10}>
        <BrandButton
          variant={variant}
          label="Receber código"
          onPress={submit}
          disabled={!ready}
          loading={busy}
        />
        {onGoogle || showApple ? (
          <>
            <View style={styles.sep}>
              <View style={[styles.sepLine, { backgroundColor: t.border }]} />
              <Text style={[styles.sepText, { color: t.mute }]}>ou continue com</Text>
              <View style={[styles.sepLine, { backgroundColor: t.border }]} />
            </View>
            <View style={styles.socialRow}>
              {onGoogle ? (
                <SocialButton label="Google" bg={t.googleBg} fg={t.googleFg} onPress={onGoogle} />
              ) : null}
              {showApple ? (
                <SocialButton label="Apple" bg={t.appleBg} fg={t.appleFg} onPress={onApple} />
              ) : null}
            </View>
          </>
        ) : null}
      </View>
      {onEmail ? (
        <InlineLink
          variant={variant}
          text="Prefere e-mail?"
          link="Entrar com e-mail e senha"
          onPress={onEmail}
        />
      ) : null}
    </BrandShell>
  );
}

function SocialButton({
  label,
  bg,
  fg,
  onPress,
}: {
  label: string;
  bg: string;
  fg: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Continuar com ${label}`}
      onPress={onPress}
      style={({ pressed }) => [styles.social, { backgroundColor: bg, opacity: pressed ? 0.8 : 1 }]}
    >
      <Text style={[styles.btnLabel, { fontSize: 15, color: fg }]}>{label}</Text>
    </Pressable>
  );
}

// ─── 16b / 16d · Digite o código ────────────────────────────────────────────

export interface CodeStepProps {
  variant?: BrandVariant;
  showSteps?: boolean;
  onBack?: () => void;
  /** "Alterar": volta para a tela do celular. */
  onChangePhone?: () => void;
  phone: string;
  /** Código de teste (enquanto o SMS real não está ligado): aparece na tela. */
  devCode?: string;
  onVerify: (code: string) => Promise<void>;
  /** Pede um novo código; se o retorno trouxer `devCode`, ele passa a aparecer na tela. */
  onResend: () => Promise<unknown>;
  resendSeconds?: number;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export function CodeStep({
  variant = 'light',
  showSteps = true,
  onBack,
  onChangePhone,
  phone,
  devCode,
  onVerify,
  onResend,
  resendSeconds = 60,
}: CodeStepProps) {
  const t = THEMES[variant];
  const [testCode, setTestCode] = useState(devCode || undefined);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(resendSeconds);
  const shake = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0, duration: 500, useNativeDriver: NATIVE }),
        Animated.timing(blink, { toValue: 1, duration: 500, useNativeDriver: NATIVE }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [blink]);

  const fail = (msg: string) => {
    setError(msg);
    setCode('');
    if (NATIVE) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    Animated.sequence(
      [8, -8, 6, -6, 0].map((v) =>
        Animated.timing(shake, {
          toValue: v,
          duration: 40,
          easing: Easing.linear,
          useNativeDriver: NATIVE,
        }),
      ),
    ).start();
  };

  const verify = async (v: string) => {
    setBusy(true);
    try {
      await onVerify(v);
    } catch (e) {
      fail(e instanceof Error && e.message ? e.message : 'Código incorreto. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const change = (v: string) => {
    if (busy) return;
    const next = v.replace(/\D/g, '').slice(0, 6);
    setCode(next);
    if (error) setError(null);
    if (info) setInfo(null);
    if (next.length === 6) void verify(next);
  };

  const press = (k: string) => {
    tap();
    change(k === 'del' ? code.slice(0, -1) : code + k);
  };

  const resend = async () => {
    try {
      const r = await onResend();
      const next = (r as { devCode?: string } | null | undefined)?.devCode;
      if (next) setTestCode(next);
      setCode('');
      setError(null);
      setInfo('Enviamos um novo código.');
      setLeft(resendSeconds);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível reenviar.');
    }
  };

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const shown = maskPhoneInput(phone);
  return (
    <BrandShell
      variant={variant}
      onBack={onBack}
      step={showSteps ? 3 : undefined}
      gap={20}
      bottomPad={28}
    >
      <Heading
        variant={variant}
        title="Digite o código"
        text={
          <>
            Enviado para {shown}.{' '}
            {onChangePhone ? (
              <RNText
                accessibilityRole="link"
                onPress={onChangePhone}
                style={{
                  fontFamily: fontFamily.bodySemibold,
                  color: t.ink,
                  textDecorationLine: 'underline',
                }}
              >
                Alterar
              </RNText>
            ) : null}
          </>
        }
      />
      {testCode ? (
        <View
          accessibilityRole="text"
          accessibilityLabel={`Código de teste: ${testCode.split('').join(' ')}`}
          style={[styles.testCode, { backgroundColor: t.surface, borderColor: t.border }]}
        >
          <RNText style={{ fontFamily: fontFamily.body, fontSize: 13, color: t.text2 }}>
            Código de teste (SMS ainda desligado)
          </RNText>
          <RNText
            selectable
            style={{
              fontFamily: fontFamily.bodySemibold,
              fontSize: 20,
              letterSpacing: 4,
              color: t.ink,
            }}
          >
            {testCode}
          </RNText>
        </View>
      ) : null}
      <View style={styles.gap10}>
        {/* Campo invisível: recebe o código do SMS automaticamente, sem abrir o teclado. */}
        <TextInput
          value={code}
          onChangeText={change}
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
          inputMode="none"
          showSoftInputOnFocus={false}
          caretHidden
          maxLength={6}
          autoFocus={Platform.OS !== 'ios'}
          accessibilityLabel="Código de 6 números"
          style={[styles.hiddenInput, noOutline]}
        />
        <Animated.View style={[styles.boxes, { transform: [{ translateX: shake }] }]}>
          {Array.from({ length: 6 }, (_, i) => {
            const filled = i < code.length;
            const current = i === code.length && !busy;
            const border = error ? '#DC2626' : filled ? t.focus : current ? LIME : t.border;
            return (
              <View
                key={i}
                style={[styles.box, { backgroundColor: t.surface, borderColor: border }]}
              >
                {filled ? (
                  <Text style={[styles.boxDigit, { color: t.ink }]}>{code[i]}</Text>
                ) : current ? (
                  <Animated.View style={[styles.caret, { opacity: blink }]} />
                ) : null}
              </View>
            );
          })}
        </Animated.View>
        <View style={styles.helper}>
          <Text
            style={[styles.helperText, styles.helperLeft, { color: error ? '#DC2626' : t.mute }]}
            accessibilityLiveRegion="polite"
          >
            {busy ? 'Conferindo…' : (error ?? info ?? `${code.length} de 6 números`)}
          </Text>
          {left > 0 ? (
            <Text style={[styles.helperText, styles.helperRight, { color: t.mute }]}>
              Reenviar em{' '}
              <RNText style={{ fontFamily: fontFamily.bodySemibold, color: t.ink }}>{mm}</RNText>
            </Text>
          ) : (
            <Text
              accessibilityRole="link"
              onPress={resend}
              style={[
                styles.helperText,
                styles.helperRight,
                {
                  fontFamily: fontFamily.bodySemibold,
                  color: t.ink,
                  textDecorationLine: 'underline',
                },
              ]}
            >
              Reenviar código
            </Text>
          )}
        </View>
      </View>
      <View style={styles.keypad}>
        {KEYS.map((k, i) =>
          k === '' ? (
            <View key={i} style={styles.keyCell} />
          ) : (
            <View key={i} style={styles.keyCell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={k === 'del' ? 'Apagar' : k}
                disabled={busy}
                onPress={() => press(k)}
                style={({ pressed }) => [
                  styles.key,
                  { backgroundColor: k === 'del' ? 'transparent' : t.key },
                  pressed && { opacity: 0.6 },
                ]}
              >
                {k === 'del' ? (
                  <Icon name="Delete" size={24} color={t.ink} strokeWidth={1.8} />
                ) : (
                  <Text style={[styles.keyText, { color: t.ink }]}>{k}</Text>
                )}
              </Pressable>
            </View>
          ),
        )}
      </View>
    </BrandShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  clip: { overflow: 'hidden' },
  backdrop: { position: 'absolute' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    minHeight: 54,
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 999 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badge: { backgroundColor: LIME, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: fontFamily.bodySemibold, fontSize: 12, color: INK },
  bottom: { paddingHorizontal: 20 },
  topPad: { paddingTop: 16 },
  welcomeHead: { gap: 12, paddingHorizontal: 4 },
  heading: { gap: 8, paddingHorizontal: 4 },
  h: { fontFamily: fontFamily.display },
  lead: { fontFamily: fontFamily.body, fontSize: 15, lineHeight: 22 },
  gap8: { gap: 8 },
  gap10: { gap: 10 },
  testCode: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  primary: {
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBtn: { height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  btnLabel: { fontFamily: fontFamily.bodySemibold },
  center: { textAlign: 'center', fontFamily: fontFamily.body },
  field: {
    flexDirection: 'row',
    height: 64,
    borderRadius: 18,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  prefix: { justifyContent: 'center', paddingHorizontal: 16, borderRightWidth: 1 },
  prefixText: { fontFamily: fontFamily.bodySemibold, fontSize: 16 },
  fieldBody: { flex: 1, justifyContent: 'center', paddingHorizontal: 16, gap: 2 },
  fieldLabel: { fontFamily: fontFamily.body, fontSize: 12 },
  fieldInput: {
    fontFamily: fontFamily.bodyMedium,
    fontSize: 18,
    letterSpacing: 0.2,
    padding: 0,
    margin: 0,
  },
  error: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: '#DC2626', marginTop: -12 },
  sep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  sepLine: { flex: 1, height: 1 },
  sepText: { fontFamily: fontFamily.body, fontSize: 12 },
  socialRow: { flexDirection: 'row', gap: 8 },
  social: { flex: 1, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    height: 60,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxDigit: { fontFamily: fontFamily.display, fontSize: 26 },
  caret: { width: 2, height: 24, backgroundColor: LIME },
  helper: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, gap: 8 },
  helperText: { fontFamily: fontFamily.body, fontSize: 13 },
  helperLeft: { flex: 1 },
  helperRight: { flexShrink: 0 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  keyCell: { width: '33.333%', padding: 3 },
  key: { height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: fontFamily.displaySemibold, fontSize: 22 },
});
