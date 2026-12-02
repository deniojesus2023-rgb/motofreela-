-- MotoFreela Food · Etapa 2: acesso ao painel do restaurante (convites por celular), endereço da loja e reordenação.

create table public.restaurant_invites (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  phone text not null check (phone ~ '^\+55\d{10,11}$'),
  role text not null default 'atendente' check (role in ('dono', 'gerente', 'atendente')),
  invited_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (restaurant_id, phone)
);
create index restaurant_invites_phone_idx on public.restaurant_invites (phone) where accepted_at is null;
alter table public.restaurant_invites enable row level security;
create policy restaurant_invites_read on public.restaurant_invites for select to authenticated
  using (private.is_restaurant_member(restaurant_id, array['dono', 'gerente']) or private.is_admin());
revoke insert, update, delete on public.restaurant_invites from authenticated, anon;

/** Convida (ou adiciona na hora, se já tem conta) um membro pelo celular. Admin ou dono da loja. */
create or replace function public.invite_restaurant_member(p_restaurant uuid, p_phone text, p_role text default 'atendente')
returns public.restaurant_invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.restaurant_invites;
  v_user uuid;
begin
  if not (private.has_admin_role('operacao') or private.is_restaurant_member(p_restaurant, array['dono'])) then
    raise exception 'Só o dono da loja ou a equipe MotoFreela convidam membros' using errcode = '42501';
  end if;
  if p_phone !~ '^\+55\d{10,11}$' then
    raise exception 'Telefone inválido' using errcode = '22023';
  end if;
  if p_role not in ('dono', 'gerente', 'atendente') then
    raise exception 'Papel inválido' using errcode = '22023';
  end if;
  insert into public.restaurant_invites (restaurant_id, phone, role, invited_by)
  values (p_restaurant, p_phone, p_role, auth.uid())
  on conflict (restaurant_id, phone) do update set role = excluded.role, accepted_at = null
  returning * into inv;
  select id into v_user from public.profiles where phone = p_phone and deleted_at is null;
  if v_user is not null then
    insert into public.restaurant_members (restaurant_id, profile_id, role) values (p_restaurant, v_user, p_role)
    on conflict (restaurant_id, profile_id) do update set role = excluded.role;
    update public.restaurant_invites set accepted_at = now() where id = inv.id returning * into inv;
  end if;
  if private.is_admin() then
    insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
    values (auth.uid(), 'convidar', 'restaurant', p_restaurant::text, jsonb_build_object('papel', p_role));
  end if;
  return inv;
end $$;

/** Ao entrar no painel: aceita os convites feitos para o celular da conta. */
create or replace function public.claim_restaurant_invites()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := (select phone from public.profiles where id = auth.uid() and deleted_at is null);
  i public.restaurant_invites;
  n int := 0;
begin
  if v_phone is null then return 0; end if;
  for i in select * from public.restaurant_invites where phone = v_phone and accepted_at is null loop
    insert into public.restaurant_members (restaurant_id, profile_id, role) values (i.restaurant_id, auth.uid(), i.role)
    on conflict (restaurant_id, profile_id) do update set role = excluded.role;
    update public.restaurant_invites set accepted_at = now() where id = i.id;
    n := n + 1;
  end loop;
  return n;
end $$;

/** Lojas em que a pessoa é membro (painel do restaurante). */
create or replace function public.my_restaurants()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'slug', r.slug, 'name', r.name, 'status', r.status, 'is_open', r.is_open,
    'logo_path', r.logo_path, 'is_demo', r.is_demo, 'role', m.role) order by r.name), '[]'::jsonb)
  from public.restaurant_members m
  join public.restaurants r on r.id = m.restaurant_id
  where m.profile_id = auth.uid();
$$;

/** Endereço da loja (ponto de retirada das entregas). Dono ou gerente. */
create or replace function public.restaurant_set_address(
  p_restaurant uuid, p_street text, p_number text, p_district text, p_complement text default null,
  p_lat double precision default null, p_lng double precision default null
)
returns public.addresses
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.restaurants;
  a public.addresses;
begin
  if not private.is_restaurant_member(p_restaurant, array['dono', 'gerente']) then
    raise exception 'Sem permissão para esta loja' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_street, ''))) < 3 or char_length(trim(coalesce(p_district, ''))) < 2 then
    raise exception 'Informe rua e bairro' using errcode = '22023';
  end if;
  select * into r from public.restaurants where id = p_restaurant;
  insert into public.addresses (label, street, number, complement, district, city_id, lat, lng)
  values (r.name, trim(p_street), coalesce(nullif(trim(p_number), ''), 's/n'), nullif(trim(p_complement), ''), trim(p_district),
    r.city_id,
    coalesce(p_lat, (select lat from public.addresses where id = r.address_id), (select center_lat from public.cities where id = r.city_id)),
    coalesce(p_lng, (select lng from public.addresses where id = r.address_id), (select center_lng from public.cities where id = r.city_id)))
  returning * into a;
  update public.restaurants set address_id = a.id where id = p_restaurant;
  return a;
end $$;

/** Reordena categorias ou produtos de uma vez (lista na nova ordem). */
create or replace function public.restaurant_reorder(p_restaurant uuid, p_kind text, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_restaurant_member(p_restaurant, array['dono', 'gerente']) then
    raise exception 'Sem permissão para esta loja' using errcode = '42501';
  end if;
  if p_kind = 'categorias' then
    update public.menu_categories c set position = x.pos - 1
    from unnest(p_ids) with ordinality as x(id, pos)
    where c.id = x.id and c.restaurant_id = p_restaurant;
  elsif p_kind = 'produtos' then
    update public.menu_items i set position = x.pos - 1
    from unnest(p_ids) with ordinality as x(id, pos)
    where i.id = x.id and i.restaurant_id = p_restaurant;
  else
    raise exception 'Tipo inválido' using errcode = '22023';
  end if;
end $$;

/** Esgotado / disponível: qualquer membro da loja (inclusive atendente). */
create or replace function public.restaurant_set_available(p_kind text, p_id uuid, p_available boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rest uuid;
begin
  v_rest := case p_kind
    when 'produto' then (select restaurant_id from public.menu_items where id = p_id)
    when 'opcao' then private.option_group_restaurant((select group_id from public.menu_options where id = p_id))
  end;
  if v_rest is null or not private.is_restaurant_member(v_rest) then
    raise exception 'Sem permissão para esta loja' using errcode = '42501';
  end if;
  if p_kind = 'produto' then
    update public.menu_items set is_available = p_available where id = p_id;
  else
    update public.menu_options set is_available = p_available where id = p_id;
  end if;
end $$;

/** Abrir/fechar a loja: qualquer membro. */
create or replace function public.restaurant_set_open(p_restaurant uuid, p_open boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_restaurant_member(p_restaurant) then
    raise exception 'Sem permissão para esta loja' using errcode = '42501';
  end if;
  update public.restaurants set is_open = p_open where id = p_restaurant;
end $$;

/** Equipe da loja (nomes e papéis), para o dono e o gerente. */
create or replace function public.restaurant_team(p_restaurant uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_restaurant_member(p_restaurant, array['dono', 'gerente']) or private.is_admin() then
    jsonb_build_object(
      'members', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.full_name, 'phone', p.phone, 'role', m.role)
        order by m.created_at) from public.restaurant_members m join public.profiles p on p.id = m.profile_id
        where m.restaurant_id = p_restaurant), '[]'::jsonb),
      'invites', coalesce((select jsonb_agg(jsonb_build_object('phone', i.phone, 'role', i.role, 'created_at', i.created_at))
        from public.restaurant_invites i where i.restaurant_id = p_restaurant and i.accepted_at is null), '[]'::jsonb))
  end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.invite_restaurant_member(uuid, text, text)', 'public.claim_restaurant_invites()', 'public.my_restaurants()',
    'public.restaurant_set_address(uuid, text, text, text, text, double precision, double precision)',
    'public.restaurant_reorder(uuid, text, uuid[])', 'public.restaurant_set_available(text, uuid, boolean)',
    'public.restaurant_set_open(uuid, boolean)', 'public.restaurant_team(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
