import { router } from 'expo-router';
import { NC_PREFS, useAuth, useNotificationPrefs } from '@motofreela/auth';
import { NotificationPrefsScreen, PushPromptCard, PaletteScope } from '@motofreela/ui/native';
import { goBack } from '../src/nav';
import { enableWebPush } from '../src/push';
import { supabase } from '../src/supabase';

/** Engrenagem da central: quais avisos tocam no celular. */
function PreferenciasNotificacaoScreen() {
  const { client, profile } = useAuth();
  const { values, set } = useNotificationPrefs(client, profile?.id);
  return (
    <NotificationPrefsScreen
      options={NC_PREFS.parceiro}
      values={values}
      onChange={(k, on) => void set(k, on)}
      onBack={() => (router.canGoBack() ? router.back() : goBack('/notificacoes'))}
      header={
        profile ? (
          <PushPromptCard
            reason="Ative para receber ofertas com o celular bloqueado."
            onEnable={() => enableWebPush(supabase, profile.id)}
          />
        ) : null
      }
    />
  );
}

/** Perfil e telas ligadas a ele ficam com a paleta de antes (fora do estilo 42a). */
export default function PreferenciasNotificacao() {
  return (
    <PaletteScope palette="padrao">
      <PreferenciasNotificacaoScreen />
    </PaletteScope>
  );
}
