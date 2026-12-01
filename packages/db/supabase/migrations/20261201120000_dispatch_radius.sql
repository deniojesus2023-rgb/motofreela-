-- MotoFreela · raio máximo do despacho: só recebe a oferta quem está perto da retirada.
-- Antes, um parceiro da cidade online a centenas de km (ex.: viajando) podia receber oferta.

insert into private.settings (key, value) values ('dispatch_radius_km', '15'::jsonb)
on conflict (key) do nothing;

/** Raio máximo (km) entre o parceiro e a retirada para receber oferta. Padrão 15. */
create or replace function private.dispatch_radius_km()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::numeric from private.settings where key = 'dispatch_radius_km'), 15);
$$;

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
    where c.online and c.status = 'aprovado' and c.last_lat is not null and p.city_id = o.city_id
      and public.haversine_km(c.last_lat, c.last_lng, a.lat, a.lng) <= v_radius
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

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
begin
  perform private.require_admin('super_admin');
  if p_key not in ('simulation', 'payout_fee', 'payout_min', 'payments_live', 'dispatch_radius_km') then
    raise exception 'Configuração desconhecida' using errcode = '22023';
  end if;
  if p_key = 'dispatch_radius_km' and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 1 and 100) then
    raise exception 'O raio deve ficar entre 1 e 100 km' using errcode = '22023';
  end if;
  select value into v_old from private.settings where key = p_key;
  insert into private.settings (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'update', 'settings', p_key, jsonb_build_object(p_key, jsonb_build_object('de', v_old, 'para', p_value)));
end $$;
