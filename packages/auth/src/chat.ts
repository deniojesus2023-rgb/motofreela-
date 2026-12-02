import { useCallback, useEffect, useRef, useState } from 'react';
import { type ChatKind, fetchThreadId, type MotoFreelaClient, channelName } from '@motofreela/db';

export interface ChatMessage {
  id: string;
  body: string;
  sender_id: string;
  created_at: string;
  read_at: string | null;
  attachment_path: string | null;
}

const COLS = 'id, body, sender_id, created_at, read_at, attachment_path';

/** Foto que a pessoa escolheu para mandar na conversa. */
export interface ChatPhoto {
  uri: string;
  mimeType?: string;
}

/**
 * Mensagens da conversa em tempo real (tabela messages, protegida por RLS).
 * Marca como lidas as mensagens do outro lado enquanto a conversa está aberta.
 */
export function useOrderChat(
  client: MotoFreelaClient,
  refId: string | undefined,
  myId: string | undefined,
  kind: ChatKind = 'order',
) {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const marking = useRef(false);

  const markRead = useCallback(
    async (tid: string) => {
      if (marking.current) return;
      marking.current = true;
      await client.rpc('mark_thread_read', { p_thread: tid });
      marking.current = false;
    },
    [client],
  );

  const load = useCallback(
    async (tid: string) => {
      const { data } = await client
        .from('messages')
        .select(COLS)
        .eq('thread_id', tid)
        .order('created_at');
      setMessages((data as ChatMessage[] | null) ?? []);
      setLoaded(true);
    },
    [client],
  );

  useEffect(() => {
    if (!refId) return;
    let alive = true;
    void fetchThreadId(client, refId, kind).then((tid) => {
      if (!alive) return;
      if (!tid) return setLoaded(true);
      setThreadId(tid);
      void load(tid);
    });
    return () => {
      alive = false;
    };
  }, [client, refId, load, kind]);

  // Tudo que chegou do outro lado e ainda não foi lido vira lido.
  useEffect(() => {
    if (!threadId || !myId) return;
    if (messages.some((m) => m.sender_id !== myId && !m.read_at)) void markRead(threadId);
  }, [messages, threadId, myId, markRead]);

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
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `thread_id=eq.${threadId}`,
        },
        (p) => {
          const m = p.new as ChatMessage;
          setMessages((l) => l.map((x) => (x.id === m.id ? { ...x, read_at: m.read_at } : x)));
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, threadId]);

  const push = (data: ChatMessage | null) => {
    if (data) setMessages((l) => (l.some((x) => x.id === data.id) ? l : [...l, data]));
  };

  const send = useCallback(
    async (body: string) => {
      if (!threadId || !myId || !body.trim()) return;
      const { data, error } = await client
        .from('messages')
        .insert({ thread_id: threadId, sender_id: myId, body: body.trim() })
        .select(COLS)
        .single();
      if (error) throw new Error(chatError(error.message));
      push(data as ChatMessage);
    },
    [client, threadId, myId],
  );

  /** Envia uma foto (bucket privado chat/{conversa}/…). */
  const sendPhoto = useCallback(
    async (photo: ChatPhoto) => {
      if (!threadId || !myId) return;
      const mime = photo.mimeType ?? 'image/jpeg';
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      const path = `${threadId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const body = await (await fetch(photo.uri)).arrayBuffer();
      const up = await client.storage.from('chat').upload(path, body, { contentType: mime });
      if (up.error) throw new Error(chatError(up.error.message, 'Não foi possível enviar a foto.'));
      const { data, error } = await client
        .from('messages')
        .insert({ thread_id: threadId, sender_id: myId, body: 'Foto', attachment_path: path })
        .select(COLS)
        .single();
      if (error) throw new Error(chatError(error.message));
      push(data as ChatMessage);
    },
    [client, threadId, myId],
  );

  return { messages, send, sendPhoto, ready: Boolean(threadId), loaded, threadId };
}

function chatError(msg: string, fallback = 'Não foi possível enviar. Tente de novo.') {
  return /row-level security|policy/i.test(msg)
    ? 'Esta conversa foi encerrada e agora é só leitura.'
    : fallback;
}

const signed = new Map<string, { url: string; until: number }>();

/** Endereço temporário (1 h) da foto anexada; só quem participa da conversa consegue abrir. */
export function useChatPhoto(client: MotoFreelaClient, path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(() => {
    const c = path ? signed.get(path) : undefined;
    return c && c.until > Date.now() ? c.url : null;
  });
  useEffect(() => {
    if (!path) return;
    const c = signed.get(path);
    if (c && c.until > Date.now()) return setUrl(c.url);
    let alive = true;
    void client.storage
      .from('chat')
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (!data?.signedUrl || !alive) return;
        signed.set(path, { url: data.signedUrl, until: Date.now() + 3_300_000 });
        setUrl(data.signedUrl);
      });
    return () => {
      alive = false;
    };
  }, [client, path]);
  return url;
}

/** Quantas mensagens não lidas o cliente tem (ponto vermelho da barra). Atualiza ao vivo. */
export function useUnreadMessages(client: MotoFreelaClient, myId: string | undefined) {
  const [n, setN] = useState(0);
  const load = useCallback(async () => {
    const { data } = await client.rpc('my_unread_messages');
    setN(typeof data === 'number' ? data : 0);
  }, [client]);
  useEffect(() => {
    if (!myId) return;
    void load();
    const ch = client
      .channel(channelName(`unread-${myId}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        void load();
      })
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, myId, load]);
  return { unread: n, refresh: load };
}
