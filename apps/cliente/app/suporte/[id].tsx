import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { TICKET_STATUS, useAuth, useOrderChat, type Ticket } from '@motofreela/auth';
import { ChatScreen } from '@motofreela/ui/native';

/** Conversa do chamado com o suporte. */
export default function Chamado() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, profile } = useAuth();
  const { messages, send } = useOrderChat(client, id, profile?.id, 'ticket');
  const [info, setInfo] = useState<{ subject: string; status: Ticket['status'] } | null>(null);
  useEffect(() => {
    if (!id) return;
    void client
      .rpc('ticket_thread', { p_ticket: id })
      .then(({ data }) => setInfo(data as { subject: string; status: Ticket['status'] } | null));
  }, [client, id]);
  return (
    <ChatScreen
      title={info?.subject ?? 'Suporte MotoFreela'}
      subtitle={info ? `Suporte · ${TICKET_STATUS[info.status]}` : 'Suporte'}
      messages={messages.map((m) => ({
        id: m.id,
        body: m.body,
        at: m.created_at,
        mine: m.sender_id === profile?.id,
      }))}
      onSend={send}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/suporte'))}
    />
  );
}
