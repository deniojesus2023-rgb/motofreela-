import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  renderNotification,
  type MotoFreelaClient,
  type NotificationRow,
  channelName,
} from '@motofreela/db';

export interface InboxEntry {
  id: string;
  title: string;
  body: string;
  icon: string;
  tone: 'sucesso' | 'aviso' | 'alerta' | 'neutro';
  at: string;
  unread: boolean;
  url?: string;
  template: string;
  payload: Record<string, unknown>;
}

const toEntry = (n: NotificationRow): InboxEntry => {
  const r = renderNotification(n);
  return {
    id: n.id,
    title: r.title,
    body: r.body,
    icon: r.icon,
    tone: r.tone,
    url: r.url,
    at: n.created_at,
    unread: !n.read_at,
    template: n.template,
    payload: (n.payload ?? {}) as Record<string, unknown>,
  };
};

/** Notificações por página na central. */
const INBOX_PAGE = 40;

/** Notificações da pessoa (sininho), em tempo real, com contador de não lidas. */
export function useInbox(client: MotoFreelaClient, myId: string | undefined) {
  const [items, setItems] = useState<InboxEntry[] | null>(null);
  const [limit, setLimit] = useState(INBOX_PAGE);
  const [hasMore, setHasMore] = useState(false);
  const reload = useCallback(async () => {
    if (!myId) return;
    const { data } = await client
      .from('notifications')
      .select('id, template, payload, created_at, read_at')
      .eq('profile_id', myId)
      .order('created_at', { ascending: false })
      .limit(limit);
    const rows = (data as NotificationRow[]) ?? [];
    setItems(rows.map(toEntry));
    setHasMore(rows.length === limit);
  }, [client, myId, limit]);

  /** Próxima página (as notificações mais antigas). */
  const loadMore = useCallback(() => setLimit((n) => n + INBOX_PAGE), []);

  /** Apaga notificações da pessoa (as da fila de envio ficam). */
  const remove = useCallback(
    async (ids: string[]) => {
      if (!ids.length) return;
      setItems((l) => l?.filter((x) => !ids.includes(x.id)) ?? l);
      await client.from('notifications').delete().in('id', ids);
    },
    [client],
  );

  /** Limpa todas as notificações. */
  const clearAll = useCallback(async () => {
    if (!myId) return;
    setItems([]);
    setHasMore(false);
    await client.from('notifications').delete().eq('profile_id', myId).neq('status', 'pendente');
    await reload();
  }, [client, myId, reload]);

  useEffect(() => {
    void reload();
    if (!myId) return;
    const ch = client
      .channel(channelName(`inbox-${myId}`))
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `profile_id=eq.${myId}`,
        },
        (p) => {
          const e = toEntry(p.new as NotificationRow);
          setItems((l) => (l?.some((x) => x.id === e.id) ? l : [e, ...(l ?? [])]));
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, myId, reload]);

  const markAllRead = useCallback(async () => {
    setItems((l) => l?.map((x) => ({ ...x, unread: false })) ?? l);
    await client.rpc('mark_notifications_read');
  }, [client]);

  const markRead = useCallback(
    async (id: string) => {
      setItems((l) => l?.map((x) => (x.id === id ? { ...x, unread: false } : x)) ?? l);
      await client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    },
    [client],
  );

  /** Grupo (ex.: várias mensagens da mesma pessoa) lido de uma vez. */
  const markManyRead = useCallback(
    async (ids: string[]) => {
      setItems((l) => l?.map((x) => (ids.includes(x.id) ? { ...x, unread: false } : x)) ?? l);
      await client.rpc('mark_notifications_read_ids', { p_ids: ids });
    },
    [client],
  );

  return {
    items,
    unread: (items ?? []).filter((x) => x.unread).length,
    hasMore,
    loadMore,
    remove,
    clearAll,
    reload,
    markAllRead,
    markRead,
    markManyRead,
  };
}

type InboxValue = ReturnType<typeof useInbox>;
const InboxContext = createContext<InboxValue | null>(null);

/** Uma assinatura só por app (o contador do sininho e a tela usam a mesma lista). */
export function InboxProvider({
  client,
  myId,
  children,
}: {
  client: MotoFreelaClient;
  myId: string | undefined;
  children: ReactNode;
}) {
  const value = useInbox(client, myId);
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}

export function useInboxContext(): InboxValue {
  const v = useContext(InboxContext);
  if (!v) throw new Error('useInboxContext fora do InboxProvider');
  return v;
}
