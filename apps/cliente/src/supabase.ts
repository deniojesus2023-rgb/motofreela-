import './polyfills';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createMotoFreelaClient } from '@motofreela/db';

/** Cliente Supabase do app (sessão salva no aparelho). */
export const supabase = createMotoFreelaClient({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '',
  storage: AsyncStorage,
  detectSessionInUrl: false,
});

// No celular, só renova o token com o app em primeiro plano.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
