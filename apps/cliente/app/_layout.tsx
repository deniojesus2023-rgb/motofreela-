import '../global.css';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useAppFonts } from '@motofreela/ui/native';
import { light } from '@motofreela/ui';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [loaded, error] = useAppFonts();

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      {/* O app do cliente é só claro por enquanto. */}
      <ThemeProvider preference="claro">
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: light.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="preview" options={{ presentation: 'modal' }} />
        </Stack>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
