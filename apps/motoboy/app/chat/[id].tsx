import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth, useOrderChat } from '@motofreela/auth';
import { fetchOrder } from '@motofreela/db';
import { ChatScreen } from '@motofreela/ui/native';
import { chatItems, pickChatPhoto } from '../../src/chatPhoto';
import { supabase } from '../../src/supabase';

/** Conversa com o cliente do pedido. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const { messages, send, sendPhoto } = useOrderChat(supabase, id, profile?.id);
  const [closed, setClosed] = useState(false);
  const [title, setTitle] = useState('Cliente');
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!id) return;
    void fetchOrder(supabase, id).then((o) => {
      if (!o) return;
      setCode(o.code);
      const end = ['entregue', 'cancelada', 'sem_profissionais'].includes(o.status)
        ? (o.delivered_at ?? o.updated_at)
        : null;
      setClosed(!!end && Date.now() - new Date(end).getTime() > 24 * 3600_000);
      if (o.recipient_name) setTitle(o.recipient_name);
    });
  }, [id]);
  return (
    <ChatScreen
      title={title}
      subtitle={code ? `Pedido ${code}` : undefined}
      messages={chatItems(messages, profile?.id)}
      onSend={send}
      readOnly={closed}
      onAttach={async () => {
        const p = await pickChatPhoto();
        if (p) await sendPhoto(p);
      }}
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
