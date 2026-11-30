-- MotoFreela · 0009 · Etapa 3: login por código, cadastro dos perfis, convites e LGPD

-- ─── RPCs confiáveis podem passar pelas proteções de coluna ─────────────────
-- Uma RPC security definer marca a transação com mf.trusted = on antes de mudar
-- campos protegidos (papel, status do motoboy). O usuário não consegue setar isso
-- pela API, porque SET/set_config não é exposto pelo PostgREST.
create or replace function private.trusted()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('mf.trusted', true), '') = 'on';
$$;
grant execute on function private.trusted() to authenticated;

create or replace function private.guard_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_system() or private.trusted() or private.has_admin_role('super_admin') then
    return new;
  end if;
  if new.role is distinct from old.role or new.admin_role is distinct from old.admin_role
     or new.cpf_index is distinct from old.cpf_index or new.cpf_encrypted is distinct from old.cpf_encrypted
     or new.phone is distinct from old.phone or new.deleted_at is distinct from old.deleted_at then
    raise exception 'Papel, CPF e telefone só podem ser alterados pelo suporte' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function private.guard_courier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not (private.is_system() or private.trusted() or private.is_admin()) then
    if new.status is distinct from old.status or new.rating_avg is distinct from old.rating_avg
       or new.rating_count is distinct from old.rating_count or new.deliveries_count is distinct from old.deliveries_count
       or new.show_rate is distinct from old.show_rate or new.verified_at is distinct from old.verified_at
       or new.docs_pending is distinct from old.docs_pending then
      raise exception 'Campo controlado pela MotoFreela' using errcode = '42501';
    end if;
  end if;
  if new.online and new.status <> 'aprovado' then
    raise exception 'Cadastro ainda não aprovado: não é possível ficar online' using errcode = 'P0001';
  end if;
  if new.status in ('bloqueado', 'pendente', 'em_analise') then
    new.online := false;
  end if;
  if new.online and (new.last_lat is distinct from old.last_lat or new.last_lng is distinct from old.last_lng) then
    new.last_seen_at := now();
  end if;
  return new;
end $$;

alter table public.profiles add column contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- ─── Códigos de verificação (Edge Function auth-otp) ────────────────────────
create table private.otp_codes (
  phone text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts smallint not null default 0,
  sends smallint not null default 1,
  window_start timestamptz not null default now(),
  created_at timestamptz not null default now()
);

/** Gera um código de 6 dígitos para o telefone. Limite: 5 envios por hora. Só service role. */
create or replace function public.otp_issue(p_phone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r private.otp_codes;
  v_code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000))::text, 6, '0');
begin
  if p_phone !~ '^\+55\d{10,11}$' then
    raise exception 'Telefone inválido' using errcode = '22023';
  end if;
  select * into r from private.otp_codes where phone = p_phone for update;
  if r.phone is not null and r.window_start > now() - interval '1 hour' and r.sends >= 5 then
    raise exception 'Muitos códigos pedidos. Tente de novo em alguns minutos.' using errcode = 'P0001';
  end if;
  insert into private.otp_codes (phone, code_hash, expires_at, attempts, sends, window_start)
  values (p_phone, extensions.crypt(v_code, extensions.gen_salt('bf', 8)), now() + interval '10 minutes', 0, 1, now())
  on conflict (phone) do update set
    code_hash = excluded.code_hash,
    expires_at = excluded.expires_at,
    attempts = 0,
    sends = case when private.otp_codes.window_start > now() - interval '1 hour' then private.otp_codes.sends + 1 else 1 end,
    window_start = case when private.otp_codes.window_start > now() - interval '1 hour' then private.otp_codes.window_start else now() end;
  return v_code;
end $$;

/** Confere o código: 'ok' | 'invalido' | 'expirado' | 'bloqueado'. Até 5 tentativas. Só service role. */
create or replace function public.otp_consume(p_phone text, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r private.otp_codes;
begin
  select * into r from private.otp_codes where phone = p_phone for update;
  if r.phone is null or r.expires_at < now() then
    return 'expirado';
  end if;
  if r.attempts >= 5 then
    return 'bloqueado';
  end if;
  if p_code ~ '^\d{6}$' and extensions.crypt(p_code, r.code_hash) = r.code_hash then
    delete from private.otp_codes where phone = p_phone;
    return 'ok';
  end if;
  update private.otp_codes set attempts = attempts + 1 where phone = p_phone;
  return case when r.attempts + 1 >= 5 then 'bloqueado' else 'invalido' end;
end $$;

/** Usuário dono do telefone (para login de quem já tem conta). Só service role. */
create or replace function public.profile_id_by_phone(p_phone text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.profiles where phone = p_phone and deleted_at is null limit 1;
$$;

/** Grava telefone e papel inicial de uma conta recém-criada pela Edge Function. Só service role. */
create or replace function public.attach_phone(p_user uuid, p_phone text, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_role = 'admin' then
    raise exception 'Papel inválido' using errcode = '42501';
  end if;
  perform set_config('mf.trusted', 'on', true);
  update public.profiles set phone = p_phone, role = p_role,
    city_id = coalesce(city_id, (select id from public.cities where active order by created_at limit 1))
  where id = p_user;
  if p_role = 'motoboy' then
    insert into public.couriers (profile_id) values (p_user) on conflict do nothing;
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.otp_issue(text)', 'public.otp_consume(text, text)', 'public.profile_id_by_phone(text)',
    'public.attach_phone(uuid, text, public.user_role)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ─── Convites de empresa ────────────────────────────────────────────────────
create table public.company_invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  phone text not null check (phone ~ '^\+55\d{10,11}$'),
  monthly_limit numeric(10, 2),
  invited_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, phone)
);
create index company_invites_phone_idx on public.company_invites (phone) where accepted_at is null;
create index company_invites_invited_by_idx on public.company_invites (invited_by);
alter table public.company_invites enable row level security;
create policy invites_read on public.company_invites for select to authenticated
  using ((select private.is_company_admin(company_id)) or (select private.is_admin()));
create policy invites_delete on public.company_invites for delete to authenticated
  using ((select private.is_company_admin(company_id)));

-- ─── Cadastro do cliente (B1) ───────────────────────────────────────────────
/**
 * Conclui o cadastro: nome, CPF (opcional para quem já tem), e-mail de contato e aceite dos
 * Termos/Privacidade com versão (LGPD). Aceita convites de empresa pendentes para o telefone.
 */
create or replace function public.complete_signup(
  p_full_name text,
  p_cpf text default null,
  p_email text default null,
  p_terms_version text default '2026-11'
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.profiles;
  i public.company_invites;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_full_name, ''))) < 3 then
    raise exception 'Informe o nome completo' using errcode = '22023';
  end if;
  update public.profiles set full_name = trim(p_full_name), contact_email = nullif(trim(lower(p_email)), '')
  where id = auth.uid() returning * into p;
  if p_cpf is not null and p.cpf_index is null then
    perform public.set_my_cpf(p_cpf);
  end if;
  insert into public.legal_acceptances (profile_id, document, version)
  select auth.uid(), d, p_terms_version from unnest(array['termos', 'privacidade']) d
  on conflict do nothing;

  for i in select * from public.company_invites where phone = p.phone and accepted_at is null loop
    insert into public.company_members (company_id, profile_id, role, monthly_limit, accepted_at)
    values (i.company_id, auth.uid(), 'solicitante', i.monthly_limit, now())
    on conflict (company_id, profile_id) do update set accepted_at = now();
    update public.company_invites set accepted_at = now() where id = i.id;
    if p.role = 'cliente' then
      perform set_config('mf.trusted', 'on', true);
      update public.profiles set role = 'empresa_membro' where id = auth.uid();
    end if;
  end loop;

  select * into p from public.profiles where id = auth.uid();
  return p;
end $$;

/** CPF com dígitos verificadores (mesmo algoritmo do packages/core). */
create or replace function public.is_valid_cpf(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  s int; r int; k int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  for k in 9..10 loop
    s := 0;
    for i in 1..k loop s := s + substr(d, i, 1)::int * (k + 2 - i); end loop;
    r := (s * 10) % 11; if r = 10 then r := 0; end if;
    if r <> substr(d, k + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;

create or replace function public.is_valid_cnpj(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  w1 int[] := array[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  w2 int[] := array[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  s int; r int;
begin
  if length(d) <> 14 or d ~ '^(\d)\1{13}$' then return false; end if;
  s := 0; for i in 1..12 loop s := s + substr(d, i, 1)::int * w1[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  if r <> substr(d, 13, 1)::int then return false; end if;
  s := 0; for i in 1..13 loop s := s + substr(d, i, 1)::int * w2[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  return r = substr(d, 14, 1)::int;
end $$;

-- set_my_cpf passa a validar os dígitos.
create or replace function public.set_my_cpf(p_cpf text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d text := regexp_replace(p_cpf, '\D', '', 'g');
begin
  if auth.uid() is null or not public.is_valid_cpf(d) then
    raise exception 'CPF inválido' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and cpf_index is not null) then
    raise exception 'CPF já cadastrado. Para alterar, fale com o suporte.' using errcode = '42501';
  end if;
  perform set_config('mf.trusted', 'on', true);
  update public.profiles set
    cpf_encrypted = private.encrypt_text(d),
    cpf_index = private.blind_index(d),
    cpf_masked = '***.' || substr(d, 4, 3) || '.' || substr(d, 7, 3) || '-**'
  where id = auth.uid();
exception when unique_violation then
  raise exception 'Este CPF já está em uso em outra conta' using errcode = '23505';
end $$;

-- ─── Cadastro de empresa (B3/B4) ────────────────────────────────────────────
create or replace function public.create_company(
  p_cnpj text,
  p_legal_name text,
  p_trade_name text,
  p_street text,
  p_number text,
  p_district text,
  p_lat double precision,
  p_lng double precision,
  p_monthly_limit numeric default null
)
returns public.companies
language plpgsql
security definer
set search_path = ''
as $$
declare
  d text := regexp_replace(p_cnpj, '\D', '', 'g');
  c public.companies;
  v_city uuid;
  v_addr uuid;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if not public.is_valid_cnpj(d) then
    raise exception 'CNPJ inválido' using errcode = '22023';
  end if;
  if exists (select 1 from public.companies where cnpj = d) then
    raise exception 'Esta empresa já está cadastrada. Peça um convite ao administrador dela.' using errcode = '23505';
  end if;
  select coalesce(p.city_id, (select id from public.cities where active order by created_at limit 1)) into v_city
  from public.profiles p where p.id = auth.uid();

  insert into public.companies (cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by)
  values (d, trim(p_legal_name), trim(p_trade_name), v_city, p_monthly_limit, auth.uid())
  returning * into c;
  insert into public.addresses (company_id, label, street, number, district, city_id, lat, lng, is_favorite)
  values (c.id, trim(p_trade_name), trim(p_street), coalesce(nullif(trim(p_number), ''), 's/n'), trim(p_district), v_city,
    coalesce(p_lat, (select center_lat from public.cities where id = v_city)),
    coalesce(p_lng, (select center_lng from public.cities where id = v_city)), true)
  returning id into v_addr;
  update public.companies set main_address_id = v_addr where id = c.id returning * into c;

  perform set_config('mf.trusted', 'on', true);
  update public.profiles set role = 'empresa_membro' where id = auth.uid() and role = 'cliente';
  return c;
end $$;

/** Admin da empresa convida por telefone. Quem já tem conta entra como membro pendente. */
create or replace function public.invite_company_member(p_company uuid, p_phone text, p_monthly_limit numeric default null)
returns public.company_invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.company_invites;
  v_user uuid;
begin
  if not private.is_company_admin(p_company) then
    raise exception 'Só o administrador da empresa convida colaboradores' using errcode = '42501';
  end if;
  if p_phone !~ '^\+55\d{10,11}$' then
    raise exception 'Telefone inválido' using errcode = '22023';
  end if;
  insert into public.company_invites (company_id, phone, monthly_limit, invited_by)
  values (p_company, p_phone, p_monthly_limit, auth.uid())
  on conflict (company_id, phone) do update set monthly_limit = excluded.monthly_limit
  returning * into inv;
  select id into v_user from public.profiles where phone = p_phone and deleted_at is null;
  if v_user is not null then
    insert into public.company_members (company_id, profile_id, role, monthly_limit)
    values (p_company, v_user, 'solicitante', p_monthly_limit)
    on conflict (company_id, profile_id) do nothing;
  end if;
  return inv;
end $$;

-- ─── Cadastro do motoboy (C2–C4) ────────────────────────────────────────────
/** Situação de cada etapa do cadastro do parceiro. */
create or replace function public.courier_onboarding()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'status', c.status,
    'dados', p.full_name <> '' and p.cpf_index is not null,
    'moto', exists (select 1 from public.courier_vehicles v where v.courier_id = c.profile_id),
    'moto_resumo', (select v.model || ' · ' || v.plate from public.courier_vehicles v where v.courier_id = c.profile_id order by v.created_at limit 1),
    'documentos', (
      select coalesce(jsonb_object_agg(k, s), '{}'::jsonb) from (
        select distinct on (d.kind) d.kind::text k, d.status::text s from public.courier_documents d
        where d.courier_id = c.profile_id order by d.kind, d.created_at desc
      ) x
    ),
    'pix', exists (select 1 from public.pix_keys k where k.courier_id = c.profile_id),
    'precos', exists (select 1 from public.courier_pricing r where r.courier_id = c.profile_id)
  )
  from public.couriers c join public.profiles p on p.id = c.profile_id
  where c.profile_id = auth.uid();
$$;

/** Envia o cadastro para análise quando todas as etapas estão completas. */
create or replace function public.submit_courier_application()
returns public.courier_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  o jsonb := public.courier_onboarding();
  v_docs int;
begin
  if o is null then
    raise exception 'Cadastro de parceiro não encontrado' using errcode = 'P0002';
  end if;
  if (o ->> 'status') not in ('pendente', 'em_analise') then
    return (o ->> 'status')::public.courier_status;
  end if;
  select count(*) into v_docs from jsonb_each_text(o -> 'documentos') where value in ('enviado', 'em_analise', 'aprovado');
  if not ((o ->> 'dados')::boolean and (o ->> 'moto')::boolean and v_docs = 4 and (o ->> 'pix')::boolean and (o ->> 'precos')::boolean) then
    raise exception 'Complete todas as etapas antes de enviar' using errcode = 'P0001';
  end if;
  perform set_config('mf.trusted', 'on', true);
  update public.couriers set status = 'em_analise' where profile_id = auth.uid();
  return 'em_analise';
end $$;

-- ─── LGPD: exclusão de conta ────────────────────────────────────────────────
/**
 * Anonimiza o perfil (pedidos e notas fiscais continuam para fins legais, sem dados pessoais).
 * A Edge Function auth-otp (action delete) depois bloqueia o login no Auth.
 */
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if exists (select 1 from public.orders where (customer_id = auth.uid() or courier_id = auth.uid())
             and status not in ('entregue', 'cancelada', 'sem_profissionais')) then
    raise exception 'Você tem uma entrega em andamento. Conclua ou cancele antes de excluir a conta.' using errcode = 'P0001';
  end if;
  perform set_config('mf.trusted', 'on', true);
  update public.profiles set full_name = 'Conta excluída', phone = null, cpf_encrypted = null, cpf_index = null,
    cpf_masked = null, avatar_url = null, contact_email = null, deleted_at = now()
  where id = auth.uid();
  update public.couriers set online = false, bio = null, last_lat = null, last_lng = null where profile_id = auth.uid();
  delete from public.push_tokens where profile_id = auth.uid();
  delete from public.pix_keys where courier_id = auth.uid() and not exists (select 1 from public.payouts where pix_key_id = pix_keys.id);
  delete from public.recipients where owner_profile_id = auth.uid();
  delete from public.company_members where profile_id = auth.uid();
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.complete_signup(text, text, text, text)', 'public.set_my_cpf(text)',
    'public.create_company(text, text, text, text, text, text, double precision, double precision, numeric)',
    'public.invite_company_member(uuid, text, numeric)', 'public.courier_onboarding()',
    'public.submit_courier_application()', 'public.delete_my_account()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
grant execute on function public.is_valid_cpf(text) to anon, authenticated;
grant execute on function public.is_valid_cnpj(text) to anon, authenticated;
