import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { isValidPhoneBR, maskPhoneInput } from '@motofreela/core';
import { fontFamily, palette } from '../tokens';
import { Button, IconButton } from './Button';
import { CodeInput, FormError, Keypad } from './Form';
import { Icon } from './Icon';
import { Input } from './Input';
import { Text } from './Text';
import { useTheme } from './theme';

// ─── Layout das telas de acesso ─────────────────────────────────────────────

export interface AuthLayoutProps {
  onBack?: () => void;
  /** "1 de 3", "Etapa 3 de 5"… */
  step?: string;
  /** Título curto ao lado do voltar (ex.: "Enviar objeto"). */
  headerTitle?: string;
  title?: string;
  subtitle?: string;
  /** Conteúdo acima do título (logo, ícone de destaque, barra de etapas). */
  top?: ReactNode;
  children?: ReactNode;
  /** Botões fixos no rodapé. */
  footer?: ReactNode;
  /** C1 (boas-vindas do parceiro) usa fundo grafite. */
  dark?: boolean;
}

export function AuthLayout({
  onBack,
  step,
  headerTitle,
  title,
  subtitle,
  top,
  children,
  footer,
  dark,
}: AuthLayoutProps) {
  const { colors, scheme } = useTheme();
  const bg = dark ? palette.graphite : colors.bg;
  const fg = dark ? '#FFFFFF' : colors.text;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: bg }]}>
      <StatusBar style={dark || scheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {onBack || step || headerTitle ? (
            <View style={styles.header}>
              {onBack ? (
                <IconButton icon="ArrowLeft" accessibilityLabel="Voltar" onPress={onBack} />
              ) : (
                <View />
              )}
              {headerTitle ? (
                <Text
                  variant="title3"
                  accessibilityRole="header"
                  color={fg}
                  style={styles.headerTitle}
                  numberOfLines={1}
                >
                  {headerTitle}
                </Text>
              ) : null}
              {step ? (
                <Text
                  variant="caption"
                  style={{
                    fontFamily: fontFamily.bodyMedium,
                    color: dark ? '#9AA09A' : colors.textSecondary,
                  }}
                >
                  {step}
                </Text>
              ) : null}
            </View>
          ) : null}
          {top}
          {title ? (
            <Text variant="title1" accessibilityRole="header" color={fg} style={styles.title}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text color={dark ? '#BEC2BE' : colors.textTertiary} style={styles.subtitle}>
              {subtitle}
            </Text>
          ) : null}
          {children}
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─── A3 · Qual é o seu celular? ─────────────────────────────────────────────

export interface PhoneStepProps {
  step?: string;
  onBack?: () => void;
  /** Envia o código; deve lançar Error com mensagem amigável se falhar. */
  onSubmit: (phone: string) => Promise<void>;
  /** Google/Apple/e-mail (só no app do cliente). */
  onGoogle?: () => void;
  onApple?: () => void;
  onEmail?: () => void;
  initialPhone?: string;
}

export function PhoneStep({
  step,
  onBack,
  onSubmit,
  onGoogle,
  onApple,
  onEmail,
  initialPhone = '',
}: PhoneStepProps) {
  const [phone, setPhone] = useState(maskPhoneInput(initialPhone));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = isValidPhoneBR(phone, { mobileOnly: true });

  const submit = async () => {
    if (!valid || busy) return;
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

  return (
    <AuthLayout
      onBack={onBack}
      step={step}
      title="Qual é o seu celular?"
      subtitle="Enviamos um código por SMS para confirmar que é você."
      footer={
        <View style={styles.gap}>
          <Button label="Receber código" onPress={submit} disabled={!valid} loading={busy} />
          {onGoogle ? (
            <Button
              label="Continuar com Google"
              variant="secondary"
              iconLeft="Globe"
              onPress={onGoogle}
            />
          ) : null}
          {onApple ? (
            <Button
              label="Continuar com Apple"
              variant="inverse"
              iconLeft="Apple"
              onPress={onApple}
            />
          ) : null}
          {onEmail ? (
            <Button
              label="Prefiro entrar com e-mail e senha"
              variant="ghost"
              size="sm"
              onPress={onEmail}
            />
          ) : null}
        </View>
      }
    >
      <Input
        label="Celular com DDD"
        value={phone}
        onChangeText={(t) => setPhone(maskPhoneInput(t))}
        placeholder="(31) 90000-0000"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        autoFocus
        returnKeyType="send"
        onSubmitEditing={submit}
        error={
          phone.replace(/\D/g, '').length >= 11 && !valid
            ? 'Confira o número: celular com DDD.'
            : undefined
        }
      />
      <FormError message={error} />
    </AuthLayout>
  );
}

// ─── A4 · Digite o código ───────────────────────────────────────────────────

export interface CodeStepProps {
  step?: string;
  onBack?: () => void;
  phone: string;
  /** Código de teste (enquanto o SMS real não está ligado). */
  devCode?: string;
  onVerify: (code: string) => Promise<void>;
  /** Pede um novo código; retorna o novo código de teste, se houver. */
  onResend: () => Promise<string | undefined>;
  resendSeconds?: number;
}

export function CodeStep({
  step,
  onBack,
  phone,
  devCode,
  onVerify,
  onResend,
  resendSeconds = 45,
}: CodeStepProps) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'normal' | 'erro' | 'ok'>('normal');
  const [hint, setHint] = useState('Digite os 6 números.');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(resendSeconds);
  const [testCode, setTestCode] = useState(devCode);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const change = (v: string) => {
    if (busy) return;
    setCode(v);
    if (state !== 'normal') {
      setState('normal');
      setHint('Digite os 6 números.');
    }
    if (v.length === 6) void verify(v);
  };

  const verify = async (v: string) => {
    setBusy(true);
    try {
      await onVerify(v);
      setState('ok');
      setHint('Código confirmado.');
    } catch (e) {
      setState('erro');
      setHint(e instanceof Error ? e.message : 'Código incorreto. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      const c = await onResend();
      setTestCode(c);
      setCode('');
      setState('normal');
      setHint('Enviamos um novo código.');
      setLeft(resendSeconds);
    } catch (e) {
      setState('erro');
      setHint(e instanceof Error ? e.message : 'Não foi possível reenviar.');
    }
  };

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <AuthLayout
      onBack={onBack}
      step={step}
      title="Digite o código"
      subtitle={`Enviado para ${maskPhoneInput(phone)}.${testCode ? ` Teste com ${testCode}.` : ''}`}
      footer={
        left > 0 ? (
          <Text variant="small" tone="secondary" align="center" style={styles.resend}>
            Reenviar código em {mm}
          </Text>
        ) : (
          <Button label="Reenviar código" variant="ghost" size="sm" onPress={resend} />
        )
      }
    >
      <CodeInput value={code} onChange={change} state={state} hint={busy ? 'Conferindo…' : hint} />
      <Keypad
        disabled={busy}
        onKey={(k) => change(k === 'del' ? code.slice(0, -1) : (code + k).slice(0, 6))}
      />
    </AuthLayout>
  );
}

/** Aviso de recurso que depende de chaves de produção (Google/Apple). */
export function ComingSoonNote({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: colors.fill }]}>
      <Icon name="Info" size={16} color={colors.textSecondary} />
      <Text variant="small" tone="secondary" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
  },
  headerTitle: { flex: 1, marginLeft: 12 },
  title: { marginTop: 4 },
  subtitle: { marginTop: -8 },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 10 },
  gap: { gap: 10 },
  resend: { paddingVertical: 12 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
});
