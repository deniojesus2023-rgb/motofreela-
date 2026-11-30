'use client';

import { createMotoFreelaClient, type MotoFreelaClient } from '@motofreela/db';

let client: MotoFreelaClient | null = null;

/** Cliente Supabase do painel (sessão no localStorage do navegador). */
export function getSupabase(): MotoFreelaClient {
  client ??= createMotoFreelaClient({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_KEY ?? '',
    detectSessionInUrl: false,
  });
  return client;
}

export const ADMIN_ROLE_LABEL: Record<string, string> = {
  super_admin: 'Super-admin',
  operacao: 'Operação',
  financeiro: 'Financeiro',
  suporte: 'Suporte',
};
