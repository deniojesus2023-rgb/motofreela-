import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ChatAvatar, ChatHeader, Conversation } from '../../../src/ChatKit';
import { goBack } from '../../../src/nav';
import { supabase } from '../../../src/supabase';

/** Conversa com o profissional do turno. */
export default function TurnoChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [title, setTitle] = useState('Profissional');
  useEffect(() => {
    if (!id) return;
    void supabase.rpc('shift_parties', { p_shift: id }).then(({ data }) => {
      const n = (data as { courier_name?: string } | null)?.courier_name;
      if (n) setTitle(n);
    });
  }, [id]);
  return (
    <Conversation
      refId={id}
      kind="shift"
      placeholder={`Mensagem para ${title.split(' ')[0]}`}
      quickReplies={['Pode chegar 10 min antes?', 'Estou no local', 'Obrigado!']}
      header={
        <ChatHeader
          onBack={() => goBack('/(tabs)/mensagens')}
          avatar={<ChatAvatar name={title} tone="escuro" />}
          title={title}
          subtitle="Turno contratado"
        />
      }
    />
  );
}
