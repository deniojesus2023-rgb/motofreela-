-- MotoFreela Food pilot: checkout idempotency, pre-pickup withdrawal, and scheduled re-dispatch.
begin;

create table private.food_checkout_attempts (
  customer_id uuid not null references public.profiles(id) on delete cascade,
  checkout_key uuid not null,
  request_hash bytea not null,
  food_order_id uuid not null unique references public.food_orders(id) on delete cascade,
  primary key (customer_id, checkout_key)
);
alter table private.food_checkout_attempts enable row level security;
revoke all on table private.food_checkout_attempts from public, anon, authenticated;

-- The appended default parameter preserves existing clients without ambiguous RPC overloads.
drop function public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text, uuid, int, boolean);

create or replace function public.food_order_create(
  p_restaurant uuid,
  p_items jsonb,
  p_dropoff jsonb,
  p_payment_method public.payment_method default 'pix',
  p_notes text default null,
  p_coupon text default null,
  p_redemption uuid default null,
  p_points int default null,
  p_tier_delivery boolean default true,
  p_checkout_key uuid default null
)
returns public.food_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.restaurants;
  q jsonb;
  v_drop uuid;
  f public.food_orders;
  v_deadline int := coalesce((select (value #>> '{}')::int from private.settings where key = 'food_accept_deadline_min'), 3);
  v_status public.payment_status;
  v_customer uuid := auth.uid();
  v_request_hash bytea;
  v_attempt private.food_checkout_attempts;
begin
  if v_customer is null then
    raise exception 'Faça login para pedir' using errcode = '42501';
  end if;
  -- Serialize checkout per customer before any legacy check or balance mutation.
  perform pg_advisory_xact_lock(hashtextextended('mf.food.checkout:' || v_customer, 0));
  if p_checkout_key is not null then
    v_request_hash := sha256(convert_to(jsonb_build_array(
      p_restaurant, p_items, p_dropoff, p_payment_method, p_notes, p_coupon,
      p_redemption, p_points, p_tier_delivery
    )::text, 'UTF8'));
    select * into v_attempt from private.food_checkout_attempts
    where customer_id = v_customer and checkout_key = p_checkout_key;
    if found then
      if v_attempt.request_hash <> v_request_hash then
        raise exception 'Esta tentativa pertence a outro pedido' using errcode = '22023';
      end if;
      select * into strict f from public.food_orders where id = v_attempt.food_order_id;
      return f;
    end if;
  end if;
  if p_payment_method::text = 'faturado' then
    raise exception 'Forma de pagamento indisponível no Food' using errcode = '22023';
  end if;
  select * into r from public.restaurants where id = p_restaurant for share;
  if r.id is null or not private.restaurant_visible(r.id) then
    raise exception 'Loja indisponível' using errcode = 'P0002';
  end if;
  if not private.restaurant_open_now(r) then
    raise exception '% está fechada agora', r.name using errcode = 'P0001';
  end if;
  if p_checkout_key is null and exists (select 1 from public.food_orders where customer_id = v_customer and restaurant_id = r.id and status = 'novo'
      and created_at > now() - interval '2 minutes') then
    raise exception 'Você acabou de fazer um pedido nesta loja. Aguarde a confirmação.' using errcode = 'P0001';
  end if;
  -- Trava a conta de pontos durante o pedido (saldo e prêmio não são usados duas vezes).
  perform private.reward_refresh(auth.uid());
  perform 1 from public.reward_accounts where profile_id = auth.uid() for update;
  if p_redemption is not null then
    perform 1 from public.reward_redemptions where id = p_redemption and profile_id = auth.uid() for update;
  end if;

  v_drop := private.resolve_order_address(p_dropoff, r.city_id);
  q := public.food_quote(r.id, p_items, jsonb_build_object('address_id', v_drop), p_coupon, p_redemption, p_points,
    coalesce(p_tier_delivery, true));
  if (q ->> 'below_min')::boolean then
    raise exception 'Pedido mínimo desta loja: R$ %', replace(to_char(r.min_order, 'FM999990.00'), '.', ',') using errcode = 'P0001';
  end if;
  if (q ->> 'out_of_area')::boolean then
    raise exception 'Seu endereço está fora da área de entrega desta loja' using errcode = 'P0001';
  end if;
  if q ->> 'delivery_fee' is null then
    raise exception 'Não foi possível calcular a entrega para este endereço' using errcode = 'P0001';
  end if;
  if (q -> 'coupon') ? 'error' then
    raise exception '%', q -> 'coupon' ->> 'error' using errcode = 'P0001';
  end if;
  if (q -> 'redemption') ? 'error' then
    raise exception '%', q -> 'redemption' ->> 'error' using errcode = 'P0001';
  end if;
  if q -> 'rewards' ->> 'points_error' is not null then
    raise exception '%', q -> 'rewards' ->> 'points_error' using errcode = 'P0001';
  end if;
  v_status := case when p_payment_method = 'dinheiro' then 'pendente'
                   when private.payments_live() then 'pendente' else 'pago' end::public.payment_status;

  insert into public.food_orders (restaurant_id, customer_id, dropoff_address_id, items, subtotal, delivery_fee, delivery_discount,
    discount_coupon, discount_points, points_used, coupon_id, redemption_id, tier_free_delivery, total, payment_method,
    payment_status, notes, accept_deadline)
  values (r.id, auth.uid(), v_drop, q -> 'lines', (q ->> 'subtotal')::numeric, (q ->> 'delivery_fee')::numeric,
    (q ->> 'delivery_discount')::numeric, (q ->> 'discount_coupon')::numeric, (q ->> 'discount_points')::numeric,
    coalesce((q -> 'rewards' ->> 'points_used')::int, 0), nullif(q -> 'coupon' ->> 'id', '')::uuid,
    nullif(q -> 'redemption' ->> 'id', '')::uuid, coalesce((q -> 'rewards' -> 'tier_delivery' ->> 'applied')::boolean, false),
    (q ->> 'total')::numeric, p_payment_method, v_status, nullif(left(trim(coalesce(p_notes, '')), 300), ''),
    now() + make_interval(mins => v_deadline))
  returning * into f;

  if f.coupon_id is not null then
    insert into public.reward_coupon_uses (coupon_id, profile_id, food_order_id) values (f.coupon_id, auth.uid(), f.id);
  end if;
  if f.redemption_id is not null then
    update public.reward_redemptions set status = 'usado', used_order_id = f.id, used_at = now() where id = f.redemption_id;
  end if;
  insert into public.food_order_events (food_order_id, status, actor_id) values (f.id, 'novo', auth.uid());
  if p_checkout_key is not null then
    insert into private.food_checkout_attempts (customer_id, checkout_key, request_hash, food_order_id)
    values (v_customer, p_checkout_key, v_request_hash, f.id);
  end if;
  return f;
end $$;

revoke all on function public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text, uuid, int, boolean, uuid)
from public, anon;
grant execute on function public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text, uuid, int, boolean, uuid)
to authenticated;

create or replace function public.transition_order(
  p_order_id uuid,
  p_to public.order_status,
  p_reason text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_actor text;
  v_food_order_id uuid;
begin
  if p_to = 'aceita' then
    raise exception 'Use respond_offer para aceitar' using errcode = 'P0001';
  end if;
  -- Food operations that can update the parent take the same locks as the restaurant.
  if p_to in ('coletado', 'em_transito', 'entregue', 'cancelada') then
    select food_order_id into v_food_order_id from public.orders where id = p_order_id;
    if v_food_order_id is not null then
      perform 1 from public.food_orders where id = v_food_order_id for update;
    end if;
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;

  v_actor := case
    when private.is_system() then 'sistema'
    when private.is_admin() then 'admin'
    when o.courier_id = auth.uid() then 'motoboy'
    when o.customer_id = auth.uid() or (o.company_id is not null and o.company_id in (select private.my_company_ids())) then 'cliente'
  end;
  if v_actor is null then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;

  return private.apply_transition(o, p_to, v_actor, p_reason, p_lat, p_lng);
end $$;

-- Dispatch and scheduled retries use the same eligibility rules.
create function private.dispatch_candidates(p_order public.orders, p_lat double precision, p_lng double precision)
returns table(profile_id uuid, km numeric)
language sql
stable
set search_path = ''
as $$
    select c.profile_id, round(public.haversine_km(c.last_lat, c.last_lng, p_lat, p_lng)::numeric, 1) as km
    from public.couriers c join public.profiles p on p.id = c.profile_id
    where c.online and c.status = 'aprovado' and c.last_lat is not null
      and (case when (p_order).direct_courier_id is not null then c.profile_id = (p_order).direct_courier_id
                else p.city_id = (p_order).city_id and public.haversine_km(c.last_lat, c.last_lng, p_lat, p_lng) <= private.dispatch_radius_km() end)
      and private.courier_is_free(c.profile_id)
      and not exists (select 1 from public.order_offers f where f.order_id = (p_order).id and f.courier_id = c.profile_id)
      and ((p_order).food_order_id is null or not exists (
        select 1 from public.order_offers pending join public.orders active on active.id = pending.order_id
        where pending.courier_id = c.profile_id and pending.response is null
          and pending.expires_at > now() and active.food_order_id is not null
      ))
      and ((p_order).food_order_id is null or not exists (
        select 1 from public.orders previous
        where previous.food_order_id = (p_order).food_order_id and previous.id <> (p_order).id
          and previous.status = 'cancelada' and previous.courier_id = c.profile_id
          and previous.cancelled_by = c.profile_id
      ))
    order by public.haversine_km(c.last_lat, c.last_lng, p_lat, p_lng), c.rating_avg desc
    limit 3
$$;
revoke all on function private.dispatch_candidates(public.orders, double precision, double precision)
from public, anon, authenticated;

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
begin
  select * into o from public.orders where id = p_order;
  if o.status <> 'buscando' then return 0; end if;
  select * into a from public.addresses where id = o.pickup_address_id;
  select * into b from public.addresses where id = o.dropoff_address_id;
  for r in
    select * from private.dispatch_candidates(o, a.lat, a.lng)
  loop
    if o.food_order_id is not null then
      -- Separate dispatchers may pick the same candidate before either inserts its offer.
      if not pg_try_advisory_xact_lock(hashtextextended('mf.food.courier:' || r.profile_id, 0)) then
        continue;
      end if;
      if not exists (select 1 from private.dispatch_candidates(o, a.lat, a.lng) c where c.profile_id = r.profile_id) then
        continue;
      end if;
    end if;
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

create or replace function private.food_delivery_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
  v_food text := coalesce(current_setting('mf.food', true), '');
begin
  if new.food_order_id is null or new.status is not distinct from old.status then return null; end if;
  if new.status not in ('coletado', 'em_transito', 'entregue', 'cancelada') then return null; end if;
  if new.status = 'cancelada' and (
    v_food = 'on' or old.status not in ('aceita', 'a_caminho_retirada')
    or new.cancelled_by is null or new.cancelled_by is distinct from old.courier_id
  ) then return null; end if;
  select * into f from public.food_orders where id = new.food_order_id for update;
  if f.id is null or f.delivery_order_id is distinct from new.id or f.delivered_by = 'loja' then return null; end if;
  perform set_config('mf.food', 'on', true);
  if new.status = 'coletado' then
    update public.food_orders set status = 'coletado' where id = f.id returning * into f;
    perform private.food_event(f, 'coletado');
  elsif new.status = 'em_transito' then
    update public.food_orders set status = 'em_transito' where id = f.id returning * into f;
    perform private.food_event(f, 'em_transito');
  elsif new.status = 'entregue' then
    update public.food_orders set status = 'entregue', delivered_at = now(),
      payment_status = case when payment_method = 'dinheiro' then 'pago' else payment_status end::public.payment_status
    where id = f.id returning * into f;
    perform private.food_event(f, 'entregue');
  elsif new.status = 'cancelada' and f.status in ('em_preparo', 'pronto') then
    -- Respeita o preparo ainda em andamento; só substitui antes da coleta.
    perform private.food_create_delivery(f, coalesce(f.ready_at, now()));
  end if;
  perform set_config('mf.food', v_food, true);
  return null;
end $$;

create or replace function public.food_redispatch(p_order uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
  o public.orders;
begin
  select * into f from public.food_orders where id = p_order for update;
  if f.id is null or not (private.is_restaurant_member(f.restaurant_id) or private.has_admin_role('operacao')) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  select * into o from public.orders where id = f.delivery_order_id for update;
  if f.status not in ('em_preparo', 'pronto') or f.delivered_by = 'loja' or o.id is null then
    raise exception 'Este pedido não está aguardando entrega' using errcode = 'P0001';
  end if;
  -- Recovery for pre-migration orders stranded after a partner withdrew.
  if o.status = 'cancelada' and o.picked_up_at is null
     and o.courier_id is not null and o.cancelled_by = o.courier_id then
    perform private.food_create_delivery(f, coalesce(f.ready_at, now()));
    select d.* into o from public.food_orders x join public.orders d on d.id = x.delivery_order_id
    where x.id = f.id;
    return o;
  end if;
  if o.status <> 'sem_profissionais' then
    raise exception 'A entrega já está procurando ou com motoboy' using errcode = 'P0001';
  end if;
  perform set_config('mf.trusted', 'on', true);
  return private.apply_transition(o, 'buscando', 'sistema', null, null, null);
end $$;

-- Avoid re-offering an old meal indefinitely. After 30 minutes the restaurant can still retry manually.
create index orders_food_waiting_idx on public.orders (food_order_id)
where food_order_id is not null and status = 'sem_profissionais';

create function private.retry_waiting_food_orders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_done int := 0;
  v_trusted text := coalesce(current_setting('mf.trusted', true), '');
begin
  -- A bounded batch, one scheduler execution at a time; never waits for an order already being handled.
  if not pg_try_advisory_xact_lock(hashtextextended('mf.food.retry-waiting', 0)) then return 0; end if;
  for o in
    select d.*
    from public.orders d
    join public.food_orders f on f.delivery_order_id = d.id and f.id = d.food_order_id
    join public.addresses a on a.id = d.pickup_address_id
    where d.status = 'sem_profissionais' and not d.simulated
      and f.status in ('em_preparo', 'pronto') and f.delivered_by <> 'loja'
      and f.ready_at between now() - interval '30 minutes' and now() + interval '10 minutes'
      and exists (select 1 from private.dispatch_candidates(d, a.lat, a.lng))
    order by f.ready_at, d.id
    limit 25
    for update of d skip locked
  loop
    -- Do not blanket-retry refused/expired offers: dispatch_candidates excludes them already.
    perform set_config('mf.trusted', 'on', true);
    perform private.apply_transition(o, 'buscando', 'sistema', null, null, null);
    v_done := v_done + 1;
  end loop;
  perform set_config('mf.trusted', v_trusted, true);
  return v_done;
end $$;
revoke all on function private.retry_waiting_food_orders() from public, anon, authenticated;

select cron.schedule('mf-food-retry-waiting', '15 seconds', 'select private.retry_waiting_food_orders()');
notify pgrst, 'reload schema';

commit;
