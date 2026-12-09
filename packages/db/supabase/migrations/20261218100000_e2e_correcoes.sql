-- Correções achadas no teste de ponta a ponta contra banco real (dez/2026).

-- 1) Cliente cancelou (ou ninguém aceitou): as ofertas abertas saem do ar na hora.
--    Antes ficavam visíveis para os motoboys até vencer e o aceite dizia "já foi aceito por outro profissional".
create or replace function private.on_order_closed_expire_offers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.order_offers set response = 'expirada', responded_at = now()
  where order_id = new.id and response is null;
  return null;
end $$;
revoke all on function private.on_order_closed_expire_offers() from public, anon, authenticated;

drop trigger if exists orders_closed_expire_offers on public.orders;
create trigger orders_closed_expire_offers after update of status on public.orders
  for each row when (new.status in ('cancelada', 'sem_profissionais') and old.status is distinct from new.status)
  execute function private.on_order_closed_expire_offers();

-- 2) Aceite de oferta: mensagem certa para pedido cancelado e trava de capacidade.
--    Antes, com vários pedidos da mesma loja ao mesmo tempo, um motoboy aceitava 5 ou 6 corridas de uma vez
--    (as ofertas saíam quando ele estava livre e o aceite não conferia se ele já estava ocupado).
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
    if f.order_id is not null and exists (select 1 from public.orders x where x.id = f.order_id and x.status = 'cancelada') then
      raise exception 'Este pedido foi cancelado pelo cliente' using errcode = 'P0001';
    end if;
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
      if o.status = 'cancelada' then
        raise exception 'Este pedido foi cancelado pelo cliente' using errcode = 'P0001';
      end if;
      raise exception 'Este pedido já foi aceito por outro profissional' using errcode = 'P0001';
    end if;
    -- Mesma regra do despacho: livre, ou no fim de uma entrega perto da próxima coleta.
    if not private.is_system() and not exists (
      select 1 from public.addresses a where a.id = o.pickup_address_id and private.courier_can_take(f.courier_id, a.lat, a.lng)
    ) then
      raise exception 'Termine a entrega atual antes de aceitar outra' using errcode = 'P0001';
    end if;
    update public.orders set courier_id = f.courier_id, accepted_at = now() where id = o.id returning * into o;
    perform private.apply_transition(o, 'aceita', case when private.is_system() then 'sistema' else 'motoboy' end, null, c.last_lat, c.last_lng);
    update public.order_offers set response = 'expirada', responded_at = now()
      where order_id = o.id and id <> f.id and response is null;
    -- Ocupado agora: as outras ofertas abertas dele saem do ar (sem esperar travas de outros aceites).
    -- Pedidos que ficarem sem oferta são reoferecidos pela rotina expire_offers (a cada 15 s).
    update public.order_offers set response = 'expirada', responded_at = now()
    where id in (select x.id from public.order_offers x
                 where x.courier_id = f.courier_id and x.order_id is not null and x.order_id <> o.id and x.response is null
                 for update skip locked);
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

-- 3) Entrega do Food feita por motoboy: avisos com o código do pedido da loja e link para a tela do Food;
--    sem o aviso "Sua entrega agendada começou" (a corrida é liberada perto da hora do pronto).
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
  v_code text;
begin
  select * into o from public.orders where id = new.order_id;
  if o.id is null or o.recurrence_rule is not null or coalesce(new.note, '') like 'Pagamento confirmado%' then return null; end if;
  select full_name into v_courier from public.profiles where id = o.courier_id;
  v_url := '/pedido/' || o.id;
  -- Entrega do Food: o cliente acompanha pelo pedido da loja (código e tela do Food).
  if o.food_order_id is not null then
    select f.code into v_code from public.food_orders f where f.id = o.food_order_id;
    v_url := '/food/pedido/' || o.food_order_id;
    if new.status = 'buscando' then return null; end if;
  end if;
  v_code := coalesce(v_code, o.code);
  select status into v_prev from public.order_events where order_id = o.id and id <> new.id order by created_at desc limit 1;
  case new.status
    when 'aceita' then
      perform private.notify(o.customer_id, 'pedido_aceito', jsonb_build_object('code', v_code, 'motoboy', split_part(coalesce(v_courier, 'Um motoboy'), ' ', 1), 'url', v_url));
    when 'coletado' then
      perform private.notify(o.customer_id, 'pedido_coletado', jsonb_build_object('code', v_code, 'url', v_url));
    when 'em_transito' then
      perform private.notify(o.customer_id, 'pedido_a_caminho', jsonb_build_object('code', v_code, 'url', v_url));
    when 'entregue' then
      perform private.notify(o.customer_id, 'pedido_entregue', jsonb_build_object('code', v_code, 'url', case when o.food_order_id is null then '/pedido/comprovante?id=' || o.id else v_url end));
    when 'sem_profissionais' then
      if o.food_order_id is null then
        perform private.notify(o.customer_id, 'pedido_sem_profissionais', jsonb_build_object('code', v_code, 'url', v_url));
      end if;
    when 'buscando' then
      if v_prev = 'pendente' and o.scheduled_for is not null then
        perform private.notify(o.customer_id, 'agendada_buscando', jsonb_build_object('code', v_code, 'url', v_url));
      end if;
    when 'cancelada' then
      if coalesce(new.actor_kind, '') <> 'cliente' then
        perform private.notify(o.customer_id, 'pedido_cancelado', jsonb_build_object('code', v_code, 'motivo', new.note, 'url', v_url));
      end if;
      if coalesce(new.actor_kind, '') <> 'motoboy' and o.courier_id is not null then
        perform private.notify(o.courier_id, 'pedido_cancelado_parceiro', jsonb_build_object('code', o.code, 'motivo', new.note, 'url', '/entrega/' || o.id));
      end if;
    else null;
  end case;
  return null;
end $function$;

-- 4) Toda conta nova já nasce com cidade. Sem cidade o motoboy nunca recebe corrida
--    (o despacho filtra por cidade) e o cliente não vê banners nem motoboys no mapa.
--    O cadastro por SMS já preenchia; isto cobre qualquer outro caminho.
CREATE OR REPLACE FUNCTION private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_role public.user_role := 'cliente';
  v_phone text;
begin
  if new.raw_user_meta_data ->> 'role' in ('cliente', 'motoboy', 'empresa_membro') then
    v_role := (new.raw_user_meta_data ->> 'role')::public.user_role;
  end if;
  if new.phone is not null and new.phone ~ '^\+?55\d{10,11}$' then
    v_phone := '+' || ltrim(new.phone, '+');
  end if;

  insert into public.profiles (id, role, full_name, phone, city_id)
  values (new.id, v_role, coalesce(new.raw_user_meta_data ->> 'full_name', ''), v_phone,
    (select id from public.cities where active order by created_at limit 1));

  if v_role = 'motoboy' then
    insert into public.couriers (profile_id) values (new.id);
  end if;
  return new;
end $function$;

-- 5) Desempenho do despacho (teste de carga): antes a regra de disponibilidade rodava para TODOS os motoboys
--    online antes de ordenar (≈0,8 ms cada; 265 ms por pedido com 340 online). Agora só para os mais próximos.
CREATE OR REPLACE FUNCTION private.dispatch_order(p_order uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- Do mais perto para o mais longe; a regra de disponibilidade (mais cara) só roda até achar 3.
  for r in
    select c.profile_id, round(public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng)::numeric, 1) as km
    from public.couriers c join public.profiles p on p.id = c.profile_id
    where c.online and c.status = 'aprovado' and c.last_lat is not null
      and (case when o.direct_courier_id is not null then c.profile_id = o.direct_courier_id
                else p.city_id = o.city_id and public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng) <= v_radius end)
      and not exists (select 1 from public.order_offers f where f.order_id = o.id and f.courier_id = c.profile_id)
    order by public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng), c.rating_avg desc
  loop
    continue when not private.courier_can_take(r.profile_id, a.lat, a.lng);
    insert into public.order_offers (order_id, courier_id, amount, distance_km, expires_at)
    values (o.id, r.profile_id, o.courier_amount, r.km, now() + interval '30 seconds');
    insert into public.notifications (profile_id, channel, template, payload, status, sent_at)
    values (r.profile_id, 'whatsapp', 'nova_entrega', jsonb_build_object(
      'order_id', o.id, 'order_code', o.code, 'valor', o.courier_amount, 'distancia_km', o.distance_km,
      'retirada', a.street || ', ' || a.number, 'destino', b.street || ', ' || b.number,
      'botoes', jsonb_build_array('Aceitar', 'Recusar', 'Ver detalhes')), 'simulada', now());
    n := n + 1;
    exit when n >= 3;
  end loop;
  if n = 0 and not exists (select 1 from public.order_offers where order_id = o.id and response is null) then
    perform set_config('mf.trusted', 'on', true);
    perform private.apply_transition(o, 'sem_profissionais', 'sistema', null, null, null);
  end if;
  return n;
end $function$;

-- 6) Rotina das ofertas vencidas: trava sempre o pedido antes das ofertas (mesma ordem do aceite, sem deadlock),
--    pula o que outra transação está usando e trabalha em lotes para não travar o banco com fila grande.
create or replace function public.expire_offers()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
  k int;
  o public.orders;
begin
  -- Turnos: como antes.
  update public.order_offers set response = 'expirada', responded_at = now()
  where shift_id is not null and response is null and expires_at <= now();
  get diagnostics k = row_count;
  n := n + k;

  -- Pedidos com ofertas vencidas: pedido primeiro, depois as ofertas dele.
  for r in
    select x.id from public.orders x
    where exists (select 1 from public.order_offers f where f.order_id = x.id and f.response is null and f.expires_at <= now())
    order by x.id
    limit 500
    for update of x skip locked
  loop
    update public.order_offers set response = 'expirada', responded_at = now()
    where order_id = r.id and response is null and expires_at <= now();
    get diagnostics k = row_count;
    n := n + k;
    update public.orders set expired_offers = expired_offers + k where id = r.id and status = 'buscando';
  end loop;

  -- Pedidos buscando sem oferta pendente: nova leva ou sem_profissionais.
  for o in
    select * from public.orders x where x.status = 'buscando'
      and not exists (select 1 from public.order_offers f where f.order_id = x.id and f.response is null)
    order by x.created_at
    limit 300
    for update of x skip locked
  loop
    if o.expired_offers >= 5 then
      perform set_config('mf.trusted', 'on', true);
      perform private.apply_transition(o, 'sem_profissionais', 'sistema', null, null, null);
    else
      perform private.dispatch_order(o.id);
    end if;
  end loop;
  return n;
end $$;
