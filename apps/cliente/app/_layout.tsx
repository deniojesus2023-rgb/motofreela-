import '../global.css';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, InboxProvider, useAuth } from '@motofreela/auth';
import { isProfileComplete } from '@motofreela/db';
import {
  AppErrorScreen,
  InstallBanner,
  InstallGuide,
  IntroSplash,
  setMapsKey,
  ThemeProvider,
  useAppFonts,
} from '@motofreela/ui/native';
import { light } from '@motofreela/ui';
import { supabase } from '../src/supabase';
import { usePushRegistration } from '../src/push';
import { useSoundSetup } from '../src/sounds';
import { hireIntent } from '../src/hire';
import { foodCheckoutIntent } from '../src/food';
import { claimCustomerRef } from '../src/customerRef';
// Guarda o código de indicação que veio pelo link /i/{código} (30 dias).
import '../src/referral';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
// Mapa real (Google) quando houver chave; sem ela, o mapa desenhado.
setMapsKey(process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY);
const hideNativeSplash = () => SplashScreen.hideAsync().catch(() => undefined);

/** Telas de "depois do cadastro" que um usuário já completo ainda pode ver. */
const POST_SIGNUP = ['cadastro', 'pronto', 'empresa', 'equipe'];

/** Leva cada pessoa para o lugar certo: acesso, cadastro ou app. */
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
      // Cardápio online: vitrine, cardápio, produto e sacola abrem sem login.
      const foodPublic = group === 'food' && screen !== 'finalizar' && screen !== 'pedido';
      // Convite do Rewards (/r/{código}) também abre sem login.
      if (group !== '(auth)' && group !== 'r' && !foodPublic) router.replace('/(auth)');
      return;
    }
    if (!profile) return;
    if (profile.role === 'motoboy') {
      if (screen !== 'parceiro') router.replace('/(auth)/parceiro');
      return;
    }
    if (!isProfileComplete(profile)) {
      if (screen !== 'cadastro') router.replace('/(auth)/cadastro');
      return;
    }
    // Veio da página pública de um profissional: continua a contratação depois do login.
    if (hireIntent.get() && group !== 'contratar' && (group === '(auth)' || group === undefined)) {
      router.replace('/contratar');
      return;
    }
    // Saiu da sacola do cardápio online para entrar: volta para a sacola.
    if (foodCheckoutIntent.get() && (group === '(auth)' || group === undefined)) {
      foodCheckoutIntent.clear();
      router.replace('/food/sacola');
      return;
    }
    if (group === '(auth)' && !POST_SIGNUP.includes(screen ?? '')) router.replace('/(tabs)');
  }, [status, profile, segments, router]);

  // Convite de cliente guardado antes do login: registra assim que o cadastro estiver completo.
  const { client } = useAuth();
  const ready = status === 'logado' && profile?.role === 'cliente' && isProfileComplete(profile);
  useEffect(() => {
    if (ready) void claimCustomerRef(client);
  }, [ready, client]);

  return status;
}

function Navigator() {
  const status = useAuthGate();
  usePushRegistration();
  useSoundSetup();
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: light.bg } }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="notificacoes" />
        <Stack.Screen name="mapa" />
        <Stack.Screen name="contratar" />
        <Stack.Screen name="food" />
        <Stack.Screen name="rewards" />
        <Stack.Screen name="r" />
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
        <InstallBanner appName="MotoFreela" />
        <View style={{ flex: 1 }}>{children}</View>
      </View>
      <InstallGuide
        appName="MotoFreela"
        iconUrl="/icons/icon-192.png"
        benefits={[
          'Abre direto da tela inicial, sem digitar o site',
          'Aviso quando o motoboy aceitar e entregar',
          'Tela cheia, mais rápido no dia a dia',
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
      {/* O app do cliente é só claro por enquanto. */}
      <ThemeProvider preference="claro" palette="cliente">
        <AuthProvider client={supabase}>
          <AppShell>
            <Navigator />
          </AppShell>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
