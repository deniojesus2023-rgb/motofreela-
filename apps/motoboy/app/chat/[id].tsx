import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth, useOrderChat } from '@motofreela/auth';
import { fetchOrder } from '@motofreela/db';
import { ChatScreen } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

/** Conversa com o cliente do pedido. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const { messages, send } = useOrderChat(supabase, id, profile?.id);
  const [title, setTitle] = useState('Cliente');
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!id) return;
    void fetchOrder(supabase, id).then((o) => {
      if (!o) return;
      setCode(o.code);
      if (o.recipient_name) setTitle(o.recipient_name);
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
      quickReplies={[
        'Estou a caminho',
        'Cheguei na retirada',
        'Cheguei no destino',
        'Pode descer, por favor?',
      ]}
    />
  );
}
