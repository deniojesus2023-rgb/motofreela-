import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth, useOrderChat } from '@motofreela/auth';
import { ChatScreen } from '@motofreela/ui/native';
import { fetchCourier, fetchOrder } from '../../../src/orders';
import { supabase } from '../../../src/supabase';

/** Conversa com o motoboy do pedido. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const { messages, send } = useOrderChat(supabase, id, profile?.id);
  const [title, setTitle] = useState('Motoboy');
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!id) return;
    void fetchOrder(supabase, id).then(async (o) => {
      if (!o) return;
      setCode(o.code);
      if (o.courier_id) {
        const c = await fetchCourier(supabase, o.courier_id);
        if (c?.name) setTitle(c.name);
      }
    });
  }, [id]);
  return (
    <ChatScreen
      title={title}
      subtitle={code ? `Pedido ${code}` : undefined}
      messages={messages.map((m) => ({
        id: m.id,
        body: m.body,
        at: m.created_at,
        mine: m.sender_id === profile?.id,
      }))}
      onSend={send}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      quickReplies={['Estou descendo', 'Pode deixar na portaria', 'Obrigado!']}
    />
  );
}
