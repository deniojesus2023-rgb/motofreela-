import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from '@supabase/supabase-js';
import type { Database } from './types';

export type MotoFreelaClient = SupabaseClient<Database>;

export interface ClientConfig {
  url: string;
  /** Chave publicável (sb_publishable_…) ou anon. Nunca a service role no app. */
  publishableKey: string;
  /** Storage de sessão do app (AsyncStorage no Expo; padrão do navegador no admin). */
  storage?: NonNullable<SupabaseClientOptions<'public'>['auth']>['storage'];
  /** No app nativo não há URL de retorno; no admin, sim. */
  detectSessionInUrl?: boolean;
}

/** Cliente tipado com o schema `public` do MotoFreela. */
export function createMotoFreelaClient({
  url,
  publishableKey,
  storage,
  detectSessionInUrl = false,
}: ClientConfig): MotoFreelaClient {
  if (!url || !publishableKey) {
    throw new Error(
      'Supabase não configurado: defina EXPO_PUBLIC_SUPABASE_URL/KEY ou NEXT_PUBLIC_SUPABASE_URL/KEY.',
    );
  }
  return createClient<Database>(url, publishableKey, {
    auth: { storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl },
    global: { headers: { 'x-client-info': 'motofreela' } },
  });
}

/**
 * Nome único para um canal de tempo real. O Supabase devolve o canal existente quando o nome
 * se repete; se duas telas usam o mesmo nome, a segunda quebra ("cannot add callbacks after
 * subscribe") e uma derruba a outra ao sair. Use sempre: `client.channel(channelName('ofertas'))`.
 */
export const channelName = (base: string) => `${base}-${Math.random().toString(36).slice(2, 10)}`;
