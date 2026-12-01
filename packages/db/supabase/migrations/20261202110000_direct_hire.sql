-- MotoFreela · Contratação direcionada pelo perfil (0% de comissão de intermediação).
-- Pedido pelo perfil: total = valor do parceiro + processamento do pagamento (linha própria);
-- a oferta vai só para o parceiro escolhido; se ele não aceitar, o cliente agenda com ele
-- ou procura outro profissional (vira pedido normal, sem o benefício). Nada é cobrado antes do aceite.

/** Parceiro aprovado com página publicada (pode ser contratado pelo perfil). */
create or replace function private.direct_courier_ok(p_courier uuid, p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.couriers c join public.courier_public_pages pg on pg.courier_id = c.profile_id
                 where c.profile_id = p_courier and c.status = 'aprovado' and pg.status = 'publicada'
                   and pg.slug = private.normalize_slug(p_slug));
$$;

/** Prévia de preço do pedido pelo perfil (o servidor recalcula ao criar). */
create or replace function public.quote_direct(p_distance_km numeric, p_size public.package_size, p_at timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_city uuid;
  qt jsonb;
  v_freight numeric;
  v_proc numeric;
begin
  select coalesce(p.city_id, (select id from public.cities where active order by created_at limit 1)) into v_city
  from public.profiles p where p.id = auth.uid();
  qt := public.quote_express(v_city, p_distance_km, p_size, p_at);
  v_freight := (qt ->> 'total')::numeric - (qt ->> 'service_fee')::numeric;
  v_proc := round(v_freight * private.processing_pct(), 2);
  return jsonb_build_object('courier_amount', v_freight, 'commission', 0, 'processing_fee', v_proc,
    'total', v_freight + v_proc, 'processing_pct', private.processing_pct());
end $$;

create or replace function public.create_direct_order(
  p_courier uuid,
  p_slug text,
  p_pickup jsonb,
  p_dropoff jsonb,
  p_category public.delivery_category,
  p_size public.package_size,
  p_recipient_name text,
  p_recipient_phone text default null,
  p_notes text default null,
  p_payment_method public.payment_method default 'pix',
  p_company_id uuid default null,
  p_scheduled_for timestamptz default null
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
  v_freight numeric;
  v_proc numeric;
  o public.orders;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if p_courier = auth.uid() then
    raise exception 'Você não pode contratar a si mesmo' using errcode = '22023';
  end if;
  if not private.direct_courier_ok(p_courier, p_slug) then
    raise exception 'Este profissional não está recebendo pedidos pelo perfil agora' using errcode = 'P0002';
  end if;
  if p_company_id is not null and p_company_id not in (select private.my_company_ids()) then
    raise exception 'Você não faz parte desta empresa' using errcode = '42501';
  end if;
  if p_payment_method::text = 'faturado' and p_company_id is null then
    raise exception 'Faturado só para pedidos da empresa' using errcode = '22023';
  end if;
  if coalesce(trim(p_recipient_name), '') = '' then
    raise exception 'Informe quem vai receber' using errcode = '22023';
  end if;
  if p_recipient_phone is not null and p_recipient_phone !~ '^\+55\d{10,11}$' then
    raise exception 'WhatsApp do destinatário inválido' using errcode = '22023';
  end if;
  if p_scheduled_for is not null and (p_scheduled_for < now() + interval '15 minutes' or p_scheduled_for > now() + interval '60 days') then
    raise exception 'Agende com pelo menos 15 minutos e até 60 dias de antecedência' using errcode = '22023';
  end if;
  select coalesce(p.city_id, (select id from public.cities where active order by created_at limit 1)) into v_city
  from public.profiles p where p.id = auth.uid();

  v_pick := private.resolve_order_address(p_pickup, v_city);
  v_drop := private.resolve_order_address(p_dropoff, v_city);
  select * into a from public.addresses where id = v_pick;
  select * into b from public.addresses where id = v_drop;
  v_km := private.route_km(a.lat, a.lng, b.lat, b.lng);
  if v_km > 40 then
    raise exception 'Destino fora da área atendida' using errcode = 'P0001';
  end if;
  qt := public.quote_express(v_city, v_km, p_size, coalesce(p_scheduled_for, now()));
  -- 0% de comissão: o parceiro recebe o frete inteiro; o processamento do pagamento vem à parte.
  v_freight := (qt ->> 'total')::numeric - (qt ->> 'service_fee')::numeric;
  v_proc := case when p_payment_method = 'dinheiro' then 0 else round(v_freight * private.processing_pct(), 2) end;
  if p_company_id is not null then
    perform private.check_company_limit(p_company_id, v_freight + v_proc);
  end if;

  insert into public.orders (type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size, notes,
    recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance, price_fees,
    price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status,
    scheduled_for, origin, direct_courier_id, source_slug, processing_fee)
  values (case when p_company_id is not null then 'empresa' when p_scheduled_for is not null then 'agendada' else 'express' end::public.order_type,
    v_city, auth.uid(), p_company_id, v_pick, v_drop, p_category, p_size, nullif(trim(p_notes), ''), trim(p_recipient_name),
    p_recipient_phone, v_km, ceil(v_km * 3)::int + 3, (qt ->> 'pricing_rule_id')::uuid, (qt ->> 'base')::numeric,
    (qt ->> 'distance')::numeric, (qt ->> 'size_fee')::numeric + (qt ->> 'min_fare_adjustment')::numeric, v_proc,
    (qt ->> 'night_surcharge')::numeric, v_freight + v_proc, v_freight, v_proc, p_payment_method,
    -- Nada é cobrado antes do aceite: fica autorizado e é capturado quando o parceiro aceita.
    case when p_payment_method = 'dinheiro' then 'pendente' else 'autorizado' end::public.payment_status,
    p_scheduled_for, 'perfil', p_courier, private.normalize_slug(p_slug), v_proc)
  returning * into o;

  insert into public.public_page_events (courier_id, kind) values (p_courier, 'request');
  if p_scheduled_for is not null then
    return o;
  end if;
  return private.apply_transition(o, 'buscando', 'sistema', null, null, null);
end $$;

/** Captura o pagamento do pedido pelo perfil quando o parceiro aceita (pagamento simulado). */
create or replace function private.orders_capture_on_accept()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'aceita' and old.status is distinct from 'aceita' and new.origin = 'perfil'
     and new.payment_status = 'autorizado' and new.payment_method in ('pix', 'cartao')
     and not private.payments_live() then
    new.payment_status := 'pago';
    new.paid_at := coalesce(new.paid_at, now());
  end if;
  return new;
end $$;
create trigger orders_capture_on_accept before update of status on public.orders
  for each row execute function private.orders_capture_on_accept();

-- Despacho: pedido pelo perfil oferece só ao parceiro escolhido (sem raio nem outros parceiros).
create or replace function private.dispatch_order(p_order uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  a public.addresses;
  b public.addresses;
  r record;
  n int := 0;
  v_radius numeric := private.dispatch_radius_km();
begin
  select * into o from public.orders where id = p_order;
  if o.status <> 'buscando' then return 0; end if;
  select * into a from public.addresses where id = o.pickup_address_id;
  select * into b from public.addresses where id = o.dropoff_address_id;
  for r in
    select c.profile_id, round(public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng)::numeric, 1) as km
    from public.couriers c join public.profiles p on p.id = c.profile_id
    where c.online and c.status = 'aprovado' and c.last_lat is not null
      and (case when o.direct_courier_id is not null then c.profile_id = o.direct_courier_id
                else p.city_id = o.city_id and public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng) <= v_radius end)
      and private.courier_is_free(c.profile_id)
      and not exists (select 1 from public.order_offers f where f.order_id = o.id and f.courier_id = c.profile_id)
    order by public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng), c.rating_avg desc
    limit 3
  loop
    insert into public.order_offers (order_id, courier_id, amount, distance_km, expires_at)
    values (o.id, r.profile_id, o.courier_amount, r.km, now() + interval '30 seconds');
    insert into public.notifications (profile_id, channel, template, payload, status, sent_at)
    values (r.profile_id, 'whatsapp', 'nova_entrega', jsonb_build_object(
      'order_id', o.id, 'order_code', o.code, 'valor', o.courier_amount, 'distancia_km', o.distance_km,
      'retirada', a.street || ', ' || a.number, 'destino', b.street || ', ' || b.number,
      'botoes', jsonb_build_array('Aceitar', 'Recusar', 'Ver detalhes')), 'simulada', now());
    n := n + 1;
  end loop;
  if n = 0 and not exists (select 1 from public.order_offers where order_id = o.id and response is null) then
    perform set_config('mf.trusted', 'on', true);
    perform private.apply_transition(o, 'sem_profissionais', 'sistema', null, null, null);
  end if;
  return n;
end $$;

/** Próximo horário livre do parceiro (para "Agendar com {nome}"), nos próximos 7 dias. */
create or replace function private.next_free_slot(p_courier uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    select (now() at time zone 'America/Sao_Paulo')::date + g as d from generate_series(0, 7) g
  ), slots as (
    select ((d + greatest(a.start_time,
              case when d = (now() at time zone 'America/Sao_Paulo')::date
                   then date_trunc('hour', (now() at time zone 'America/Sao_Paulo')::time + interval '90 minutes')::time
                   else a.start_time end))::timestamp at time zone 'America/Sao_Paulo') as at, a.end_time, d
    from days join public.courier_availability a on a.courier_id = p_courier and a.kind = 'disponivel'
      and (a.date = d or (a.date is null and a.weekday = extract(dow from d)::int))
  )
  select min(at) from slots
  where (at at time zone 'America/Sao_Paulo')::time < end_time and at > now() + interval '30 minutes'
    and not exists (select 1 from public.courier_availability b where b.courier_id = p_courier and b.kind = 'bloqueado'
      and (b.date = slots.d or (b.date is null and b.weekday = extract(dow from slots.d)::int))
      and (at at time zone 'America/Sao_Paulo')::time between b.start_time and b.end_time);
$$;

/** Dados da sheet "Profissional indisponível". */
create or replace function public.direct_order_options(p_order uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null or o.customer_id <> auth.uid() or o.direct_courier_id is null then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'name', (select display_name from public.courier_public_pages where courier_id = o.direct_courier_id),
    'next_at', private.next_free_slot(o.direct_courier_id));
end $$;

/** Copia um pedido pelo perfil que não foi aceito e cancela o original. */
create or replace function private.clone_direct_order(o public.orders, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('mf.trusted', 'on', true);
  perform private.apply_transition(o, 'cancelada', 'cliente', p_reason, null, null);
end $$;

/** "Agendar com {nome}": novo pedido pelo perfil no horário escolhido; o original é cancelado (nada foi cobrado). */
create or replace function public.reschedule_direct_order(p_order uuid, p_at timestamptz)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  n public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or o.customer_id <> auth.uid() or o.origin <> 'perfil' then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  if o.status not in ('sem_profissionais', 'buscando') then
    raise exception 'Este pedido já foi aceito ou encerrado' using errcode = 'P0001';
  end if;
  if p_at < now() + interval '15 minutes' or p_at > now() + interval '60 days' then
    raise exception 'Escolha um horário com pelo menos 15 minutos de antecedência' using errcode = '22023';
  end if;
  insert into public.orders (type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size, notes,
    recipient_id, recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance,
    price_fees, price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status,
    scheduled_for, origin, direct_courier_id, source_slug, processing_fee)
  select 'agendada', city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size, notes,
    recipient_id, recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance,
    price_fees, price_service, price_night, price_total - price_bonus, courier_amount - price_bonus, platform_amount, payment_method,
    case when payment_method = 'dinheiro' then 'pendente' else 'autorizado' end::public.payment_status,
    p_at, 'perfil', direct_courier_id, source_slug, processing_fee
  from public.orders where id = o.id
  returning * into n;
  perform private.clone_direct_order(o, 'Reagendado com o profissional');
  return n;
end $$;

/** "Procurar outro profissional": vira pedido normal (preço normal, sem o benefício de 0%) e é despachado. */
create or replace function public.open_direct_order(p_order uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  n public.orders;
  qt jsonb;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or o.customer_id <> auth.uid() or o.origin <> 'perfil' then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  if o.status not in ('sem_profissionais', 'buscando') then
    raise exception 'Este pedido já foi aceito ou encerrado' using errcode = 'P0001';
  end if;
  qt := public.quote_express(o.city_id, o.distance_km, o.size, now());
  insert into public.orders (type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size, notes,
    recipient_id, recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance,
    price_fees, price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status)
  values (case when o.company_id is null then 'express' else 'empresa' end::public.order_type, o.city_id, o.customer_id, o.company_id,
    o.pickup_address_id, o.dropoff_address_id, o.category, o.size, o.notes, o.recipient_id, o.recipient_name, o.recipient_phone,
    o.distance_km, o.duration_min, (qt ->> 'pricing_rule_id')::uuid, (qt ->> 'base')::numeric, (qt ->> 'distance')::numeric,
    (qt ->> 'size_fee')::numeric + (qt ->> 'min_fare_adjustment')::numeric, (qt ->> 'service_fee')::numeric,
    (qt ->> 'night_surcharge')::numeric, (qt ->> 'total')::numeric, (qt ->> 'courier_amount')::numeric,
    (qt ->> 'platform_amount')::numeric, o.payment_method,
    case when o.payment_method = 'dinheiro' then 'pendente'
         when o.payment_method::text = 'faturado' then 'autorizado' when private.payments_live() then 'pendente' else 'pago' end::public.payment_status)
  returning * into n;
  perform private.clone_direct_order(o, 'Cliente procurou outro profissional');
  return private.apply_transition(n, 'buscando', 'sistema', null, null, null);
end $$;

-- ─── Turno pelo perfil: mesma regra (0% de comissão, processamento à parte) ──
create or replace function public.quote_shift_direct(p_courier uuid, p_start time, p_end time, p_include_per_delivery boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q jsonb := public.quote_shift(p_courier, p_start, p_end, p_include_per_delivery);
  v_proc numeric := round((q ->> 'subtotal')::numeric * private.processing_pct(), 2);
begin
  return q || jsonb_build_object('fees', v_proc, 'commission', 0, 'processing_fee', v_proc,
    'total', (q ->> 'subtotal')::numeric + v_proc, 'platform_fee_pct', 0);
end $$;

create or replace function public.create_shift_direct(
  p_slug text,
  p_courier uuid,
  p_date date,
  p_start time,
  p_end time,
  p_address jsonb,
  p_include_per_delivery boolean default false,
  p_notes text default null,
  p_company uuid default null
)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shifts;
  v_proc numeric;
begin
  if not private.direct_courier_ok(p_courier, p_slug) then
    raise exception 'Este profissional não está recebendo pedidos pelo perfil agora' using errcode = 'P0002';
  end if;
  s := public.create_shift(p_courier, p_date, p_start, p_end, p_address, p_include_per_delivery, p_notes, p_company);
  v_proc := round((s.courier_amount + s.extra_amount + s.fuel_amount + s.per_delivery_amount) * private.processing_pct(), 2);
  update public.shifts set origin = 'perfil', source_slug = private.normalize_slug(p_slug), fees = v_proc,
    processing_fee = v_proc, total = courier_amount + extra_amount + fuel_amount + per_delivery_amount + v_proc
  where id = s.id returning * into s;
  insert into public.public_page_events (courier_id, kind) values (p_courier, 'request');
  return s;
end $$;

revoke all on function public.quote_direct(numeric, public.package_size, timestamptz) from public, anon;
revoke all on function public.create_direct_order(uuid, text, jsonb, jsonb, public.delivery_category, public.package_size, text, text, text, public.payment_method, uuid, timestamptz) from public, anon;
revoke all on function public.direct_order_options(uuid) from public, anon;
revoke all on function public.reschedule_direct_order(uuid, timestamptz) from public, anon;
revoke all on function public.open_direct_order(uuid) from public, anon;
revoke all on function public.quote_shift_direct(uuid, time, time, boolean) from public, anon;
revoke all on function public.create_shift_direct(text, uuid, date, time, time, jsonb, boolean, text, uuid) from public, anon;
revoke all on function private.clone_direct_order(public.orders, text) from public, anon, authenticated;
grant execute on function public.quote_direct(numeric, public.package_size, timestamptz) to authenticated;
grant execute on function public.create_direct_order(uuid, text, jsonb, jsonb, public.delivery_category, public.package_size, text, text, text, public.payment_method, uuid, timestamptz) to authenticated;
grant execute on function public.direct_order_options(uuid) to authenticated;
grant execute on function public.reschedule_direct_order(uuid, timestamptz) to authenticated;
grant execute on function public.open_direct_order(uuid) to authenticated;
grant execute on function public.quote_shift_direct(uuid, time, time, boolean) to authenticated;
grant execute on function public.create_shift_direct(text, uuid, date, time, time, jsonb, boolean, text, uuid) to authenticated;
