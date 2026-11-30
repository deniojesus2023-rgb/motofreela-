-- MotoFreela · 0013 · Etapa 4: pedido Express pelo app, bônus, endereços e motoboy simulado

-- ─── Bônus (tela "Ninguém disponível agora" → Aumentar o valor) ─────────────
alter table public.orders add column price_bonus numeric(10, 2) not null default 0 check (price_bonus >= 0 and price_bonus <= 50);
alter table public.orders drop constraint orders_total_matches;
alter table public.orders add constraint orders_total_matches
  check (price_total = price_base + price_distance + price_fees + price_service + price_night + price_bonus);

-- ─── Configurações do ambiente ──────────────────────────────────────────────
create table private.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
-- Simulação de motoboy ligada no ambiente de desenvolvimento. Em produção: false.
insert into private.settings (key, value) values ('simulation', 'true'::jsonb);

create or replace function private.simulation_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value = 'true'::jsonb from private.settings where key = 'simulation'), false);
$$;

-- ─── Lugares de Mateus Leme (MapsProvider mock até haver chave do Google) ───
create table public.places (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete cascade,
  name text not null,
  district text not null,
  kind text not null default 'rua' check (kind in ('rua', 'comercio', 'ponto')),
  lat double precision not null,
  lng double precision not null
);
create index places_city_idx on public.places (city_id);
alter table public.places enable row level security;
create policy places_read on public.places for select to authenticated using (true);

/** Autocomplete de endereço: endereços salvos do usuário/empresa + lugares da cidade. */
create or replace function public.search_places(p_query text, p_city uuid default null)
returns table (source text, address_id uuid, label text, street text, number text, district text, lat double precision, lng double precision)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (select lower(unaccent_safe) as t from (select coalesce(trim(p_query), '') as unaccent_safe) s)
  (select 'salvo', a.id, a.label, a.street, a.number, a.district, a.lat, a.lng
   from public.addresses a, q
   where (a.owner_profile_id = auth.uid() or a.company_id in (select private.my_company_ids()))
     and (q.t = '' or lower(a.street || ' ' || coalesce(a.label, '') || ' ' || a.district) like '%' || q.t || '%')
   order by a.is_favorite desc, a.created_at desc limit 5)
  union all
  (select 'cidade', null, null, p.name, null, p.district, p.lat, p.lng
   from public.places p, q
   where p.city_id = coalesce(p_city, (select id from public.cities where active order by created_at limit 1))
     and q.t <> '' and lower(p.name || ' ' || p.district) like '%' || q.t || '%'
   order by p.kind, p.name limit 8);
$$;

/** Motoboys online perto (posição arredondada ~100 m, sem identificar ninguém). */
create or replace function public.nearby_couriers(p_city uuid)
returns table (lat double precision, lng double precision)
language sql
stable
security definer
set search_path = ''
as $$
  select round(c.last_lat::numeric, 3)::double precision, round(c.last_lng::numeric, 3)::double precision
  from public.couriers c join public.profiles p on p.id = c.profile_id
  where c.online and c.status = 'aprovado' and p.city_id = p_city and c.last_lat is not null and auth.uid() is not null;
$$;

-- ─── Criação do pedido Express ──────────────────────────────────────────────
/** Resolve um ponto do pedido: endereço salvo (id) ou novo endereço (salvo para o cliente). */
create or replace function private.resolve_order_address(p jsonb, p_city uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'address_id', '')::uuid;
begin
  if v_id is not null then
    if not exists (
      select 1 from public.addresses a where a.id = v_id
        and (a.owner_profile_id = auth.uid() or a.company_id in (select private.my_company_ids()))
    ) then
      raise exception 'Endereço não encontrado' using errcode = 'P0002';
    end if;
    return v_id;
  end if;
  if coalesce(trim(p ->> 'street'), '') = '' or (p ->> 'lat') is null or (p ->> 'lng') is null then
    raise exception 'Endereço incompleto' using errcode = '22023';
  end if;
  insert into public.addresses (owner_profile_id, label, street, number, district, city_id, lat, lng, notes)
  values (auth.uid(), nullif(trim(p ->> 'label'), ''), trim(p ->> 'street'), coalesce(nullif(trim(p ->> 'number'), ''), 's/n'),
    coalesce(nullif(trim(p ->> 'district'), ''), 'Centro'), p_city, (p ->> 'lat')::double precision, (p ->> 'lng')::double precision,
    nullif(trim(p ->> 'notes'), ''))
  returning id into v_id;
  return v_id;
end $$;

/**
 * Cria o pedido Express. Distância e preço são calculados no servidor (linha reta × 1,3 até
 * o MapsProvider real). Pagamento: MockPaymentProvider aprova Pix/cartão na hora.
 * O pedido já sai em `buscando`.
 */
create or replace function public.create_express_order(
  p_pickup jsonb,
  p_dropoff jsonb,
  p_category public.delivery_category,
  p_size public.package_size,
  p_recipient_name text,
  p_recipient_phone text default null,
  p_notes text default null,
  p_payment_method public.payment_method default 'pix',
  p_company_id uuid default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_city uuid;
  v_pick uuid;
  v_drop uuid;
  a public.addresses;
  b public.addresses;
  v_km numeric;
  qt jsonb;
  o public.orders;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if p_company_id is not null and p_company_id not in (select private.my_company_ids()) then
    raise exception 'Você não faz parte desta empresa' using errcode = '42501';
  end if;
  if coalesce(trim(p_recipient_name), '') = '' then
    raise exception 'Informe quem vai receber' using errcode = '22023';
  end if;
  if p_recipient_phone is not null and p_recipient_phone !~ '^\+55\d{10,11}$' then
    raise exception 'WhatsApp do destinatário inválido' using errcode = '22023';
  end if;
  select coalesce(p.city_id, (select id from public.cities where active order by created_at limit 1)) into v_city
  from public.profiles p where p.id = auth.uid();

  v_pick := private.resolve_order_address(p_pickup, v_city);
  v_drop := private.resolve_order_address(p_dropoff, v_city);
  select * into a from public.addresses where id = v_pick;
  select * into b from public.addresses where id = v_drop;
  v_km := greatest(0.5, round((public.haversine_km(a.lat, a.lng, b.lat, b.lng) * 1.3)::numeric, 1));
  if v_km > 40 then
    raise exception 'Destino fora da área atendida' using errcode = 'P0001';
  end if;
  qt := public.quote_express(v_city, v_km, p_size, now());

  insert into public.orders (type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size, notes,
    recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance, price_fees,
    price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status)
  values (case when p_company_id is null then 'express' else 'empresa' end::public.order_type, v_city, auth.uid(), p_company_id,
    v_pick, v_drop, p_category, p_size, nullif(trim(p_notes), ''), trim(p_recipient_name), p_recipient_phone, v_km,
    ceil(v_km * 3)::int + 3, (qt ->> 'pricing_rule_id')::uuid, (qt ->> 'base')::numeric, (qt ->> 'distance')::numeric,
    (qt ->> 'size_fee')::numeric + (qt ->> 'min_fare_adjustment')::numeric, (qt ->> 'service_fee')::numeric,
    (qt ->> 'night_surcharge')::numeric, (qt ->> 'total')::numeric, (qt ->> 'courier_amount')::numeric,
    (qt ->> 'platform_amount')::numeric, p_payment_method,
    case when p_payment_method = 'dinheiro' then 'pendente' else 'pago' end::public.payment_status)
  returning * into o;

  return private.apply_transition(o, 'buscando', 'sistema', null, null, null);
end $$;

/** "Aumentar o valor": soma o bônus (todo para o motoboy) e volta a buscar. */
create or replace function public.add_order_bonus(p_order_id uuid, p_amount numeric)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or not (o.customer_id = auth.uid() or o.company_id in (select private.my_company_ids())) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  if o.status <> 'sem_profissionais' then
    raise exception 'O bônus só vale quando ninguém aceitou' using errcode = 'P0001';
  end if;
  if p_amount <= 0 or p_amount > 20 then
    raise exception 'Bônus entre R$ 1 e R$ 20' using errcode = '22023';
  end if;
  update public.orders set price_bonus = price_bonus + p_amount, price_total = price_total + p_amount,
    courier_amount = courier_amount + p_amount, expired_offers = 0
  where id = o.id returning * into o;
  return private.apply_transition(o, 'buscando', 'cliente', null, null, null);
end $$;

-- ─── Motoboy simulado (somente com private.settings simulation = true) ──────
create or replace function private.move_toward(
  p_lat double precision, p_lng double precision, t_lat double precision, t_lng double precision, f double precision
)
returns double precision[]
language sql
immutable
set search_path = ''
as $$
  select array[p_lat + (t_lat - p_lat) * f, p_lng + (t_lng - p_lng) * f];
$$;

/**
 * Avança o pedido uma etapa, como faria um motoboy real (o app chama a cada poucos segundos
 * durante o acompanhamento). Usa a máquina de estados de verdade, grava eventos, carteira e
 * comprovante. Retorna { status, eta_min }.
 */
create or replace function public.dev_simulate_step(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  c public.couriers;
  a public.addresses;
  b public.addresses;
  pos double precision[];
  d double precision;
  v_courier uuid;
begin
  if not private.simulation_enabled() then
    raise exception 'Simulação desligada neste ambiente' using errcode = '42501';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or not (o.customer_id = auth.uid() or o.company_id in (select private.my_company_ids())) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  select * into a from public.addresses where id = o.pickup_address_id;
  select * into b from public.addresses where id = o.dropoff_address_id;
  perform set_config('mf.trusted', 'on', true);

  if o.status = 'buscando' then
    -- Parceiro online e livre mais próximo da retirada.
    select c2.profile_id into v_courier from public.couriers c2
    where c2.online and c2.status = 'aprovado' and c2.last_lat is not null
      and not exists (select 1 from public.orders x where x.courier_id = c2.profile_id
                      and x.status in ('aceita', 'a_caminho_retirada', 'coletado', 'em_transito'))
    order by public.haversine_km(c2.last_lat, c2.last_lng, a.lat, a.lng), c2.rating_avg desc
    limit 1;
    if v_courier is null then
      update public.orders set expired_offers = 5 where id = o.id returning * into o;
      o := private.apply_transition(o, 'sem_profissionais', 'sistema', null, null, null);
    else
      insert into public.order_offers (order_id, courier_id, amount, distance_km, expires_at, response, responded_at)
      select o.id, v_courier, o.courier_amount, round(public.haversine_km(cc.last_lat, cc.last_lng, a.lat, a.lng)::numeric, 1),
        now() + interval '30 seconds', 'aceita', now()
      from public.couriers cc where cc.profile_id = v_courier;
      update public.orders set courier_id = v_courier, accepted_at = now() where id = o.id returning * into o;
      select * into c from public.couriers where profile_id = v_courier;
      o := private.apply_transition(o, 'aceita', 'sistema', null, c.last_lat, c.last_lng);
    end if;
  elsif o.status = 'aceita' then
    select * into c from public.couriers where profile_id = o.courier_id;
    o := private.apply_transition(o, 'a_caminho_retirada', 'motoboy', null, c.last_lat, c.last_lng);
  elsif o.status = 'a_caminho_retirada' then
    select * into c from public.couriers where profile_id = o.courier_id;
    pos := private.move_toward(c.last_lat, c.last_lng, a.lat, a.lng, 0.45);
    if public.haversine_km(pos[1], pos[2], a.lat, a.lng) < 0.12 then
      pos := array[a.lat, a.lng];
    end if;
    update public.couriers set last_lat = pos[1], last_lng = pos[2], last_seen_at = now() where profile_id = c.profile_id;
    if pos[1] = a.lat and pos[2] = a.lng then
      o := private.apply_transition(o, 'coletado', 'motoboy', null, a.lat, a.lng);
    end if;
  elsif o.status = 'coletado' then
    o := private.apply_transition(o, 'em_transito', 'motoboy', null, a.lat, a.lng);
  elsif o.status = 'em_transito' then
    select * into c from public.couriers where profile_id = o.courier_id;
    pos := private.move_toward(c.last_lat, c.last_lng, b.lat, b.lng, 0.35);
    if public.haversine_km(pos[1], pos[2], b.lat, b.lng) < 0.12 then
      pos := array[b.lat, b.lng];
    end if;
    update public.couriers set last_lat = pos[1], last_lng = pos[2], last_seen_at = now() where profile_id = c.profile_id;
    if pos[1] = b.lat and pos[2] = b.lng then
      update public.order_secrets set verified_at = now() where order_id = o.id;
      insert into public.proof_of_delivery (order_id, received_by) values (o.id, o.recipient_name) on conflict do nothing;
      o := private.apply_transition(o, 'entregue', 'motoboy', null, b.lat, b.lng);
    end if;
  end if;

  select * into c from public.couriers where profile_id = o.courier_id;
  d := case
    when o.status in ('aceita', 'a_caminho_retirada') and c.last_lat is not null
      then public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng) * 1.3
    when o.status in ('coletado', 'em_transito') and c.last_lat is not null
      then public.haversine_km(c.last_lat, c.last_lng, b.lat, b.lng) * 1.3
    else null end;
  return jsonb_build_object('status', o.status, 'eta_min', case when d is null then null else greatest(1, ceil(d * 3)) end);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.search_places(text, uuid)', 'public.nearby_couriers(uuid)',
    'public.create_express_order(jsonb, jsonb, public.delivery_category, public.package_size, text, text, text, public.payment_method, uuid)',
    'public.add_order_bonus(uuid, numeric)', 'public.dev_simulate_step(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function private.resolve_order_address(jsonb, uuid) from public, anon, authenticated;
revoke all on function private.simulation_enabled() from public, anon, authenticated;

-- Endereços: o motoboy e o cliente acompanham o Realtime das tabelas abaixo.
alter publication supabase_realtime add table public.proof_of_delivery;
