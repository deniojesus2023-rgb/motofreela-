import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { fetchMyProfile, type MotoFreelaClient, type Profile } from '@motofreela/db';

export type AuthStatus = 'carregando' | 'deslogado' | 'logado';

interface AuthValue {
  client: MotoFreelaClient;
  status: AuthStatus;
  session: Session | null;
  profile: Profile | null;
  /** Recarrega o perfil depois de uma RPC que o altera (cadastro, empresa, envio para análise). */
  refreshProfile: () => Promise<Profile | null>;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Mantém a sessão do Supabase e o perfil do usuário em sincronia. */
export function AuthProvider({
  client,
  children,
}: {
  client: MotoFreelaClient;
  children: ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<AuthStatus>('carregando');
  const userId = useRef<string | null>(null);

  const refreshProfile = useCallback(async () => {
    try {
      const p = await fetchMyProfile(client);
      setProfile(p);
      return p;
    } catch {
      return null;
    }
  }, [client]);

  useEffect(() => {
    let alive = true;
    const apply = async (s: Session | null) => {
      if (!alive) return;
      setSession(s);
      if (!s) {
        userId.current = null;
        setProfile(null);
        setStatus('deslogado');
        return;
      }
      // Só recarrega o perfil quando muda o usuário (evita refetch a cada refresh de token).
      if (userId.current !== s.user.id) {
        userId.current = s.user.id;
        const p = await fetchMyProfile(client).catch(() => null);
        if (!alive) return;
        setProfile(p);
      }
      setStatus('logado');
    };
    client.auth.getSession().then(({ data }) => apply(data.session));
    const { data: sub } = client.auth.onAuthStateChange((_event, s) => {
      void apply(s);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [client]);

  const value = useMemo(
    () => ({ client, status, session, profile, refreshProfile }),
    [client, status, session, profile, refreshProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}

export function useSupabase(): MotoFreelaClient {
  return useAuth().client;
}
export {
  useChatPhoto,
  useOrderChat,
  useUnreadMessages,
  type ChatMessage,
  type ChatPhoto,
} from './chat';
export { openTicket, TICKET_STATUS, useTickets, type Ticket } from './support';
export { InboxProvider, useInbox, useInboxContext, type InboxEntry } from './inbox';
export { arrivalLabel, useRoute } from './maps';
export {
  HISTORY_PAGE,
  clearHistory,
  fetchHidden,
  hideItems,
  usePaged,
  useSelection,
  type HistoryKind,
} from './history';
export { useCity, type CityInfo } from './city';
export {
  NC_FILTERS,
  NC_PREFS,
  buildNotificationCenter,
  ncCountdown,
  ncFilter,
  ncFilterOf,
  ncRefIds,
  ncTime,
  useNotificationCenterData,
  useNotificationPrefs,
  type NCAction,
  type NCItem,
  type NCModel,
  type NCRefs,
  type NCRing,
  type NCRole,
  type PendingAction,
} from './notificationCenter';
