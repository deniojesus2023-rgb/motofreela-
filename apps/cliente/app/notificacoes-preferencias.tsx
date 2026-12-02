import { router } from 'expo-router';
import { NC_PREFS, useAuth, useNotificationPrefs } from '@motofreela/auth';
import { NotificationPrefsScreen, PushPromptCard } from '@motofreela/ui/native';
import { useCompanyMode } from '../src/company';
import { goBack } from '../src/nav';
import { enableWebPush } from '../src/push';
import { supabase } from '../src/supabase';

/** Engrenagem da central: quais avisos tocam no celular. */
export default function PreferenciasNotificacao() {
  const { client, profile } = useAuth();
  const { company } = useCompanyMode();
  const { values, set } = useNotificationPrefs(client, profile?.id);
  return (
    <NotificationPrefsScreen
      options={NC_PREFS[company ? 'empresa' : 'cliente']}
      values={values}
      onChange={(k, on) => void set(k, on)}
      onBack={() => (router.canGoBack() ? router.back() : goBack('/notificacoes'))}
      header={
        profile ? (
          <PushPromptCard
            reason="Ative para receber os avisos com o celular bloqueado."
            onEnable={() => enableWebPush(supabase, profile.id)}
          />
        ) : null
      }
    />
  );
}
