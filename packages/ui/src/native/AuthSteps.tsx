import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { fontFamily, palette } from '../tokens';
import { IconButton } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

// ─── Layout das telas de acesso ─────────────────────────────────────────────

export interface AuthLayoutProps {
  onBack?: () => void;
  /** Ícone do botão do cabeçalho (X para telas fechadas por cima). */
  backIcon?: 'ArrowLeft' | 'X';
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
  /** Ação à direita do título (ex.: "Limpar" na sacola). */
  headerRight?: ReactNode;
}

export function AuthLayout({
  onBack,
  backIcon = 'ArrowLeft',
  step,
  headerTitle,
  title,
  subtitle,
  top,
  children,
  footer,
  dark,
  headerRight,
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
                <IconButton
                  icon={backIcon}
                  accessibilityLabel={backIcon === 'X' ? 'Fechar' : 'Voltar'}
                  onPress={onBack}
                />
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
              {headerRight ?? null}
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

// Celular e código: ver BrandAuth.tsx (PhoneStep e CodeStep).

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
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
});
