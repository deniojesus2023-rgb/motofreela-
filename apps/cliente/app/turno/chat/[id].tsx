import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth, useOrderChat } from '@motofreela/auth';
import { ChatScreen } from '@motofreela/ui/native';
import { supabase } from '../../../src/supabase';

/** Conversa com o profissional do turno. */
export default function TurnoChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const { messages, send } = useOrderChat(supabase, id, profile?.id, 'shift');
  const [title, setTitle] = useState('Profissional');
  useEffect(() => {
    if (!id) return;
    void supabase.rpc('shift_parties', { p_shift: id }).then(({ data }) => {
      const n = (data as { courier_name?: string } | null)?.courier_name;
      if (n) setTitle(n);
    });
  }, [id]);
  return (
    <ChatScreen
      title={title}
      subtitle="Turno"
      messages={messages.map((m) => ({
        id: m.id,
        body: m.body,
        at: m.created_at,
        mine: m.sender_id === profile?.id,
      }))}
      onSend={send}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      quickReplies={['Pode chegar 10 min antes?', 'Estou no local', 'Obrigado!']}
    />
  );
}
