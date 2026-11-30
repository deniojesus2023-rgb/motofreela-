import '../global.css';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'nativewind';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAppFonts, useTheme } from '@motofreela/ui/native';
import { AppearanceProvider } from '../src/themePreference';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function ThemedStack() {
  const { colors, scheme } = useTheme();
  const { setColorScheme } = useColorScheme();
  // Mantém as classes `dark:` do NativeWind em sincronia com o tema resolvido.
  useEffect(() => setColorScheme(scheme), [scheme, setColorScheme]);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="preview" options={{ presentation: 'modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useAppFonts();

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <AppearanceProvider>
        <ThemedStack />
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}
