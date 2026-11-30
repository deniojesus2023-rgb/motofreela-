import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useAuth } from '@motofreela/auth';
import type { MotoFreelaClient } from '@motofreela/db';
import {
  currentWebPushSubscription,
  registerServiceWorker,
  subscribeWebPush,
} from '@motofreela/ui/native';

const VAPID = process.env.EXPO_PUBLIC_VAPID_KEY ?? '';
const APP = 'motoboy';

/** Grava (ou renova) o aparelho em push_tokens. */
async function saveToken(
  client: MotoFreelaClient,
  profileId: string,
  token: string,
  platform: 'ios' | 'android' | 'web',
) {
  await client.from('push_tokens').delete().eq('token', token);
  await client.from('push_tokens').insert({ profile_id: profileId, token, platform, app: APP });
}

/** Web: pede permissão (chamar num toque) e salva a inscrição do navegador. */
export async function enableWebPush(client: MotoFreelaClient, profileId: string): Promise<boolean> {
  const sub = await subscribeWebPush(VAPID);
  if (!sub) return false;
  await saveToken(client, profileId, sub, 'web');
  return true;
}

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Registra o aparelho para push (Expo) depois do login e salva o token em push_tokens.
 * A Edge Function `notify` envia para esses tokens a cada notificação nova.
 * No navegador e no simulador não faz nada.
 */
export function usePushRegistration() {
  const { client, profile } = useAuth();
  useEffect(() => {
    if (Platform.OS === 'web') {
      registerServiceWorker();
      // Já autorizado antes: renova a inscrição para esta conta.
      if (profile) {
        void currentWebPushSubscription().then((sub) => {
          if (sub) void saveToken(client, profile.id, sub, 'web');
        });
      }
      return;
    }
    if (!profile || !Device.isDevice) return;
    let cancelled = false;
    void (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'MotoFreela',
            importance: Notifications.AndroidImportance.HIGH,
          });
          // Nova entrega/turno: canal próprio com o alerta chamativo e vibração forte.
          await Notifications.setNotificationChannelAsync('ofertas', {
            name: 'Novas entregas e turnos',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'oferta.wav',
            vibrationPattern: [0, 400, 150, 400, 150, 400],
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
        }
        const current = await Notifications.getPermissionsAsync();
        const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
        if (!granted || cancelled) return;
        const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
        const { data: token } = await Notifications.getExpoPushTokenAsync(
          projectId ? { projectId } : undefined,
        );
        if (cancelled) return;
        await client.from('push_tokens').delete().eq('token', token);
        await client
          .from('push_tokens')
          .insert({ profile_id: profile.id, token, platform: Platform.OS, app: 'motoboy' });
      } catch {
        // Sem projectId do EAS (Expo Go antigo) ou sem permissão: segue sem push.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, profile]);
}
