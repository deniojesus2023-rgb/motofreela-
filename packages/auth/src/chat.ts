import { useCallback, useEffect, useState } from 'react';
import { fetchThreadId, type MotoFreelaClient, channelName } from '@motofreela/db';

export interface ChatMessage {
  id: string;
  body: string;
  sender_id: string;
  created_at: string;
}

/** Mensagens do pedido em tempo real (tabela messages, protegida por RLS). */
export function useOrderChat(
  client: MotoFreelaClient,
  orderId: string | undefined,
  myId: string | undefined,
  kind: 'order' | 'shift' | 'ticket' = 'order',
) {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const load = useCallback(
    async (tid: string) => {
      const { data } = await client
        .from('messages')
        .select('id, body, sender_id, created_at')
        .eq('thread_id', tid)
        .order('created_at');
      setMessages(data ?? []);
    },
    [client],
  );

  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    void fetchThreadId(client, orderId, kind).then((tid) => {
      if (!alive || !tid) return;
      setThreadId(tid);
      void load(tid);
    });
    return () => {
      alive = false;
    };
  }, [client, orderId, load, kind]);

  useEffect(() => {
    if (!threadId) return;
    const ch = client
      .channel(channelName(`chat-${threadId}`))
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `thread_id=eq.${threadId}`,
        },
        (p) => {
          const m = p.new as ChatMessage;
          setMessages((l) => (l.some((x) => x.id === m.id) ? l : [...l, m]));
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, threadId]);

  const send = useCallback(
    async (body: string) => {
      if (!threadId || !myId || !body.trim()) return;
      const { data } = await client
        .from('messages')
        .insert({ thread_id: threadId, sender_id: myId, body: body.trim() })
        .select('id, body, sender_id, created_at')
        .single();
      if (data) setMessages((l) => (l.some((x) => x.id === data.id) ? l : [...l, data]));
    },
    [client, threadId, myId],
  );

  return { messages, send, ready: Boolean(threadId) };
}
