import '../global.css';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'nativewind';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, InboxProvider, useAuth } from '@motofreela/auth';
import {
  AppErrorScreen,
  InstallBanner,
  InstallGuide,
  IntroSplash,
  setMapsKey,
  useAppFonts,
  useTheme,
} from '@motofreela/ui/native';
import { AppearanceProvider } from '../src/themePreference';
import { supabase } from '../src/supabase';
import { usePushRegistration } from '../src/push';
import { useSoundSetup } from '../src/sounds';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
// Mapa real (Google) quando houver chave; sem ela, o mapa desenhado.
setMapsKey(process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY);
const hideNativeSplash = () => SplashScreen.hideAsync().catch(() => undefined);

/** Leva o parceiro para o lugar certo conforme a conta e o status do cadastro. */
function useAuthGate() {
  const { status, profile } = useAuth();
  const segments = useSegments() as string[];
  const router = useRouter();

  useEffect(() => {
    if (status === 'carregando') return;
    const group = segments[0];
    const screen = segments[1];
    // Termos e privacidade abrem para qualquer pessoa, logada ou não (lojas de apps exigem link público).
    if (group === 'preview' || group === 'legal') return;
    if (status === 'deslogado') {
      if (group !== '(auth)') router.replace('/(auth)');
      return;
    }
    if (!profile) return;
    if (profile.role !== 'motoboy') {
      if (screen !== 'outra-conta') router.replace('/(auth)/outra-conta');
      return;
    }
    const courier = profile.couriers?.status ?? 'pendente';
    if (courier === 'bloqueado') {
      if (screen !== 'bloqueado') router.replace('/(auth)/bloqueado');
    } else if (courier === 'pendente') {
      if (group !== '(onboarding)') router.replace('/(onboarding)');
    } else if (courier === 'em_analise') {
      if (group !== '(onboarding)') router.replace('/(onboarding)/analise');
    } else if (
      group === '(auth)' ||
      (group === '(onboarding)' && !['precos', 'pix'].includes(screen ?? ''))
    ) {
      router.replace('/(tabs)');
    }
  }, [status, profile, segments, router]);

  return status;
}

function ThemedStack() {
  const { colors, scheme } = useTheme();
  const { setColorScheme } = useColorScheme();
  const status = useAuthGate();
  usePushRegistration();
  useSoundSetup();
  // Mantém as classes `dark:` do NativeWind em sincronia com o tema resolvido.
  useEffect(() => setColorScheme(scheme), [scheme, setColorScheme]);
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="oferta/[id]"
          options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen name="entrega/[id]" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="whatsapp" />
        <Stack.Screen name="turno/[id]" />
        <Stack.Screen name="turno/chat/[id]" />
        <Stack.Screen name="perfil-profissional" />
        <Stack.Screen name="documentacao" />
        <Stack.Screen name="avaliacoes" />
        <Stack.Screen name="denuncia" />
        <Stack.Screen name="notificacoes" />
        <Stack.Screen name="pagina/cartao" />
        <Stack.Screen name="pagina/previa" />
        <Stack.Screen name="indica/index" />
        <Stack.Screen name="indica/indicacoes" />
        <Stack.Screen name="indica/[id]" />
        <Stack.Screen name="indica/como-funciona" />
        <Stack.Screen name="indica/regulamento" />
        <Stack.Screen name="preview" options={{ presentation: 'modal' }} />
      </Stack>
      {/* Abertura animada; esconde a tela de abertura nativa assim que aparece por cima. */}
      <IntroSplash ready={status !== 'carregando'} onShown={hideNativeSplash} />
    </>
  );
}

/** Sininho (notificações em tempo real) e guia "instale o app" no navegador. */
function AppShell({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  return (
    <InboxProvider client={supabase} myId={profile?.id}>
      <View style={{ flex: 1 }}>
        <InstallBanner appName="MotoFreela Entregador" />
        <View style={{ flex: 1 }}>{children}</View>
      </View>
      <InstallGuide
        appName="MotoFreela Entregador"
        iconUrl="/icons/icon-192.png"
        benefits={[
          'Abre direto da tela inicial, sem digitar o site',
          'Alerta de nova entrega mesmo com o celular bloqueado',
          'Tela cheia, mais fácil de usar na rua',
        ]}
      />
    </InboxProvider>
  );
}

/** Se uma tela quebrar, mostra o aviso com "Recarregar" em vez de apagar o app. */
export function ErrorBoundary(props: { error: Error; retry: () => Promise<void> }) {
  return <AppErrorScreen {...props} />;
}

export default function RootLayout() {
  const [loaded, error] = useAppFonts();
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <AppearanceProvider>
        <AuthProvider client={supabase}>
          <AppShell>
            <ThemedStack />
          </AppShell>
        </AuthProvider>
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}
