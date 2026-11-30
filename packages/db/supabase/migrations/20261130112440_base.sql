-- MotoFreela · 0001 · extensões, schema privado, enums e funções auxiliares
-- Funções do schema `private` não são expostas pela API (PostgREST só expõe `public`).

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- ─── Enums ───────────────────────────────────────────────────────────────────
create type public.user_role as enum ('cliente', 'empresa_membro', 'motoboy', 'admin');
create type public.admin_role as enum ('super_admin', 'operacao', 'financeiro', 'suporte');
create type public.theme_pref as enum ('claro', 'escuro', 'sistema');
create type public.member_role as enum ('admin', 'solicitante');
create type public.courier_status as enum ('pendente', 'em_analise', 'aprovado', 'bloqueado');
create type public.document_kind as enum ('cnh_frente', 'cnh_verso', 'crlv', 'selfie');
create type public.document_status as enum ('enviado', 'em_analise', 'aprovado', 'recusado');
create type public.fuel_rule as enum ('incluso', 'parte');
create type public.availability_kind as enum ('disponivel', 'bloqueado');
create type public.pix_key_type as enum ('cpf', 'cnpj', 'email', 'telefone', 'aleatoria');
create type public.order_type as enum ('express', 'empresa', 'agendada', 'recorrente');
create type public.order_status as enum (
  'pendente', 'buscando', 'aceita', 'a_caminho_retirada', 'coletado', 'em_transito',
  'entregue', 'cancelada', 'sem_profissionais'
);
create type public.package_size as enum ('P', 'M', 'G');
create type public.delivery_category as enum ('documentos', 'compras', 'pecas', 'presente', 'outros');
create type public.payment_method as enum ('pix', 'cartao', 'dinheiro');
create type public.payment_status as enum ('pendente', 'autorizado', 'pago', 'estornado', 'falhou');
create type public.offer_response as enum ('aceita', 'recusada', 'expirada');
create type public.shift_status as enum ('aguardando', 'confirmado', 'recusado', 'cancelado', 'concluido');
create type public.wallet_kind as enum ('ganho', 'taxa', 'saque', 'ajuste');
create type public.payout_status as enum ('solicitado', 'processando', 'pago', 'falhou');
create type public.notification_channel as enum ('push', 'whatsapp', 'sms');
create type public.notification_status as enum ('pendente', 'enviada', 'falhou', 'simulada');
create type public.report_status as enum ('aberta', 'em_analise', 'resolvida', 'descartada');
create type public.ticket_status as enum ('aberto', 'em_andamento', 'aguardando_usuario', 'resolvido');
create type public.ticket_priority as enum ('baixa', 'media', 'alta');

-- ─── Chave de criptografia (Supabase Vault) ─────────────────────────────────
-- Gerada no servidor; nunca sai do banco. Usada para CPF, chave Pix e código de segurança.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'mf_data_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'mf_data_key',
      'Chave simétrica MotoFreela para dados sensíveis');
  end if;
end $$;

create or replace function private.data_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'mf_data_key' limit 1;
$$;

create or replace function private.encrypt_text(plain text)
returns bytea
language sql
stable
security definer
set search_path = ''
as $$
  select case when plain is null then null
    else extensions.pgp_sym_encrypt(plain, private.data_key(), 'cipher-algo=aes256') end;
$$;

create or replace function private.decrypt_text(cipher bytea)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when cipher is null then null
    else extensions.pgp_sym_decrypt(cipher, private.data_key()) end;
$$;

/** HMAC determinístico para unicidade/busca sem guardar o valor em claro (ex.: CPF). */
create or replace function private.blind_index(plain text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when plain is null then null
    else encode(extensions.hmac(plain, private.data_key(), 'sha256'), 'hex') end;
$$;

revoke all on function private.data_key() from public, anon, authenticated;
revoke all on function private.encrypt_text(text) from public, anon, authenticated;
revoke all on function private.decrypt_text(bytea) from public, anon, authenticated;
revoke all on function private.blind_index(text) from public, anon, authenticated;

-- ─── Papel a partir do JWT ──────────────────────────────────────────────────
-- O claim `user_role`/`admin_role` é injetado pelo Custom Access Token Hook (migration 0006).
create or replace function private.jwt_role()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'user_role', '');
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.jwt_role() = 'admin';
$$;

/** Admin com um dos papéis informados (super_admin sempre passa). */
create or replace function private.has_admin_role(variadic roles public.admin_role[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_admin() and (
    auth.jwt() ->> 'admin_role' = 'super_admin'
    or (auth.jwt() ->> 'admin_role') = any (roles::text[])
  );
$$;

grant execute on function private.jwt_role() to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.has_admin_role(public.admin_role[]) to authenticated;

-- ─── updated_at automático ──────────────────────────────────────────────────
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;
