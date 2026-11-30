-- MotoFreela · 0014 · Etapa 5: despacho de ofertas, expiração, WhatsApp simulado e painel do parceiro

alter table public.orders add column simulated boolean not null default false;

-- ─── Despacho ───────────────────────────────────────────────────────────────
/** Parceiro livre: aprovado, online, com posição e sem entrega em andamento. */
create or replace function private.courier_is_free(p_courier uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.orders x where x.courier_id = p_courier
      and x.status in ('aceita', 'a_caminho_retirada', 'coletado', 'em_transito')
  );
$$;

/**
 * Oferece o pedido aos 3 parceiros livres mais próximos da retirada que ainda não receberam
 * esta oferta (ordem: distância, depois nota). Prazo de 30 s. Retorna quantas ofertas criou.
 * Sem ninguém disponível e sem ofertas pendentes → sem_profissionais.
 */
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
    select c.profile_id, round(public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng)::numeric, 1) as km
    from public.couriers c join public.profiles p on p.id = c.profile_id
    where c.online and c.status = 'aprovado' and c.last_lat is not null and p.city_id = o.city_id
      and private.courier_is_free(c.profile_id)
      and not exists (select 1 from public.order_offers f where f.order_id = o.id and f.courier_id = c.profile_id)
    order by public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng), c.rating_avg desc
    limit 3
  loop
    insert into public.order_offers (order_id, courier_id, amount, distance_km, expires_at)
    values (o.id, r.profile_id, o.courier_amount, r.km, now() + interval '30 seconds');
    -- MessagingProvider (mock): registra a mensagem que iria pelo WhatsApp.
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

create or replace function private.on_order_buscando()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'buscando' and (tg_op = 'INSERT' or old.status is distinct from 'buscando') then
    perform private.dispatch_order(new.id);
  end if;
  return null;
end $$;
create trigger orders_dispatch after insert or update of status on public.orders
  for each row execute function private.on_order_buscando();

/**
 * Vence ofertas sem resposta. Pedido segue buscando com a próxima leva; depois de 5 ofertas
 * vencidas/recusadas sem aceite, vai para sem_profissionais. Roda pelo pg_cron e pelos apps.
 */
create or replace function public.expire_offers()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
  o public.orders;
begin
  for r in
    update public.order_offers set response = 'expirada', responded_at = now()
    where response is null and expires_at <= now()
    returning order_id, shift_id
  loop
    n := n + 1;
    if r.order_id is not null then
      update public.orders set expired_offers = expired_offers + 1 where id = r.order_id and status = 'buscando';
    end if;
  end loop;
  -- Pedidos buscando sem oferta pendente: nova leva ou sem_profissionais.
  for o in
    select * from public.orders x where x.status = 'buscando'
      and not exists (select 1 from public.order_offers f where f.order_id = x.id and f.response is null)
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

-- Recusar também conta para o "sem profissionais" e chama a próxima leva.
create or replace function private.on_offer_refused()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.order_id is not null and new.response = 'recusada' and old.response is null then
    update public.orders set expired_offers = expired_offers + 1 where id = new.order_id and status = 'buscando';
  end if;
  return null;
end $$;
create trigger order_offers_refused after update of response on public.order_offers
  for each row execute function private.on_offer_refused();

-- ─── Simulador: dá 20 s para um parceiro real aceitar e só conduz o que ele aceitou ───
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
  f public.order_offers;
  pos double precision[];
  d double precision;
  v_since timestamptz;
begin
  if not private.simulation_enabled() then
    raise exception 'Simulação desligada neste ambiente' using errcode = '42501';
  end if;
  perform public.expire_offers();
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or not (o.customer_id = auth.uid() or o.company_id in (select private.my_company_ids())) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  select * into a from public.addresses where id = o.pickup_address_id;
  select * into b from public.addresses where id = o.dropoff_address_id;
  perform set_config('mf.trusted', 'on', true);

  if o.status = 'buscando' then
    select max(created_at) into v_since from public.order_events where order_id = o.id and status = 'buscando';
    if v_since < now() - interval '20 seconds' then
      select ff.* into f from public.order_offers ff join public.couriers cc on cc.profile_id = ff.courier_id
      where ff.order_id = o.id and ff.response is null
      order by ff.distance_km nulls last limit 1;
      if f.id is not null then
        update public.order_offers set response = 'aceita', responded_at = now() where id = f.id;
        update public.order_offers set response = 'expirada', responded_at = now() where order_id = o.id and id <> f.id and response is null;
        update public.orders set courier_id = f.courier_id, accepted_at = now(), simulated = true where id = o.id returning * into o;
        select * into c from public.couriers where profile_id = f.courier_id;
        o := private.apply_transition(o, 'aceita', 'sistema', null, c.last_lat, c.last_lng);
      end if;
    end if;
  elsif o.simulated and o.status = 'aceita' then
    select * into c from public.couriers where profile_id = o.courier_id;
    o := private.apply_transition(o, 'a_caminho_retirada', 'motoboy', null, c.last_lat, c.last_lng);
  elsif o.simulated and o.status = 'a_caminho_retirada' then
    select * into c from public.couriers where profile_id = o.courier_id;
    pos := private.move_toward(c.last_lat, c.last_lng, a.lat, a.lng, 0.45);
    if public.haversine_km(pos[1], pos[2], a.lat, a.lng) < 0.12 then pos := array[a.lat, a.lng]; end if;
    update public.couriers set last_lat = pos[1], last_lng = pos[2], last_seen_at = now() where profile_id = c.profile_id;
    if pos[1] = a.lat and pos[2] = a.lng then
      o := private.apply_transition(o, 'coletado', 'motoboy', null, a.lat, a.lng);
    end if;
  elsif o.simulated and o.status = 'coletado' then
    o := private.apply_transition(o, 'em_transito', 'motoboy', null, a.lat, a.lng);
  elsif o.simulated and o.status = 'em_transito' then
    select * into c from public.couriers where profile_id = o.courier_id;
    pos := private.move_toward(c.last_lat, c.last_lng, b.lat, b.lng, 0.35);
    if public.haversine_km(pos[1], pos[2], b.lat, b.lng) < 0.12 then pos := array[b.lat, b.lng]; end if;
    update public.couriers set last_lat = pos[1], last_lng = pos[2], last_seen_at = now() where profile_id = c.profile_id;
    if pos[1] = b.lat and pos[2] = b.lng then
      update public.order_secrets set verified_at = now() where order_id = o.id;
      insert into public.proof_of_delivery (order_id, received_by) values (o.id, o.recipient_name) on conflict do nothing;
      o := private.apply_transition(o, 'entregue', 'motoboy', null, b.lat, b.lng);
    end if;
  end if;

  select * into c from public.couriers where profile_id = o.courier_id;
  d := case
    when o.status in ('aceita', 'a_caminho_retirada') and c.last_lat is not null then public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng) * 1.3
    when o.status in ('coletado', 'em_transito') and c.last_lat is not null then public.haversine_km(c.last_lat, c.last_lng, b.lat, b.lng) * 1.3
    else null end;
  return jsonb_build_object('status', o.status, 'eta_min', case when d is null then null else greatest(1, ceil(d * 3)) end);
end $$;

-- ─── Painel do parceiro ─────────────────────────────────────────────────────
/** Ganhos de hoje/semana/mês (fuso da cidade), entregas de hoje e ofertas abertas. */
create or replace function public.courier_dashboard()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with tz as (select 'America/Sao_Paulo'::text z),
  w as (
    select e.amount, e.kind, (e.created_at at time zone (select z from tz)) as t from public.wallet_entries e where e.courier_id = auth.uid()
  ),
  now_l as (select (now() at time zone (select z from tz)) as n)
  select jsonb_build_object(
    'hoje', coalesce((select sum(amount) from w where kind in ('ganho', 'ajuste') and t::date = (select n::date from now_l)), 0),
    'semana', coalesce((select sum(amount) from w where kind in ('ganho', 'ajuste') and t >= date_trunc('week', (select n from now_l))), 0),
    'mes', coalesce((select sum(amount) from w where kind in ('ganho', 'ajuste') and t >= date_trunc('month', (select n from now_l))), 0),
    'saldo', coalesce((select sum(amount) from w), 0),
    'entregas_hoje', (select count(*) from public.orders o where o.courier_id = auth.uid() and o.status = 'entregue'
                       and (o.delivered_at at time zone (select z from tz))::date = (select n::date from now_l)),
    'ofertas_abertas', (select count(*) from public.order_offers f where f.courier_id = auth.uid() and f.response is null and f.expires_at > now())
  );
$$;

do $$
declare f text;
begin
  foreach f in array array['public.expire_offers()', 'public.courier_dashboard()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function private.dispatch_order(uuid) from public, anon, authenticated;
revoke all on function private.courier_is_free(uuid) from public, anon, authenticated;

-- ─── pg_cron: vence ofertas a cada 15 s ─────────────────────────────────────
create extension if not exists pg_cron;
select cron.schedule('mf-expire-offers', '15 seconds', 'select public.expire_offers()');
