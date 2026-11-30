import { router } from 'expo-router';
import { useAuth, useInboxContext } from '@motofreela/auth';
import { Button, InboxScreen, PushPromptCard } from '@motofreela/ui/native';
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
            reason="Receba o alerta de nova entrega mesmo com o celular bloqueado."
            onEnable={() => enableWebPush(supabase, profile.id)}
          />
        ) : null
      }
      footer={
        <Button
          label="Ver mensagens simuladas do WhatsApp"
          variant="ghost"
          size="sm"
          iconLeft="MessageCircle"
          onPress={() => router.push('/whatsapp')}
        />
      }
    />
  );
}
