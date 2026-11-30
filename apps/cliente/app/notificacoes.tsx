import { router } from 'expo-router';
import { useAuth, useInboxContext } from '@motofreela/auth';
import { InboxScreen, PushPromptCard } from '@motofreela/ui/native';
import { enableWebPush } from '../src/push';
import { supabase } from '../src/supabase';

/** Sininho: avisos de pedidos, turnos, mensagens e suporte. */
export default function Notificacoes() {
  const { profile } = useAuth();
  const { items, markAllRead, markRead } = useInboxContext();
  return (
    <InboxScreen
      items={items}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      onMarkAll={() => void markAllRead()}
      onOpen={(n) => {
        void markRead(n.id);
        if (n.url) router.push(n.url as never);
      }}
      header={
        profile ? (
          <PushPromptCard
            reason="Saiba na hora quando o motoboy aceitar, coletar e entregar."
            onEnable={() => enableWebPush(supabase, profile.id)}
          />
        ) : null
      }
      footer={null}
    />
  );
}
