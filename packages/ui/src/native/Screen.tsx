import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { IconButton } from './Button';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  /** Espaço extra no fim (ex.: para a barra inferior flutuante). */
  bottomInset?: number;
  footer?: ReactNode;
  /** Fundo da tela no lugar do `bg` do tema (ex.: branco no Início do cliente). */
  background?: string;
}

/** Contêiner de tela: fundo do tema, área segura, padding lateral de 20. */
export function Screen({
  children,
  scroll = true,
  bottomInset = 24,
  footer,
  background,
}: ScreenProps) {
  const { colors, scheme } = useTheme();
  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.flex, { backgroundColor: background ?? colors.bg }]}
    >
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.content]}>{children}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

export interface HeaderProps {
  title: string;
  onBack?: () => void;
  /** Ex.: "1/2" em JetBrains-like, alinhado à direita. */
  step?: string;
  right?: ReactNode;
}

/** Cabeçalho de etapa: voltar (44×44) + título + indicador de passo. */
export function Header({ title, onBack, step, right }: HeaderProps) {
  return (
    <View style={styles.header}>
      {onBack ? <IconButton icon="ArrowLeft" accessibilityLabel="Voltar" onPress={onBack} /> : null}
      <Text variant="title3" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
        {title}
      </Text>
      {step ? (
        <Text variant="caption" tone="secondary">
          {step}
        </Text>
      ) : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  footer: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 28, borderTopWidth: 1 },
});
