-- MotoFreela Food · Etapa 4: pedido ponta a ponta (loja aceita → entrega criada e despachada → motoboy coleta só
-- com o pedido pronto → status do Food acompanha a entrega). Prazo de aceite por cron. Sem motoboy: a loja chama de novo
-- ou entrega com equipe própria.

alter table public.orders add column if not exists food_order_id uuid references public.food_orders (id) on delete set null;
create index if not exists orders_food_idx on public.orders (food_order_id) where food_order_id is not null;

/** Evento + aviso do pedido do Food para o cliente (os passos da entrega já avisam pelo motor de entregas). */
create or replace function private.food_event(f public.food_orders, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := (select name from public.restaurants where id = f.restaurant_id);
  v_url text := '/food/pedido/' || f.id;
begin
  insert into public.food_order_events (food_order_id, status, actor_id, note) values (f.id, p_status, auth.uid(), p_note);
  case p_status
    when 'em_preparo' then
      perform private.notify(f.customer_id, 'food', jsonb_build_object('title', v_name || ' aceitou seu pedido',
        'body', f.code || ' · fica pronto em cerca de ' || coalesce(f.prep_minutes, 20) || ' min.', 'url', v_url));
    when 'pronto' then
      perform private.notify(f.customer_id, 'food', jsonb_build_object('title', 'Seu pedido está pronto',
        'body', f.code || ' · ' || case when f.delivered_by = 'loja' then 'a loja vai levar até você.' else 'um motoboy parceiro vai buscar.' end, 'url', v_url));
    when 'recusado' then
      perform private.notify(f.customer_id, 'food', jsonb_build_object('title', v_name || ' não pôde aceitar',
        'body', coalesce(p_note, 'O valor foi estornado.'), 'url', v_url));
    when 'em_transito' then
      if f.delivered_by = 'loja' then
        perform private.notify(f.customer_id, 'food', jsonb_build_object('title', 'Seu pedido saiu para entrega', 'body', f.code || ' · a loja está levando.', 'url', v_url));
      end if;
    else null;
  end case;
end $$;

/** Pedido novo: avisa a equipe da loja. */
create or replace function private.food_new_order_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(m.profile_id, 'food', jsonb_build_object('title', 'Novo pedido ' || new.code,
    'body', 'Aceite em até ' || greatest(1, round(extract(epoch from new.accept_deadline - now()) / 60)) || ' min.', 'url', '/pedidos/'))
  from public.restaurant_members m where m.restaurant_id = new.restaurant_id;
  return null;
end $$;
create trigger food_orders_new_notify after insert on public.food_orders
  for each row execute function private.food_new_order_notify();

/** Cria a entrega (Express interna) da loja até o cliente, liberada perto da hora de ficar pronto. */
create or replace function private.food_create_delivery(f public.food_orders, p_ready timestamptz)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.restaurants;
  a public.addresses;
  b public.addresses;
  p public.profiles;
  v_km numeric;
  qt jsonb;
  o public.orders;
begin
  select * into r from public.restaurants where id = f.restaurant_id;
  select * into a from public.addresses where id = r.address_id;
  select * into b from public.addresses where id = f.dropoff_address_id;
  select * into p from public.profiles where id = f.customer_id;
  if a.id is null then
    raise exception 'A loja não tem endereço de retirada cadastrado' using errcode = 'P0001';
  end if;
  v_km := greatest(0.5, round((public.haversine_km(a.lat, a.lng, b.lat, b.lng) * 1.3)::numeric, 1));
  qt := public.quote_express(r.city_id, v_km, 'M', now());
  insert into public.orders (type, city_id, customer_id, pickup_address_id, dropoff_address_id, category, size, notes,
    recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance, price_fees,
    price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status,
    scheduled_for, food_order_id)
  values ('food', r.city_id, f.customer_id, a.id, b.id, 'compras', 'M',
    'Pedido Food ' || f.code || ' · ' || r.name || coalesce(' · ' || f.notes, ''),
    coalesce(nullif(p.full_name, ''), 'Cliente'), p.phone, v_km, ceil(v_km * 3)::int + 3,
    (qt ->> 'pricing_rule_id')::uuid, (qt ->> 'base')::numeric, (qt ->> 'distance')::numeric,
    (qt ->> 'size_fee')::numeric + (qt ->> 'min_fare_adjustment')::numeric, (qt ->> 'service_fee')::numeric,
    (qt ->> 'night_surcharge')::numeric, (qt ->> 'total')::numeric, (qt ->> 'courier_amount')::numeric,
    (qt ->> 'platform_amount')::numeric,
    -- O pagamento do cliente é do pedido do Food; a entrega fica paga (dinheiro: o motoboy recebe na porta).
    f.payment_method, case when f.payment_method = 'dinheiro' then 'pendente' else 'pago' end::public.payment_status,
    -- release_scheduled_orders libera 10 min antes: ofertas saem para o motoboy chegar perto da hora do pronto.
    p_ready, f.id)
  returning * into o;
  update public.food_orders set delivery_order_id = o.id where id = f.id;
  -- Preparo curto: já procura motoboy.
  if p_ready <= now() + interval '10 minutes' then
    perform set_config('mf.trusted', 'on', true);
    o := private.apply_transition(o, 'buscando', 'sistema', null, null, null);
  end if;
  return o;
end $$;

/**
 * Transições da loja: aceitar (com tempo de preparo), recusar (com motivo), marcar pronto,
 * e — quando a loja entrega — saiu para entrega / entregue.
 */
create or replace function public.food_order_transition(p_order uuid, p_to text, p_prep_minutes int default null, p_reason text default null)
returns public.food_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
  v_prep int;
begin
  select * into f from public.food_orders where id = p_order for update;
  if f.id is null or not (private.is_restaurant_member(f.restaurant_id) or private.has_admin_role('operacao')) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  perform set_config('mf.food', 'on', true);

  if p_to = 'em_preparo' then
    if f.status <> 'novo' then raise exception 'Este pedido já foi respondido' using errcode = 'P0001'; end if;
    if f.accept_deadline < now() - interval '30 seconds' then raise exception 'O prazo para aceitar acabou' using errcode = 'P0001'; end if;
    v_prep := coalesce(p_prep_minutes, (select prep_time_min from public.restaurants where id = f.restaurant_id));
    if v_prep < 5 or v_prep > 120 then raise exception 'Tempo de preparo entre 5 e 120 minutos' using errcode = '22023'; end if;
    update public.food_orders set status = 'em_preparo', accepted_at = now(), prep_minutes = v_prep,
      ready_at = now() + make_interval(mins => v_prep)
    where id = f.id returning * into f;
    perform private.food_event(f, 'aceito');
    perform private.food_event(f, 'em_preparo');
    perform private.food_create_delivery(f, f.ready_at);
    select * into f from public.food_orders where id = f.id;

  elsif p_to = 'recusado' then
    if f.status <> 'novo' then raise exception 'Este pedido já foi respondido' using errcode = 'P0001'; end if;
    if coalesce(trim(p_reason), '') = '' then raise exception 'Informe o motivo' using errcode = '22023'; end if;
    update public.food_orders set status = 'recusado', cancel_reason = trim(p_reason), cancelled_by = auth.uid(),
      payment_status = case when payment_status = 'pago' then 'estornado' else payment_status end::public.payment_status
    where id = f.id returning * into f;
    delete from public.reward_coupon_uses where food_order_id = f.id;
    perform private.food_event(f, 'recusado', 'Motivo: ' || trim(p_reason) || '. O valor foi estornado.');

  elsif p_to = 'pronto' then
    if f.status <> 'em_preparo' then raise exception 'Só pedidos em preparo podem ser marcados como prontos' using errcode = 'P0001'; end if;
    update public.food_orders set status = 'pronto', ready_at = now() where id = f.id returning * into f;
    perform private.food_event(f, 'pronto');
    -- Ainda esperando a hora de liberar: procura motoboy agora.
    perform set_config('mf.trusted', 'on', true);
    perform private.apply_transition(o, 'buscando', 'sistema', null, null, null)
    from public.orders o where o.id = f.delivery_order_id and o.status = 'pendente';

  elsif p_to in ('em_transito', 'entregue') then
    if f.delivered_by <> 'loja' then raise exception 'A entrega é feita pelo motoboy parceiro' using errcode = 'P0001'; end if;
    if (p_to = 'em_transito' and f.status not in ('pronto', 'em_preparo')) or (p_to = 'entregue' and f.status <> 'em_transito') then
      raise exception 'Transição inválida' using errcode = 'P0001';
    end if;
    update public.food_orders set status = p_to, delivered_at = case when p_to = 'entregue' then now() end,
      payment_status = case when p_to = 'entregue' and payment_method = 'dinheiro' then 'pago' else payment_status end::public.payment_status
    where id = f.id returning * into f;
    perform private.food_event(f, p_to);
  else
    raise exception 'Transição inválida' using errcode = '22023';
  end if;
  return f;
end $$;

/** Nenhum motoboy aceitou: procurar de novo. */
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
  select * into f from public.food_orders where id = p_order;
  if f.id is null or not (private.is_restaurant_member(f.restaurant_id) or private.has_admin_role('operacao')) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  select * into o from public.orders where id = f.delivery_order_id for update;
  if o.status <> 'sem_profissionais' then
    raise exception 'A entrega já está procurando ou com motoboy' using errcode = 'P0001';
  end if;
  perform set_config('mf.trusted', 'on', true);
  return private.apply_transition(o, 'buscando', 'sistema', null, null, null);
end $$;

/** Nenhum motoboy aceitou: a loja entrega com equipe própria (se habilitado na loja e no admin). */
create or replace function public.food_store_delivers(p_order uuid)
returns public.food_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
  o public.orders;
begin
  select * into f from public.food_orders where id = p_order for update;
  if f.id is null or not private.is_restaurant_member(f.restaurant_id) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  if not coalesce((select (value #>> '{}')::boolean from private.settings where key = 'food_store_delivers_enabled'), false)
     or not (select store_delivers from public.restaurants where id = f.restaurant_id) then
    raise exception 'Ative "a loja pode entregar" no perfil da loja' using errcode = 'P0001';
  end if;
  if f.status not in ('em_preparo', 'pronto') then raise exception 'Este pedido não está aguardando entrega' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = f.delivery_order_id for update;
  if o.id is not null and o.status not in ('pendente', 'buscando', 'sem_profissionais') then
    raise exception 'Um motoboy já aceitou esta entrega' using errcode = 'P0001';
  end if;
  perform set_config('mf.food', 'on', true);
  perform set_config('mf.trusted', 'on', true);
  if o.id is not null then
    update public.orders set status = 'cancelada', cancel_reason = 'Entrega feita pela loja' where id = o.id;
    update public.order_offers set response = 'expirada', responded_at = now() where order_id = o.id and response is null;
    insert into public.order_events (order_id, status, actor_kind, note) values (o.id, 'cancelada', 'sistema', 'Entrega feita pela loja');
  end if;
  update public.food_orders set delivered_by = 'loja' where id = f.id returning * into f;
  perform private.food_event(f, f.status, 'A loja vai fazer a entrega');
  return f;
end $$;

/** A cada minuto: pedidos sem resposta no prazo são recusados e estornados. */
create or replace function public.food_accept_timeout()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
  n int := 0;
begin
  perform set_config('mf.food', 'on', true);
  for f in select * from public.food_orders where status = 'novo' and accept_deadline < now() for update skip locked loop
    update public.food_orders set status = 'recusado', cancel_reason = 'A loja não respondeu a tempo',
      payment_status = case when payment_status = 'pago' then 'estornado' else payment_status end::public.payment_status
    where id = f.id returning * into f;
    delete from public.reward_coupon_uses where food_order_id = f.id;
    perform private.food_event(f, 'recusado', 'A loja não respondeu a tempo. O valor foi estornado.');
    n := n + 1;
  end loop;
  return n;
end $$;
select cron.schedule('mf-food-accept-timeout', '* * * * *', 'select public.food_accept_timeout()');

/**
 * Entrega do Food: o motoboy só coleta com o pedido pronto; o cliente não cancela a entrega por fora;
 * e o status do pedido acompanha a entrega.
 */
create or replace function private.food_delivery_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
begin
  if new.food_order_id is null or new.status = old.status then return new; end if;
  select * into f from public.food_orders where id = new.food_order_id;
  if new.status = 'coletado' and f.status <> 'pronto' then
    raise exception 'O pedido ainda está em preparo. Aguarde a loja marcar como pronto.' using errcode = 'P0001';
  end if;
  if new.status = 'cancelada' and coalesce(current_setting('mf.food', true), '') <> 'on'
     and auth.uid() = new.customer_id and not private.is_admin() then
    raise exception 'Para cancelar, use o pedido do Food' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger orders_food_guard before update of status on public.orders
  for each row execute function private.food_delivery_guard();

create or replace function private.food_delivery_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
begin
  if new.food_order_id is null or new.status is not distinct from old.status then return null; end if;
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
  elsif new.status = 'cancelada' and coalesce(current_setting('mf.food', true), '') <> 'on'
        and f.status in ('em_preparo', 'pronto', 'coletado') then
    -- Motoboy desistiu: a comida está pronta, então procura outro na hora.
    if f.status = 'coletado' then
      update public.food_orders set status = 'pronto' where id = f.id returning * into f;
    end if;
    perform private.food_create_delivery(f, now());
  end if;
  return null;
end $$;
create trigger orders_food_sync after update of status on public.orders
  for each row execute function private.food_delivery_sync();

/** Pedidos da loja (23e): ativos e do dia, com o motoboy e a situação da entrega. */
create or replace function public.restaurant_orders(p_restaurant uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not (private.is_restaurant_member(p_restaurant) or private.is_admin()) then '[]'::jsonb else
    coalesce((select jsonb_agg(x order by (x ->> 'created_at') desc) from (
      select jsonb_build_object(
        'id', f.id, 'code', f.code, 'status', f.status, 'items', f.items, 'subtotal', f.subtotal, 'total', f.total,
        'payment_method', f.payment_method, 'payment_status', f.payment_status, 'notes', f.notes,
        'accept_deadline', f.accept_deadline, 'accepted_at', f.accepted_at, 'ready_at', f.ready_at,
        'prep_minutes', f.prep_minutes, 'delivered_by', f.delivered_by, 'created_at', f.created_at,
        'cancel_reason', f.cancel_reason,
        'customer', split_part(coalesce(nullif(p.full_name, ''), 'Cliente'), ' ', 1)
                    || coalesce(' ' || left(nullif(split_part(p.full_name, ' ', 2), ''), 1) || '.', ''),
        'district', a.district,
        'delivery', case when o.id is null then null else jsonb_build_object(
          'status', o.status, 'courier', split_part(cp.full_name, ' ', 1), 'courier_phone', cp.phone,
          'plate', (select v.plate from public.courier_vehicles v where v.courier_id = o.courier_id order by v.created_at desc limit 1)) end
      ) x
      from public.food_orders f
      join public.profiles p on p.id = f.customer_id
      join public.addresses a on a.id = f.dropoff_address_id
      left join public.orders o on o.id = f.delivery_order_id
      left join public.profiles cp on cp.id = o.courier_id
      where f.restaurant_id = p_restaurant
        and (f.status in ('novo', 'aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito')
             or f.created_at > now() - interval '18 hours')
    ) t), '[]'::jsonb) end;
$$;

/** Para o motoboy: situação do pedido do Food ligado à entrega (pronto? que horas?). */
create or replace function public.food_for_delivery(p_order uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('food_order_id', f.id, 'code', f.code, 'status', f.status, 'ready_at', f.ready_at,
    'restaurant', r.name, 'items', (select jsonb_agg(jsonb_build_object('qty', i ->> 'qty', 'name', i ->> 'name')) from jsonb_array_elements(f.items) i))
  from public.orders o
  join public.food_orders f on f.id = o.food_order_id
  join public.restaurants r on r.id = f.restaurant_id
  where o.id = p_order and (o.courier_id = auth.uid() or private.is_admin()
    or exists (select 1 from public.order_offers oo where oo.order_id = o.id and oo.courier_id = auth.uid()));
$$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'public.food_order_transition(uuid, text, int, text)', 'public.food_redispatch(uuid)', 'public.food_store_delivers(uuid)',
    'public.restaurant_orders(uuid)', 'public.food_for_delivery(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
revoke all on function public.food_accept_timeout() from public, anon, authenticated;
revoke all on function private.food_create_delivery(public.food_orders, timestamptz) from public, anon, authenticated;
revoke all on function private.food_event(public.food_orders, text, text) from public, anon, authenticated;
