-- MotoFreela · Início do entregador: áreas com mais pedidos e "próximo pedido" no fim da entrega.

/**
 * Pode receber oferta da retirada (lat, lng)?
 * Livre, ou terminando a única entrega em andamento: já a caminho do destino, a até 1,2 km dele,
 * e a nova retirada a até 2,5 km desse destino. Só um pedido na fila.
 */
create or replace function private.courier_can_take(p_courier uuid, p_lat numeric, p_lng numeric)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.courier_is_free(p_courier) or exists (
    select 1
    from public.orders x
    join public.addresses d on d.id = x.dropoff_address_id
    join public.couriers c on c.profile_id = p_courier
    where x.courier_id = p_courier
      and x.status = 'em_transito'
      and c.last_lat is not null
      and public.haversine_km(c.last_lat, c.last_lng, d.lat, d.lng) <= 1.2
      and public.haversine_km(d.lat, d.lng, p_lat, p_lng) <= 2.5
      and (select count(*) from public.orders y where y.courier_id = p_courier
             and y.status in ('aceita', 'a_caminho_retirada', 'coletado', 'em_transito')) = 1
  );
$$;
revoke all on function private.courier_can_take(uuid, numeric, numeric) from public, anon, authenticated;

create or replace function private.dispatch_order(p_order uuid)
returns integer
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
      and private.courier_can_take(c.profile_id, a.lat, a.lng)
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
revoke all on function private.dispatch_order(uuid) from public, anon, authenticated;

/**
 * Áreas com mais pedidos na última hora, na cidade do entregador.
 * Só números agrupados (quadrados de ~1 km), sem endereço de ninguém. Até 4 áreas, com 2+ pedidos.
 */
create or replace function public.demand_zones()
returns table (lat numeric, lng numeric, pedidos int)
language sql
stable
security definer
set search_path = ''
as $$
  select round(avg(a.lat)::numeric, 4), round(avg(a.lng)::numeric, 4), count(*)::int
  from public.orders o
  join public.addresses a on a.id = o.pickup_address_id
  join public.profiles me on me.id = auth.uid()
  where me.role = 'motoboy'
    and o.city_id = me.city_id
    and o.created_at > now() - interval '60 minutes'
    and o.status <> 'cancelada'
    and a.lat is not null
  group by round(a.lat::numeric, 2), round(a.lng::numeric, 2)
  having count(*) >= 2
  order by count(*) desc
  limit 4;
$$;
revoke all on function public.demand_zones() from public, anon;
grant execute on function public.demand_zones() to authenticated;
