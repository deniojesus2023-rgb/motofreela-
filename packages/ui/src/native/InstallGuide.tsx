import { useEffect, useState } from 'react';
import { Image, Modal as RNModal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { palette, radius } from '../tokens';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';
import { installGuide, shouldAutoShowInstallGuide, useInstallState } from './pwa';

export interface InstallGuideProps {
  appName: string;
  /** Ícone do app servido pela própria página (ex.: "/icons/icon-192.png"). */
  iconUrl: string;
  /** Vantagens mostradas no topo (2 ou 3 linhas curtas). */
  benefits: string[];
  /** Abre sozinho na primeira visita (celular). */
  autoShow?: boolean;
}

function Step({
  n,
  icon,
  title,
  detail,
}: {
  n: number;
  icon: IconName;
  title: string;
  detail?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.step}>
      <View style={[styles.stepN, { backgroundColor: palette.limeSoft }]}>
        <Text variant="small" color={palette.ink}>
          {n}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        {detail ? (
          <Text variant="small" tone="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
      <View style={[styles.stepIcon, { backgroundColor: colors.fill }]}>
        <Icon name={icon} size={20} color={colors.text} />
      </View>
    </View>
  );
}

/**
 * Guia "Instale o app na tela inicial" (app web / PWA).
 * Android/Chrome: botão que instala direto. iPhone: passo a passo pelo botão Compartilhar.
 */
export function InstallGuide({ appName, iconUrl, benefits, autoShow = true }: InstallGuideProps) {
  const { colors } = useTheme();
  const { open, canPrompt, device, standalone, web } = useInstallState();

  useEffect(() => {
    if (!autoShow) return;
    const t = setTimeout(() => {
      if (shouldAutoShowInstallGuide()) installGuide.open();
    }, 1500);
    return () => clearTimeout(t);
  }, [autoShow]);

  if (!web || standalone) return null;
  return (
    <RNModal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={() => installGuide.close('depois')}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => installGuide.close('depois')}
          accessibilityLabel="Fechar"
        />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.head}>
              <Image
                source={{ uri: iconUrl }}
                style={styles.icon}
                accessibilityIgnoresInvertColors
              />
              <View style={styles.flex}>
                <Text variant="title2">Instale o {appName}</Text>
                <Text tone="secondary">
                  Fica na tela inicial do celular, igual a um aplicativo.
                </Text>
              </View>
            </View>
            <View style={[styles.benefits, { backgroundColor: colors.fill }]}>
              {benefits.map((b) => (
                <View key={b} style={styles.benefit}>
                  <Icon name="Check" size={16} color={palette.success} />
                  <Text variant="small" style={styles.flex}>
                    {b}
                  </Text>
                </View>
              ))}
            </View>

            {canPrompt ? (
              <Text tone="secondary">É rápido: toque em "Instalar app" e confirme.</Text>
            ) : device === 'ios' ? (
              <>
                <Text variant="title3">No iPhone, são 3 toques:</Text>
                <Step
                  n={1}
                  icon="Share"
                  title="Toque em Compartilhar"
                  detail="O quadrado com a seta para cima, na barra do Safari (embaixo ou em cima)."
                />
                <Step
                  n={2}
                  icon="SquarePlus"
                  title={'Escolha "Adicionar à Tela de Início"'}
                  detail="Se não aparecer, role a lista de opções para baixo."
                />
                <Step
                  n={3}
                  icon="Check"
                  title={'Toque em "Adicionar"'}
                  detail={`O ícone do ${appName} aparece na sua tela inicial.`}
                />
                <Text variant="caption" tone="secondary">
                  Para receber notificações no iPhone, abra o {appName} pelo ícone da tela inicial.
                </Text>
              </>
            ) : (
              <>
                <Text variant="title3">No Android:</Text>
                <Step
                  n={1}
                  icon="EllipsisVertical"
                  title="Toque no menu do navegador"
                  detail="Os três pontinhos no canto de cima."
                />
                <Step
                  n={2}
                  icon="Download"
                  title={'Escolha "Instalar app" ou "Adicionar à tela inicial"'}
                />
                <Step
                  n={3}
                  icon="Check"
                  title="Confirme"
                  detail={`O ícone do ${appName} aparece na sua tela inicial.`}
                />
              </>
            )}
          </ScrollView>
          <View style={styles.footer}>
            {canPrompt ? (
              <Button
                label="Instalar app"
                iconLeft="Download"
                onPress={() => void installGuide.install()}
              />
            ) : (
              <Button label="Já instalei" onPress={() => installGuide.close('instalado')} />
            )}
            <Button
              label="Agora não"
              variant="ghost"
              size="sm"
              onPress={() => installGuide.close('depois')}
            />
          </View>
        </View>
      </View>
    </RNModal>
  );
}

/** Cartão "Instale o app" para o Perfil (some quando já está instalado). */
export function InstallAppButton({ label = 'Instalar o app na tela inicial' }: { label?: string }) {
  const { standalone, web } = useInstallState();
  if (!web || standalone) return null;
  return (
    <Button
      label={label}
      variant="outline"
      iconLeft="Smartphone"
      onPress={() => installGuide.open()}
    />
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: palette.limeSoft,
    borderBottomWidth: 1,
    borderBottomColor: '#E2EDB8',
  },
  bannerBtn: {
    backgroundColor: palette.lime,
    borderRadius: 999,
    paddingHorizontal: 14,
    minHeight: 34,
    justifyContent: 'center',
  },
  bannerBtnText: { fontWeight: '600' },
  flex: { flex: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(19,23,19,0.45)' },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 10 },
  content: { padding: 20, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { width: 60, height: 60, borderRadius: 14 },
  benefits: { borderRadius: radius.md, padding: 14, gap: 8 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepN: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 6 },
});

/**
 * Aviso no topo da tela (Android, no navegador): sugere instalar o app.
 * "Instalar" abre a instalação do Chrome ou, se não houver, o passo a passo.
 * O X esconde até a próxima vez que o app for aberto.
 */
export function InstallBanner({ appName }: { appName: string }) {
  const { canPrompt, device, standalone, web } = useInstallState();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    // Espera a animação de abertura terminar.
    const t = setTimeout(() => setVisible(true), 2200);
    return () => clearTimeout(t);
  }, []);
  if (!web || standalone || device !== 'android' || !visible) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Icon name="Download" size={20} color={palette.ink} />
      <Text variant="small" color={palette.ink} style={styles.flex}>
        Para usar melhor o {appName}, instale o app no celular.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => (canPrompt ? void installGuide.install() : installGuide.open())}
        style={styles.bannerBtn}
      >
        <Text variant="small" color={palette.ink} style={styles.bannerBtnText}>
          Instalar
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fechar aviso"
        hitSlop={10}
        onPress={() => setVisible(false)}
      >
        <Icon name="X" size={18} color={palette.ink} />
      </Pressable>
    </View>
  );
}
