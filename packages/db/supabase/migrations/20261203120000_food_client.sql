-- MotoFreela Food · Etapa 3: pedido do cliente (vitrine com frete, cotação conferida no servidor, criação e cancelamento).
-- Preço, opções, cupom e frete são SEMPRE recalculados aqui; o app só sugere.
-- Espelha packages/core/src/foodPricing.ts.

/** Loja aberta agora: chave "aberta" + horário do dia (Brasília). Sem horários cadastrados, vale só a chave. */
create or replace function private.restaurant_open_now(r public.restaurants)
returns boolean
language sql
stable
set search_path = ''
as $$
  select r.is_open and r.status = 'ativo' and (
    jsonb_array_length(r.opening_hours) = 0 or exists (
      select 1 from jsonb_array_elements(r.opening_hours) h,
        lateral (select (now() at time zone 'America/Sao_Paulo') as t) n
      where (h ->> 'dow')::int = extract(dow from n.t)::int
        and case when (h ->> 'close')::time > (h ->> 'open')::time
                 then n.t::time >= (h ->> 'open')::time and n.t::time < (h ->> 'close')::time
                 else n.t::time >= (h ->> 'open')::time or n.t::time < (h ->> 'close')::time end
    ) or exists (
      -- Virada da meia-noite: horário de ontem que fecha depois de 00h.
      select 1 from jsonb_array_elements(r.opening_hours) h,
        lateral (select (now() at time zone 'America/Sao_Paulo') as t) n
      where (h ->> 'dow')::int = ((extract(dow from n.t)::int + 6) % 7)
        and (h ->> 'close')::time < (h ->> 'open')::time and n.t::time < (h ->> 'close')::time
    ));
$$;

/** Frete da loja até um ponto: regra da loja (fixa/distância) e grátis acima de X. */
create or replace function private.food_delivery(r public.restaurants, p_lat double precision, p_lng double precision, p_subtotal numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.addresses;
  v_km numeric;
  qt jsonb;
  v_fee numeric;
  v_free numeric := nullif(r.delivery_fee_rule ->> 'free_above', '')::numeric;
begin
  select * into a from public.addresses where id = r.address_id;
  if a.id is null or p_lat is null then
    return jsonb_build_object('distance_km', null, 'fee', null, 'quoted', null, 'eta_min', r.prep_time_min + 15);
  end if;
  v_km := greatest(0.5, round((public.haversine_km(a.lat, a.lng, p_lat, p_lng) * 1.3)::numeric, 1));
  qt := public.quote_express(r.city_id, v_km, 'M', now());
  v_fee := case when r.delivery_fee_rule ->> 'mode' = 'fixa' then coalesce((r.delivery_fee_rule ->> 'fixed')::numeric, 0)
                else (qt ->> 'total')::numeric end;
  if v_free is not null and v_free > 0 and p_subtotal >= v_free then v_fee := 0; end if;
  return jsonb_build_object('distance_km', v_km, 'fee', v_fee, 'quoted', (qt ->> 'total')::numeric,
    'eta_min', r.prep_time_min + ceil(v_km * 3)::int + 5, 'free_above', v_free, 'out_of_area', v_km > 25);
end $$;

/** Vitrine do Food (22d): lojas visíveis com aberta/fechada, frete e tempo até o ponto do cliente. */
create or replace function public.food_restaurants(p_lat double precision default null, p_lng double precision default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by (x ->> 'open_now')::boolean desc, (x ->> 'rating_avg')::numeric desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', r.id, 'slug', r.slug, 'name', r.name, 'category', r.category, 'description', r.description,
      'logo_path', r.logo_path, 'cover_path', r.cover_path, 'rating_avg', r.rating_avg, 'rating_count', r.rating_count,
      'min_order', r.min_order, 'prep_time_min', r.prep_time_min, 'is_demo', r.is_demo,
      'open_now', private.restaurant_open_now(r),
      'free_above', nullif(r.delivery_fee_rule ->> 'free_above', '')::numeric,
      'delivery', private.food_delivery(r, p_lat, p_lng, 0)
    ) x
    from public.restaurants r
    where private.restaurant_visible(r.id)
  ) t;
$$;

/**
 * Confere as linhas da sacola contra o cardápio atual e devolve a fotografia dos itens e o subtotal.
 * p_items: [{"item_id": uuid, "qty": int, "option_ids": [uuid], "notes": text}]
 */
create or replace function private.food_price_lines(p_restaurant uuid, p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  l jsonb;
  it public.menu_items;
  g public.menu_option_groups;
  v_qty int;
  v_opts uuid[];
  v_unit numeric;
  v_picked int;
  v_min int;
  v_lines jsonb := '[]'::jsonb;
  v_sub numeric := 0;
  v_chosen jsonb;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Sua sacola está vazia' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 40 then
    raise exception 'Sacola com itens demais' using errcode = '22023';
  end if;
  for l in select * from jsonb_array_elements(p_items) loop
    select * into it from public.menu_items where id = (l ->> 'item_id')::uuid and restaurant_id = p_restaurant;
    if it.id is null then
      raise exception 'Um produto da sacola não está mais no cardápio' using errcode = 'P0002';
    end if;
    if not it.is_available then
      raise exception '% está esgotado', it.name using errcode = 'P0001';
    end if;
    v_qty := coalesce((l ->> 'qty')::int, 0);
    if v_qty < 1 or v_qty > 50 then
      raise exception 'Quantidade inválida de %', it.name using errcode = '22023';
    end if;
    select coalesce(array_agg(distinct x::uuid), '{}') into v_opts from jsonb_array_elements_text(coalesce(l -> 'option_ids', '[]'::jsonb)) x;
    -- Toda opção precisa ser deste item.
    if exists (select 1 from unnest(v_opts) o where not exists (
        select 1 from public.menu_options mo join public.menu_option_groups mg on mg.id = mo.group_id
        where mo.id = o and mg.item_id = it.id)) then
      raise exception 'Opção inválida em %', it.name using errcode = '22023';
    end if;
    for g in select * from public.menu_option_groups where item_id = it.id order by position loop
      select count(*) into v_picked from public.menu_options where group_id = g.id and id = any (v_opts);
      v_min := case when g.required then greatest(1, g.min) else g.min end;
      if v_picked < v_min then
        raise exception 'Escolha % em %', lower(g.name), it.name using errcode = '22023';
      end if;
      if g.max > 0 and v_picked > g.max then
        raise exception 'Escolha até % em % (%)', g.max, lower(g.name), it.name using errcode = '22023';
      end if;
    end loop;
    if exists (select 1 from public.menu_options where id = any (v_opts) and not is_available) then
      raise exception 'Uma opção de % acabou. Escolha outra.', it.name using errcode = 'P0001';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', mo.id, 'name', mo.name, 'group', mg.name, 'price_delta', mo.price_delta)
             order by mg.position, mo.position), '[]'::jsonb),
           coalesce(sum(mo.price_delta), 0)
      into v_chosen, v_unit
    from public.menu_options mo join public.menu_option_groups mg on mg.id = mo.group_id where mo.id = any (v_opts);
    v_unit := v_unit + case when it.promo_price is not null and it.promo_price < it.price then it.promo_price else it.price end;
    v_lines := v_lines || jsonb_build_object('item_id', it.id, 'name', it.name, 'photo_path', it.photo_path, 'qty', v_qty,
      'unit_price', v_unit, 'line_total', v_unit * v_qty, 'options', v_chosen,
      'notes', nullif(left(trim(coalesce(l ->> 'notes', '')), 140), ''));
    v_sub := v_sub + v_unit * v_qty;
  end loop;
  return jsonb_build_object('lines', v_lines, 'subtotal', v_sub);
end $$;

/** Cupom para este cliente e pedido: devolve o desconto ou o motivo de não valer. */
create or replace function private.food_coupon(p_code text, p_profile uuid, p_restaurant uuid, p_subtotal numeric, p_delivery numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.reward_coupons;
  v_used int;
  v_disc numeric := 0;
  v_ship numeric := 0;
begin
  select * into c from public.reward_coupons where code = upper(trim(p_code)) and active;
  if c.id is null then return jsonb_build_object('error', 'Cupom não encontrado'); end if;
  if (c.starts_at is not null and now() < c.starts_at) or (c.ends_at is not null and now() > c.ends_at) then
    return jsonb_build_object('error', 'Cupom fora do prazo');
  end if;
  if c.restaurant_id is not null and c.restaurant_id <> p_restaurant then
    return jsonb_build_object('error', 'Este cupom é de outra loja');
  end if;
  if c.restricted and not exists (select 1 from public.reward_coupon_grants where coupon_id = c.id and profile_id = p_profile) then
    return jsonb_build_object('error', 'Este cupom não está disponível para sua conta');
  end if;
  if c.first_order_only and exists (select 1 from public.food_orders where customer_id = p_profile
      and status not in ('recusado', 'cancelado')) then
    return jsonb_build_object('error', 'Cupom só para o primeiro pedido');
  end if;
  select count(*) into v_used from public.reward_coupon_uses where coupon_id = c.id and profile_id = p_profile;
  if v_used >= c.usage_limit_per_user then return jsonb_build_object('error', 'Você já usou este cupom'); end if;
  if p_subtotal < c.min_order then
    return jsonb_build_object('error', format('Pedido mínimo do cupom: R$ %s', replace(to_char(c.min_order, 'FM999990.00'), '.', ',')));
  end if;
  if c.type = 'frete' then
    v_ship := coalesce(p_delivery, 0);
  elsif c.type = 'valor' then
    v_disc := least(c.value, p_subtotal);
  else
    v_disc := least(round(p_subtotal * least(c.value, 100) / 100, 2), p_subtotal);
  end if;
  return jsonb_build_object('id', c.id, 'code', c.code, 'type', c.type, 'discount', v_disc, 'delivery_discount', v_ship,
    'description', c.description);
end $$;

/** Cotação da sacola e do checkout (23b/23c). Endereço e cupom são opcionais. */
create or replace function public.food_quote(p_restaurant uuid, p_items jsonb, p_dropoff jsonb default null, p_coupon text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.restaurants;
  pl jsonb;
  v_lat double precision;
  v_lng double precision;
  dl jsonb;
  cp jsonb := null;
  v_sub numeric;
  v_fee numeric;
  v_disc numeric := 0;
  v_ship numeric := 0;
begin
  select * into r from public.restaurants where id = p_restaurant;
  if r.id is null or not private.restaurant_visible(r.id) then
    raise exception 'Loja indisponível' using errcode = 'P0002';
  end if;
  pl := private.food_price_lines(r.id, p_items);
  v_sub := (pl ->> 'subtotal')::numeric;
  if p_dropoff is not null then
    if nullif(p_dropoff ->> 'address_id', '') is not null then
      select lat, lng into v_lat, v_lng from public.addresses
      where id = (p_dropoff ->> 'address_id')::uuid and owner_profile_id = auth.uid();
    else
      v_lat := (p_dropoff ->> 'lat')::double precision;
      v_lng := (p_dropoff ->> 'lng')::double precision;
    end if;
  end if;
  dl := private.food_delivery(r, v_lat, v_lng, v_sub);
  v_fee := (dl ->> 'fee')::numeric;
  if nullif(trim(coalesce(p_coupon, '')), '') is not null and auth.uid() is not null then
    cp := private.food_coupon(p_coupon, auth.uid(), r.id, v_sub, coalesce(v_fee, 0));
    if cp ? 'id' then
      v_disc := (cp ->> 'discount')::numeric;
      v_ship := (cp ->> 'delivery_discount')::numeric;
    end if;
  end if;
  return jsonb_build_object(
    'lines', pl -> 'lines',
    'subtotal', v_sub,
    'delivery_fee', v_fee,
    'delivery_discount', v_ship,
    'discount_coupon', v_disc,
    'total', case when v_fee is null then null else greatest(0, v_sub + v_fee - v_ship - v_disc) end,
    'coupon', cp,
    'min_order', r.min_order,
    'below_min', v_sub < r.min_order,
    'open_now', private.restaurant_open_now(r),
    'distance_km', dl -> 'distance_km',
    'out_of_area', coalesce((dl ->> 'out_of_area')::boolean, false),
    'eta_min', dl -> 'eta_min'
  );
end $$;

/** Cria o pedido do Food (status 'novo'): a loja tem o prazo configurado para aceitar. */
create or replace function public.food_order_create(
  p_restaurant uuid,
  p_items jsonb,
  p_dropoff jsonb,
  p_payment_method public.payment_method default 'pix',
  p_notes text default null,
  p_coupon text default null
)
returns public.food_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.restaurants;
  q jsonb;
  v_city uuid;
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
  select * into r from public.restaurants where id = p_restaurant for share;
  if r.id is null or not private.restaurant_visible(r.id) then
    raise exception 'Loja indisponível' using errcode = 'P0002';
  end if;
  if not private.restaurant_open_now(r) then
    raise exception '% está fechada agora', r.name using errcode = 'P0001';
  end if;
  -- Um pedido aguardando a loja por vez, para evitar toque duplo.
  if exists (select 1 from public.food_orders where customer_id = auth.uid() and restaurant_id = r.id and status = 'novo'
      and created_at > now() - interval '2 minutes') then
    raise exception 'Você acabou de fazer um pedido nesta loja. Aguarde a confirmação.' using errcode = 'P0001';
  end if;
  v_city := r.city_id;
  v_drop := private.resolve_order_address(p_dropoff, v_city);
  q := public.food_quote(r.id, p_items, jsonb_build_object('address_id', v_drop), p_coupon);
  if (q ->> 'below_min')::boolean then
    raise exception 'Pedido mínimo desta loja: R$ %', replace(to_char(r.min_order, 'FM999990.00'), '.', ',') using errcode = 'P0001';
  end if;
  if (q ->> 'out_of_area')::boolean then
    raise exception 'Seu endereço está fora da área de entrega desta loja' using errcode = 'P0001';
  end if;
  if q ->> 'delivery_fee' is null then
    raise exception 'Não foi possível calcular a entrega para este endereço' using errcode = 'P0001';
  end if;
  if nullif(trim(coalesce(p_coupon, '')), '') is not null and not ((q -> 'coupon') ? 'id') then
    raise exception '%', coalesce(q -> 'coupon' ->> 'error', 'Cupom inválido') using errcode = 'P0001';
  end if;
  v_status := case when p_payment_method = 'dinheiro' then 'pendente'
                   when private.payments_live() then 'pendente' else 'pago' end::public.payment_status;

  insert into public.food_orders (restaurant_id, customer_id, dropoff_address_id, items, subtotal, delivery_fee, delivery_discount,
    discount_coupon, coupon_id, total, payment_method, payment_status, notes, accept_deadline)
  values (r.id, auth.uid(), v_drop, q -> 'lines', (q ->> 'subtotal')::numeric, (q ->> 'delivery_fee')::numeric,
    (q ->> 'delivery_discount')::numeric, (q ->> 'discount_coupon')::numeric, nullif(q -> 'coupon' ->> 'id', '')::uuid,
    (q ->> 'total')::numeric, p_payment_method, v_status, nullif(left(trim(coalesce(p_notes, '')), 300), ''),
    now() + make_interval(mins => v_deadline))
  returning * into f;

  if f.coupon_id is not null then
    insert into public.reward_coupon_uses (coupon_id, profile_id, food_order_id) values (f.coupon_id, auth.uid(), f.id);
  end if;
  insert into public.food_order_events (food_order_id, status, actor_id) values (f.id, 'novo', auth.uid());
  return f;
end $$;

/** Cliente cancela enquanto a loja ainda não começou o preparo: estorna tudo e libera o cupom. */
create or replace function public.food_order_cancel(p_order uuid, p_reason text default null)
returns public.food_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
begin
  select * into f from public.food_orders where id = p_order for update;
  if f.id is null or f.customer_id <> auth.uid() then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  if f.status not in ('novo', 'aceito') then
    raise exception 'A loja já começou o preparo. Fale com o suporte para cancelar.' using errcode = 'P0001';
  end if;
  update public.food_orders set status = 'cancelado', cancelled_by = auth.uid(),
    cancel_reason = coalesce(nullif(trim(p_reason), ''), 'Cancelado pelo cliente'),
    payment_status = case when payment_status = 'pago' then 'estornado' else payment_status end::public.payment_status
  where id = f.id returning * into f;
  delete from public.reward_coupon_uses where food_order_id = f.id;
  insert into public.food_order_events (food_order_id, status, actor_id, note) values (f.id, 'cancelado', auth.uid(), f.cancel_reason);
  return f;
end $$;

/** Último pedido do cliente (Pedir de novo): os itens voltam para a sacola e são recotados. */
create or replace function public.food_last_orders(p_limit int default 5)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', f.id, 'code', f.code, 'restaurant_id', r.id, 'slug', r.slug, 'restaurant', r.name,
      'logo_path', r.logo_path, 'items', f.items, 'total', f.total, 'status', f.status, 'created_at', f.created_at) x
    from public.food_orders f join public.restaurants r on r.id = f.restaurant_id
    where f.customer_id = auth.uid() and f.status not in ('recusado', 'cancelado') and private.restaurant_visible(r.id)
    order by f.created_at desc limit least(greatest(p_limit, 1), 20)
  ) t;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.food_quote(uuid, jsonb, jsonb, text)',
    'public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text)',
    'public.food_order_cancel(uuid, text)', 'public.food_last_orders(int)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
-- A vitrine também abre sem login (cardápio online).
revoke all on function public.food_restaurants(double precision, double precision) from public;
grant execute on function public.food_restaurants(double precision, double precision) to anon, authenticated;
revoke all on function private.food_delivery(public.restaurants, double precision, double precision, numeric) from public;
grant execute on function private.food_delivery(public.restaurants, double precision, double precision, numeric) to anon, authenticated;
grant execute on function private.restaurant_open_now(public.restaurants) to anon, authenticated;
revoke all on function private.food_price_lines(uuid, jsonb) from public, anon, authenticated;
revoke all on function private.food_coupon(text, uuid, uuid, numeric, numeric) from public, anon, authenticated;
