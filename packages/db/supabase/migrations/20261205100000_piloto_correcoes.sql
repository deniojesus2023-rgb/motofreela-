-- Correções do piloto (validation/RESULTADOS.md): D1 pedido duplicado, D2 entrega some quando o
-- motoboy desiste, D3 "sem motoboy" não procura de novo, D5 deadlock no aceite simultâneo.

-- ─── D1 · checkout idempotente ──────────────────────────────────────────────
alter table public.food_orders add column if not exists idem_key text;
create unique index if not exists food_orders_idem_idx on public.food_orders (customer_id, idem_key)
  where idem_key is not null;
drop function if exists public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text, uuid, integer, boolean);
CREATE OR REPLACE FUNCTION public.food_order_create(p_restaurant uuid, p_items jsonb, p_dropoff jsonb, p_payment_method payment_method DEFAULT 'pix'::payment_method, p_notes text DEFAULT NULL::text, p_coupon text DEFAULT NULL::text, p_redemption uuid DEFAULT NULL::uuid, p_points integer DEFAULT NULL::integer, p_tier_delivery boolean DEFAULT true, p_idem text DEFAULT NULL::text)
 RETURNS food_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.restaurants;
  q jsonb;
  v_drop uuid;
  f public.food_orders;
  v_deadline int := coalesce((select (value #>> '{}')::int from private.settings where key = 'food_accept_deadline_min'), 3);
  v_status public.payment_status;
begin
  if auth.uid() is null then
    raise exception 'Faça login para pedir' using errcode = '42501';
  end if;
  if p_payment_method::text = 'faturado' then
    raise exception 'Forma de pagamento indisponível no Food' using errcode = '22023';
  end if;
  -- Um checkout por vez por cliente e loja: envios simultâneos esperam em fila e não duplicam.
  perform pg_advisory_xact_lock(hashtextextended('food_order:' || auth.uid()::text || ':' || p_restaurant::text, 0));
  -- Reenvio da mesma tentativa (resposta perdida, toque duplo, rede): devolve o pedido já criado.
  if nullif(trim(p_idem), '') is not null then
    select * into f from public.food_orders where customer_id = auth.uid() and idem_key = trim(p_idem);
    if f.id is not null then
      return f;
    end if;
  end if;
  select * into r from public.restaurants where id = p_restaurant for share;
  if r.id is null or not private.restaurant_visible(r.id) then
    raise exception 'Loja indisponível' using errcode = 'P0002';
  end if;
  if not private.restaurant_open_now(r) then
    raise exception '% está fechada agora', r.name using errcode = 'P0001';
  end if;
  if exists (select 1 from public.food_orders where customer_id = auth.uid() and restaurant_id = r.id and status = 'novo'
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
    payment_status, notes, accept_deadline, idem_key)
  values (r.id, auth.uid(), v_drop, q -> 'lines', (q ->> 'subtotal')::numeric, (q ->> 'delivery_fee')::numeric,
    (q ->> 'delivery_discount')::numeric, (q ->> 'discount_coupon')::numeric, (q ->> 'discount_points')::numeric,
    coalesce((q -> 'rewards' ->> 'points_used')::int, 0), nullif(q -> 'coupon' ->> 'id', '')::uuid,
    nullif(q -> 'redemption' ->> 'id', '')::uuid, coalesce((q -> 'rewards' -> 'tier_delivery' ->> 'applied')::boolean, false),
    (q ->> 'total')::numeric, p_payment_method, v_status, nullif(left(trim(coalesce(p_notes, '')), 300), ''),
    now() + make_interval(mins => v_deadline), nullif(trim(p_idem), ''))
  returning * into f;

  if f.coupon_id is not null then
    insert into public.reward_coupon_uses (coupon_id, profile_id, food_order_id) values (f.coupon_id, auth.uid(), f.id);
  end if;
  if f.redemption_id is not null then
    update public.reward_redemptions set status = 'usado', used_order_id = f.id, used_at = now() where id = f.redemption_id;
  end if;
  insert into public.food_order_events (food_order_id, status, actor_id) values (f.id, 'novo', auth.uid());
  return f;
end $function$;
revoke all on function public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text, uuid, integer, boolean, text) from public, anon;
grant execute on function public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text, uuid, integer, boolean, text) to authenticated;

-- ─── D5 · aceite simultâneo sem deadlock ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.respond_offer(p_offer_id uuid, p_accept boolean)
 RETURNS order_offers
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  f public.order_offers;
  o public.orders;
  s public.shifts;
  c public.couriers;
begin
  -- Trava o pedido antes da oferta: aceites simultâneos entram em fila (antes dava deadlock).
  perform 1 from public.orders where id = (select x.order_id from public.order_offers x where x.id = p_offer_id) for update;
  select * into f from public.order_offers where id = p_offer_id for update;
  if f.id is null or not (private.is_system() or f.courier_id = auth.uid()) then
    raise exception 'Oferta não encontrada' using errcode = 'P0002';
  end if;
  if f.response is not null then
    if f.order_id is not null and exists (select 1 from public.orders x where x.id = f.order_id
        and x.courier_id is not null and x.courier_id <> f.courier_id) then
      raise exception 'Este pedido já foi aceito por outro profissional' using errcode = 'P0001';
    end if;
    raise exception 'Oferta já respondida' using errcode = 'P0001';
  end if;
  if f.expires_at <= now() then
    update public.order_offers set response = 'expirada', responded_at = now() where id = f.id returning * into f;
    return f;
  end if;

  if not p_accept then
    update public.order_offers set response = 'recusada', responded_at = now() where id = f.id returning * into f;
    return f;
  end if;

  select * into c from public.couriers where profile_id = f.courier_id;
  if c.status <> 'aprovado' then
    raise exception 'Cadastro não aprovado' using errcode = '42501';
  end if;

  if f.order_id is not null then
    select * into o from public.orders where id = f.order_id for update;
    if o.status <> 'buscando' or o.courier_id is not null then
      update public.order_offers set response = 'expirada', responded_at = now() where id = f.id returning * into f;
      raise exception 'Este pedido já foi aceito por outro profissional' using errcode = 'P0001';
    end if;
    update public.orders set courier_id = f.courier_id, accepted_at = now() where id = o.id returning * into o;
    perform private.apply_transition(o, 'aceita', case when private.is_system() then 'sistema' else 'motoboy' end, null, c.last_lat, c.last_lng);
    update public.order_offers set response = 'expirada', responded_at = now()
      where order_id = o.id and id <> f.id and response is null;
  else
    select * into s from public.shifts where id = f.shift_id for update;
    if s.status <> 'aguardando' or s.respond_by <= now() then
      raise exception 'Turno não está mais aguardando confirmação' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from public.shifts x
      where x.courier_id = s.courier_id and x.id <> s.id and x.date = s.date and x.status = 'confirmado'
        and (x.start_time, x.end_time) overlaps (s.start_time, s.end_time)
    ) then
      raise exception 'Conflito com outro turno na agenda' using errcode = 'P0001';
    end if;
    update public.shifts set status = 'confirmado' where id = s.id;
    -- Reserva o horário na agenda do motoboy.
    insert into public.courier_availability (courier_id, date, start_time, end_time, kind, shift_id)
    values (s.courier_id, s.date, s.start_time, s.end_time, 'bloqueado', s.id);
  end if;

  update public.order_offers set response = 'aceita', responded_at = now() where id = f.id returning * into f;
  return f;
end $function$;

-- ─── D2 · motoboy desistiu: procura outro na hora ───────────────────────────
CREATE OR REPLACE FUNCTION private.food_delivery_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  f public.food_orders;
  -- Quem cancelou: a própria loja/fluxo do Food (on) ou o motoboy/admin (vazio).
  v_ctx text := coalesce(current_setting('mf.food', true), '');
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
  elsif new.status = 'cancelada' and v_ctx <> 'on'
        and f.status in ('em_preparo', 'pronto', 'coletado') then
    -- Motoboy desistiu: a comida está pronta, então procura outro na hora.
    if f.status = 'coletado' then
      update public.food_orders set status = 'pronto' where id = f.id returning * into f;
    end if;
    perform private.food_create_delivery(f, now());
  end if;
  return null;
end $function$;

/** "Procurar de novo": também quando a entrega foi cancelada e o pedido segue em preparo/pronto. */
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
  if f.delivered_by <> 'motoboy' or f.status not in ('em_preparo', 'pronto') then
    raise exception 'Este pedido não está aguardando motoboy' using errcode = 'P0001';
  end if;
  select * into o from public.orders where id = f.delivery_order_id for update;
  perform set_config('mf.trusted', 'on', true);
  if o.id is null or o.status = 'cancelada' then
    perform set_config('mf.food', 'on', true);
    return private.food_create_delivery(f, now());
  end if;
  if o.status <> 'sem_profissionais' then
    raise exception 'A entrega já está procurando ou com motoboy' using errcode = 'P0001';
  end if;
  return private.apply_transition(o, 'buscando', 'sistema', null, null, null);
end $$;
revoke all on function public.food_redispatch(uuid) from public, anon;
grant execute on function public.food_redispatch(uuid) to authenticated;

-- ─── D3 · "sem motoboy" do Food procura de novo sozinho ─────────────────────
/** Há motoboy livre, online e no raio que ainda não recebeu oferta desta entrega? */
create or replace function private.courier_available_for(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    join public.addresses a on a.id = o.pickup_address_id
    join public.couriers c on c.online and c.status = 'aprovado' and c.last_lat is not null
    join public.profiles p on p.id = c.profile_id
    where o.id = p_order
      and (case when o.direct_courier_id is not null then c.profile_id = o.direct_courier_id
                else p.city_id = o.city_id and public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng) <= private.dispatch_radius_km() end)
      and private.courier_is_free(c.profile_id)
      and not exists (select 1 from public.order_offers f where f.order_id = o.id and f.courier_id = c.profile_id
        and f.response is null)
  );
$$;

/** Entregas do Food em "sem motoboy" voltam a procurar quando aparece motoboy livre (sem esperar a loja). */
create or replace function private.food_retry_dispatch()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  n int := 0;
begin
  for o in select x.* from public.orders x
      join public.food_orders f on f.id = x.food_order_id and f.delivery_order_id = x.id
      where x.status = 'sem_profissionais' and f.status in ('em_preparo', 'pronto') and f.delivered_by = 'motoboy'
      order by x.updated_at
      for update of x skip locked loop
    continue when not private.courier_available_for(o.id);
    -- Motoboys que já deixaram a oferta vencer podem receber de novo.
    delete from public.order_offers where order_id = o.id and response in ('expirada', 'recusada');
    perform set_config('mf.trusted', 'on', true);
    perform private.apply_transition(o, 'buscando', 'sistema', null, null, null);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.food_retry_dispatch() from public, anon, authenticated;

-- Roda a cada minuto (junto com o vencimento das ofertas) e quando um motoboy fica livre.
create or replace function public.food_retry_dispatch_tick()
returns int
language sql
security definer
set search_path = ''
as $$ select private.food_retry_dispatch(); $$;
revoke all on function public.food_retry_dispatch_tick() from public, anon, authenticated;
select cron.schedule('mf-food-retry-dispatch', '* * * * *', 'select public.food_retry_dispatch_tick()');

create or replace function private.on_courier_freed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'orders' then
    if new.courier_id is not null and new.status in ('entregue', 'cancelada') and old.status is distinct from new.status then
      perform private.food_retry_dispatch();
    end if;
  elsif new.online and not coalesce(old.online, false) then
    perform private.food_retry_dispatch();
  end if;
  return null;
end $$;
drop trigger if exists orders_courier_freed on public.orders;
create trigger orders_courier_freed after update of status on public.orders
  for each row execute function private.on_courier_freed();
drop trigger if exists couriers_online_retry on public.couriers;
create trigger couriers_online_retry after update of online on public.couriers
  for each row execute function private.on_courier_freed();

-- Entrega do Food: o cliente não recebe "ninguém aceitou, aumente o valor" (a loja cuida disso).
CREATE OR REPLACE FUNCTION private.on_order_event_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  o public.orders;
  v_courier text;
  v_url text;
  v_prev public.order_status;
begin
  select * into o from public.orders where id = new.order_id;
  if o.id is null or o.recurrence_rule is not null or coalesce(new.note, '') like 'Pagamento confirmado%' then return null; end if;
  select full_name into v_courier from public.profiles where id = o.courier_id;
  v_url := '/pedido/' || o.id;
  select status into v_prev from public.order_events where order_id = o.id and id <> new.id order by created_at desc limit 1;
  case new.status
    when 'aceita' then
      perform private.notify(o.customer_id, 'pedido_aceito', jsonb_build_object('code', o.code, 'motoboy', split_part(coalesce(v_courier, 'Um motoboy'), ' ', 1), 'url', v_url));
    when 'coletado' then
      perform private.notify(o.customer_id, 'pedido_coletado', jsonb_build_object('code', o.code, 'url', v_url));
    when 'em_transito' then
      perform private.notify(o.customer_id, 'pedido_a_caminho', jsonb_build_object('code', o.code, 'url', v_url));
    when 'entregue' then
      perform private.notify(o.customer_id, 'pedido_entregue', jsonb_build_object('code', o.code, 'url', '/pedido/comprovante?id=' || o.id));
    when 'sem_profissionais' then
      if o.food_order_id is null then
        perform private.notify(o.customer_id, 'pedido_sem_profissionais', jsonb_build_object('code', o.code, 'url', v_url));
      end if;
    when 'buscando' then
      if v_prev = 'pendente' and o.scheduled_for is not null then
        perform private.notify(o.customer_id, 'agendada_buscando', jsonb_build_object('code', o.code, 'url', v_url));
      end if;
    when 'cancelada' then
      if coalesce(new.actor_kind, '') <> 'cliente' then
        perform private.notify(o.customer_id, 'pedido_cancelado', jsonb_build_object('code', o.code, 'motivo', new.note, 'url', v_url));
      end if;
      if coalesce(new.actor_kind, '') <> 'motoboy' and o.courier_id is not null then
        perform private.notify(o.courier_id, 'pedido_cancelado_parceiro', jsonb_build_object('code', o.code, 'motivo', new.note, 'url', '/entrega/' || o.id));
      end if;
    else null;
  end case;
  return null;
end $function$;

-- ─── Prazo de aceite da loja: 10 min, com lembretes ─────────────────────────
-- Antes: 3 min e recusa automática. Agora a loja é lembrada aos 3 e aos 6 min, o admin é avisado
-- aos 8 min e só aos 10 min o pedido é recusado (último recurso, com estorno).
insert into private.settings (key, value) values ('food_accept_deadline_min', '10'::jsonb)
on conflict (key) do update set value = excluded.value;
update public.food_orders set accept_deadline = created_at + interval '10 minutes'
where status = 'novo' and accept_deadline < created_at + interval '10 minutes';
alter table public.food_orders add column if not exists accept_reminders smallint not null default 0;

create or replace function public.food_accept_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  f record;
  n int := 0;
  v_min int;
  v_step int;
begin
  for f in select o.id, o.code, o.restaurant_id, o.created_at, o.accept_reminders, r.name
      from public.food_orders o join public.restaurants r on r.id = o.restaurant_id
      where o.status = 'novo' and o.accept_deadline > now() and o.accept_reminders < 3
      for update of o skip locked loop
    v_min := floor(extract(epoch from now() - f.created_at) / 60)::int;
    -- 1º lembrete aos 3 min, 2º aos 6 min.
    v_step := (v_min >= 3)::int + (v_min >= 6)::int;
    if v_min >= 8 and f.accept_reminders < 3 then
      -- Aviso ao admin: ligar para a loja antes de o pedido vencer.
      perform private.notify(p.id, 'food_alerta_admin', jsonb_build_object('order_id', f.id, 'code', f.code,
        'title', f.name || ' não aceitou ' || f.code,
        'body', 'Pedido aguardando há ' || v_min || ' min. Ligue para a loja: vence aos 10 min.', 'url', '/food'))
      from public.profiles p where p.admin_role in ('super_admin', 'operacao') and p.deleted_at is null;
      update public.food_orders set accept_reminders = 3 where id = f.id;
    elsif v_step > f.accept_reminders then
      perform private.notify(m.profile_id, 'food_novo_pedido', jsonb_build_object('order_id', f.id, 'code', f.code,
        'title', 'Pedido ' || f.code || ' aguardando há ' || v_min || ' min',
        'body', 'Aceite ou recuse. Aos 10 min ele é recusado sozinho.', 'url', '/pedidos/'))
      from public.restaurant_members m where m.restaurant_id = f.restaurant_id;
      update public.food_orders set accept_reminders = v_step where id = f.id;
    else
      continue;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.food_accept_reminders() from public, anon, authenticated;
select cron.schedule('mf-food-accept-reminders', '* * * * *', 'select public.food_accept_reminders()');
