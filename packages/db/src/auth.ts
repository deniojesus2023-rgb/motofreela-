import { FunctionsHttpError } from '@supabase/supabase-js';
import type { MotoFreelaClient } from './client';
import type { Tables } from './types';

export type SignupRole = 'cliente' | 'empresa_membro' | 'motoboy';

/** Erro de autenticação com mensagem pronta para mostrar na tela (pt-BR). */
export class AuthError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'erro',
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

async function invokeOtp<T>(client: MotoFreelaClient, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.functions.invoke('auth-otp', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = (await error.context.json().catch(() => null)) as {
        error?: { message?: string; code?: string };
      } | null;
      throw new AuthError(
        payload?.error?.message ?? 'Algo deu errado. Tente de novo.',
        payload?.error?.code,
      );
    }
    throw new AuthError('Sem conexão. Confira a internet e tente de novo.', 'rede');
  }
  return data as T;
}

export interface SendCodeResult {
  sent: boolean;
  /** "teste" enquanto SMS_LIVE=false: o código vem em `devCode`. */
  channel: 'sms' | 'teste';
  existing: boolean;
  devCode?: string;
}

/** Pede o código de 6 dígitos para o celular. */
export async function sendCode(client: MotoFreelaClient, phone: string): Promise<SendCodeResult> {
  const r = await invokeOtp<{
    sent: boolean;
    channel: 'sms' | 'teste';
    existing: boolean;
    dev_code?: string;
  }>(client, {
    action: 'send',
    phone,
  });
  return { sent: r.sent, channel: r.channel, existing: r.existing, devCode: r.dev_code };
}

/** Confere o código e abre a sessão. `role` só vale para conta nova. */
export async function verifyCode(
  client: MotoFreelaClient,
  phone: string,
  code: string,
  role: SignupRole = 'cliente',
): Promise<{ isNew: boolean }> {
  const r = await invokeOtp<{
    is_new: boolean;
    session: { access_token: string; refresh_token: string };
  }>(client, {
    action: 'verify',
    phone,
    code,
    role,
  });
  const { error } = await client.auth.setSession(r.session);
  if (error) throw new AuthError('Não foi possível entrar agora.', 'sessao');
  return { isNew: r.is_new };
}

export async function signInWithEmail(
  client: MotoFreelaClient,
  email: string,
  password: string,
): Promise<void> {
  const { error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) {
    throw new AuthError(
      error.message.includes('Invalid login')
        ? 'E-mail ou senha incorretos.'
        : 'Não foi possível entrar agora.',
      'credenciais',
    );
  }
}

export async function signOut(client: MotoFreelaClient): Promise<void> {
  await client.auth.signOut();
}

/** LGPD: anonimiza a conta e bloqueia o login. */
export async function deleteAccount(client: MotoFreelaClient): Promise<void> {
  await invokeOtp(client, { action: 'delete' });
  await client.auth.signOut({ scope: 'local' });
}

export type Profile = Tables<'profiles'> & {
  couriers: Pick<Tables<'couriers'>, 'status' | 'docs_pending' | 'online'> | null;
};

/** Perfil do usuário logado (com o status de parceiro, se houver). */
export async function fetchMyProfile(client: MotoFreelaClient): Promise<Profile | null> {
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await client
    .from('profiles')
    .select('*, couriers(status, docs_pending, online)')
    .eq('id', auth.user.id)
    .maybeSingle();
  if (error) throw new AuthError('Não foi possível carregar seu perfil.', 'perfil');
  return data as Profile | null;
}

/** Perfil completo = já tem nome (passou pela tela "Seus dados"). */
export const isProfileComplete = (p: Profile | null): boolean =>
  Boolean(p && p.full_name.trim().length >= 3);

export const TERMS_VERSION = '2026-11';

/** Converte erros do PostgREST/RPC em mensagem legível. */
export function rpcMessage(
  error: { message?: string } | null,
  fallback = 'Algo deu errado. Tente de novo.',
): string {
  const m = error?.message ?? '';
  return m && !m.startsWith('{') && m.length < 160 ? m : fallback;
}

/**
 * Envia a foto de perfil para o bucket público `avatars/{id}/` e grava em `profiles.avatar_url`.
 * Apaga as fotos antigas da pessoa (melhor esforço).
 */
export async function uploadAvatar(
  client: MotoFreelaClient,
  userId: string,
  file: { uri: string; mimeType: string; ext: string },
): Promise<string> {
  const body = await (await fetch(file.uri)).arrayBuffer();
  const name = `avatar-${Date.now()}.${file.ext}`;
  const up = await client.storage
    .from('avatars')
    .upload(`${userId}/${name}`, body, { contentType: file.mimeType, upsert: false });
  if (up.error) throw new AuthError('Não foi possível enviar a foto. Tente de novo.', 'foto');
  const url = client.storage.from('avatars').getPublicUrl(`${userId}/${name}`).data.publicUrl;
  const { error } = await client.from('profiles').update({ avatar_url: url }).eq('id', userId);
  if (error) throw new AuthError('Não foi possível salvar a foto. Tente de novo.', 'foto');
  const old = await client.storage.from('avatars').list(userId);
  const stale = (old.data ?? []).filter((f) => f.name !== name).map((f) => `${userId}/${f.name}`);
  if (stale.length) await client.storage.from('avatars').remove(stale);
  return url;
}
