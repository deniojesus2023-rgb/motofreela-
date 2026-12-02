-- Rewards · Etapa 6: resgate de prêmios, Meus benefícios, pontos no checkout e entrega grátis do nível.
--
-- Ordem dos descontos no Food: cupom OU prêmio resgatado, entrega grátis do nível, e por último os pontos.
-- O total nunca fica abaixo de zero. Tudo é recalculado no servidor ao criar o pedido.

alter table public.food_orders add column if not exists tier_free_delivery boolean not null default false;

-- Prêmios de comida apontam para os produtos da loja que valem (1 unidade, sem adicionais).
update public.reward_prizes p set benefit = jsonb_build_object('type', 'item', 'item_ids', (
    select coalesce(jsonb_agg(m.id), '[]'::jsonb) from public.menu_items m
    where m.restaurant_id = p.partner_restaurant_id and m.name = any (v.items)))
from (values ('Brasa Clássico', array['Brasa Clássico']),
             ('Pizza grande Calabresa', array['Calabresa G']),
             ('Açaí 500 ml', array['Açaí 500 ml'])) v(prize, items)
where p.name = v.prize and p.category = 'comida' and p.benefit is null;

/** Código de resgate único no formato MF-RW-XXXX (sem 0/O/1/I/L). */
create or replace function private.reward_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_chars text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text;
begin
  loop
    v_code := 'MF-RW-' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '')
                           from generate_series(1, 4));
    exit when not exists (select 1 from public.reward_redemptions where code = v_code);
  end loop;
  return v_code;
end $$;

/** Resgata um prêmio: debita os pontos, baixa o estoque e gera o código. */
create or replace function public.rewards_redeem(p_prize uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.reward_prizes;
  a public.reward_accounts;
  v_id uuid := gen_random_uuid();
  v_code text;
  v_exp timestamptz;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  perform private.reward_refresh(auth.uid());
  -- Trava a conta: dois resgates ao mesmo tempo não gastam o mesmo saldo.
  select * into a from public.reward_accounts where profile_id = auth.uid() for update;
  select * into p from public.reward_prizes where id = p_prize for update;
  if p.id is null or not p.active then raise exception 'Prêmio indisponível' using errcode = 'P0002'; end if;
  if p.stock is not null and p.stock <= 0 then raise exception 'Este prêmio esgotou' using errcode = 'P0001'; end if;
  if a.balance < p.points_cost then
    raise exception 'Faltam % pts para este prêmio', p.points_cost - a.balance using errcode = 'P0001';
  end if;
  v_code := private.reward_code();
  v_exp := now() + make_interval(days => p.validity_days);
  insert into public.reward_redemptions (id, profile_id, prize_id, points, code, expires_at)
  values (v_id, auth.uid(), p.id, p.points_cost, v_code, v_exp);
  if p.stock is not null then update public.reward_prizes set stock = stock - 1 where id = p.id; end if;
  perform private.reward_post(auth.uid(), 'usado', -p.points_cost, 'resgate', v_id::text, 'resgate:' || v_id,
    'Resgate ' || p.name);
  return jsonb_build_object('id', v_id, 'code', v_code, 'expires_at', v_exp, 'name', p.name,
    'balance', (select balance from public.reward_accounts where profile_id = auth.uid()));
end $$;

/** Meus prêmios resgatados (vencidos aparecem como expirados). */
create or replace function public.my_redemptions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'code', d.code, 'points', d.points, 'created_at', d.created_at, 'expires_at', d.expires_at,
    'status', case when d.status = 'ativo' and d.expires_at < now() then 'expirado' else d.status end,
    'used_at', d.used_at, 'prize_id', p.id, 'name', p.name, 'category', p.category, 'photo_path', p.photo_path,
    'partner', coalesce(r.name, p.partner_name), 'restaurant_slug', r.slug, 'benefit', p.benefit)
    order by (d.status = 'ativo' and d.expires_at >= now()) desc, d.created_at desc), '[]'::jsonb)
  from public.reward_redemptions d
  join public.reward_prizes p on p.id = d.prize_id
  left join public.restaurants r on r.id = p.partner_restaurant_id
  where d.profile_id = auth.uid();
$$;

/** Valor de um prêmio resgatado neste pedido (ou o motivo de não valer). */
create or replace function private.food_redemption(
  p_redemption uuid, p_profile uuid, p_restaurant uuid, p_items jsonb, p_subtotal numeric, p_fee numeric, p_km numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d public.reward_redemptions;
  p public.reward_prizes;
  v_type text;
  v_price numeric;
begin
  select * into d from public.reward_redemptions where id = p_redemption and profile_id = p_profile;
  if d.id is null then return jsonb_build_object('error', 'Prêmio não encontrado'); end if;
  select * into p from public.reward_prizes where id = d.prize_id;
  if d.status <> 'ativo' or d.expires_at < now() then
    return jsonb_build_object('error', 'Este prêmio já foi usado ou venceu');
  end if;
  v_type := p.benefit ->> 'type';
  if v_type = 'frete' then
    if p_km is not null and (p.benefit ->> 'max_km') is not null and p_km > (p.benefit ->> 'max_km')::numeric then
      return jsonb_build_object('error', format('Entrega grátis vale até %s km', p.benefit ->> 'max_km'));
    end if;
    return jsonb_build_object('id', d.id, 'code', d.code, 'name', p.name, 'type', 'frete',
      'discount', 0, 'delivery_discount', coalesce(p_fee, 0));
  elsif v_type = 'valor' then
    if p_subtotal < coalesce((p.benefit ->> 'min_order')::numeric, 0) then
      return jsonb_build_object('error', format('Pedido mínimo do prêmio: R$ %s',
        replace(to_char((p.benefit ->> 'min_order')::numeric, 'FM999990.00'), '.', ',')));
    end if;
    return jsonb_build_object('id', d.id, 'code', d.code, 'name', p.name, 'type', 'valor',
      'discount', least((p.benefit ->> 'value')::numeric, p_subtotal), 'delivery_discount', 0);
  elsif v_type = 'item' then
    if p.partner_restaurant_id is distinct from p_restaurant then
      return jsonb_build_object('error', format('Este prêmio é da loja %s',
        (select name from public.restaurants where id = p.partner_restaurant_id)));
    end if;
    -- 1 unidade do produto, pelo preço base (adicionais continuam cobrados).
    select min(case when m.promo_price is not null and m.promo_price < m.price then m.promo_price else m.price end)
      into v_price
    from jsonb_array_elements(p_items) l
    join public.menu_items m on m.id = (l ->> 'item_id')::uuid
    where (p.benefit -> 'item_ids') ? (l ->> 'item_id');
    if v_price is null then
      return jsonb_build_object('error', format('Adicione 1 %s à sacola para usar o prêmio', p.name));
    end if;
    return jsonb_build_object('id', d.id, 'code', d.code, 'name', p.name, 'type', 'item',
      'discount', least(v_price, p_subtotal), 'delivery_discount', 0);
  end if;
  return jsonb_build_object('error', 'Este prêmio não é usado no Food');
end $$;

/** Entrega grátis do nível: quantas restam no mês (horário de Brasília). */
create or replace function private.tier_delivery_status(p_profile uuid, p_subtotal numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t public.reward_tiers;
  v_used int;
  v_month timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  t := private.reward_tier_of(p_profile);
  select count(*) into v_used from public.food_orders
  where customer_id = p_profile and tier_free_delivery and created_at >= v_month and status not in ('recusado', 'cancelado');
  return jsonb_build_object('tier', t.name, 'quota', t.free_deliveries_month, 'used', v_used,
    'min_order', t.free_delivery_min_order,
    'eligible', case
      when t.free_deliveries_month is null then p_subtotal >= coalesce(t.free_delivery_min_order, 0)
      else v_used < t.free_deliveries_month end);
end $$;

drop function if exists public.food_quote(uuid, jsonb, jsonb, text);
drop function if exists public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text);

/**
 * Cotação da sacola e do checkout (23b/23c) com Rewards.
 * p_points: pontos que a pessoa quer usar (o servidor limita ao máximo permitido).
 * p_tier_delivery: aplicar a entrega grátis do nível, se houver.
 */
create or replace function public.food_quote(
  p_restaurant uuid, p_items jsonb, p_dropoff jsonb default null, p_coupon text default null,
  p_redemption uuid default null, p_points int default null, p_tier_delivery boolean default true)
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
  rd jsonb := null;
  td jsonb := null;
  rule public.reward_rules;
  acc public.reward_accounts;
  v_sub numeric;
  v_fee numeric;
  v_disc numeric := 0;
  v_ship numeric := 0;
  v_tier_free boolean := false;
  v_base numeric;
  v_max_pts int := 0;
  v_pts int := 0;
  v_pts_disc numeric := 0;
  v_pts_err text;
  v_uid uuid := auth.uid();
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
      where id = (p_dropoff ->> 'address_id')::uuid and owner_profile_id = v_uid;
    else
      v_lat := (p_dropoff ->> 'lat')::double precision;
      v_lng := (p_dropoff ->> 'lng')::double precision;
    end if;
  end if;
  dl := private.food_delivery(r, v_lat, v_lng, v_sub);
  v_fee := (dl ->> 'fee')::numeric;

  if v_uid is not null then
    -- 1) Cupom ou prêmio (um por pedido).
    if nullif(trim(coalesce(p_coupon, '')), '') is not null and p_redemption is not null then
      cp := jsonb_build_object('error', 'Use um cupom ou um prêmio por pedido');
    elsif nullif(trim(coalesce(p_coupon, '')), '') is not null then
      cp := private.food_coupon(p_coupon, v_uid, r.id, v_sub, coalesce(v_fee, 0));
      if cp ? 'id' then
        v_disc := (cp ->> 'discount')::numeric;
        v_ship := (cp ->> 'delivery_discount')::numeric;
      end if;
    elsif p_redemption is not null then
      rd := private.food_redemption(p_redemption, v_uid, r.id, p_items, v_sub, v_fee, (dl ->> 'distance_km')::numeric);
      if rd ? 'id' then
        v_disc := (rd ->> 'discount')::numeric;
        v_ship := (rd ->> 'delivery_discount')::numeric;
      end if;
    end if;

    -- 2) Entrega grátis do nível (quando nada já zerou a entrega).
    td := private.tier_delivery_status(v_uid, v_sub);
    if coalesce(p_tier_delivery, true) and (td ->> 'eligible')::boolean and coalesce(v_fee, 0) > 0 and v_ship = 0 then
      v_ship := v_fee;
      v_tier_free := true;
    end if;

    -- 3) Pontos: mínimo, saldo e no máximo X% do subtotal, sem passar do que sobrou.
    rule := private.reward_rule_current();
    select * into acc from public.reward_accounts where profile_id = v_uid;
    v_base := greatest(0, v_sub + coalesce(v_fee, 0) - v_ship - v_disc);
    v_max_pts := least(coalesce(acc.balance, 0),
      floor(least(v_sub * rule.max_points_pct_order / 100, v_base) * 100 / rule.redeem_value_cents_per_point)::int);
    if v_max_pts < rule.min_points_redeem then v_max_pts := 0; end if;
    if coalesce(p_points, 0) > 0 then
      if p_points < rule.min_points_redeem then
        v_pts_err := format('Use a partir de %s pontos', rule.min_points_redeem);
      elsif v_max_pts = 0 then
        v_pts_err := 'Pontos insuficientes para este pedido';
      else
        v_pts := least(p_points, v_max_pts);
        v_pts_disc := round(v_pts * rule.redeem_value_cents_per_point / 100, 2);
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'lines', pl -> 'lines',
    'subtotal', v_sub,
    'delivery_fee', v_fee,
    'delivery_discount', v_ship,
    'discount_coupon', v_disc,
    'discount_points', v_pts_disc,
    'total', case when v_fee is null then null else greatest(0, v_sub + v_fee - v_ship - v_disc - v_pts_disc) end,
    'coupon', cp,
    'redemption', rd,
    'min_order', r.min_order,
    'below_min', v_sub < r.min_order,
    'open_now', private.restaurant_open_now(r),
    'distance_km', dl -> 'distance_km',
    'out_of_area', coalesce((dl ->> 'out_of_area')::boolean, false),
    'eta_min', dl -> 'eta_min',
    'rewards', case when v_uid is null then null else jsonb_build_object(
      'balance', coalesce(acc.balance, 0),
      'tier', td ->> 'tier',
      'multiplier', (private.reward_tier_of(v_uid)).multiplier,
      'earn', private.reward_points_for(v_uid, v_sub),
      'max_points', v_max_pts,
      'min_points', rule.min_points_redeem,
      'cents_per_point', rule.redeem_value_cents_per_point,
      'points_used', v_pts,
      'points_error', v_pts_err,
      'tier_delivery', td || jsonb_build_object('applied', v_tier_free)) end
  );
end $$;

/** Cria o pedido do Food (status 'novo') com cupom/prêmio, entrega do nível e pontos. */
create or replace function public.food_order_create(
  p_restaurant uuid,
  p_items jsonb,
  p_dropoff jsonb,
  p_payment_method public.payment_method default 'pix',
  p_notes text default null,
  p_coupon text default null,
  p_redemption uuid default null,
  p_points int default null,
  p_tier_delivery boolean default true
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
  return f;
end $$;

-- Pontos usados no pedido: debitados ao criar; devolvidos (estorno) e prêmio reativado se a loja recusar ou o pedido for cancelado.
create or replace function private.food_points_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_rule public.reward_rules;
  v_tier public.reward_tiers;
  v_exp timestamptz;
begin
  select name into v_name from public.restaurants where id = new.restaurant_id;
  v_rule := private.reward_rule_current();
  if tg_op = 'INSERT' then
    if new.points_used > 0 then
      perform private.reward_post(new.customer_id, 'usado', -new.points_used, 'checkout', new.id::text,
        'food:' || new.id || ':pontos', 'Desconto no pedido ' || v_name);
    end if;
    if new.points_earned > 0 then
      perform private.reward_post(new.customer_id, 'pendente', new.points_earned, 'pedido_food', new.id::text,
        'food:' || new.id || ':pendente', 'Pedido ' || v_name);
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'entregue' and new.points_earned > 0 then
      v_tier := private.reward_tier_of(new.customer_id);
      v_exp := case when v_tier.points_expire then now() + make_interval(months => v_rule.expiry_months) end;
      perform private.reward_post(new.customer_id, 'pendente', -new.points_earned, 'pedido_food', new.id::text,
        'food:' || new.id || ':pendente-sai', 'Pedido ' || v_name || ' entregue');
      perform private.reward_post(new.customer_id, 'recebido', new.points_earned, 'pedido_food', new.id::text,
        'food:' || new.id || ':recebido', 'Pedido ' || v_name, v_exp);
    elsif new.status in ('recusado', 'cancelado') and old.status <> 'entregue' then
      if new.points_earned > 0 then
        perform private.reward_post(new.customer_id, 'pendente', -new.points_earned, 'pedido_food', new.id::text,
          'food:' || new.id || ':pendente-sai', 'Pedido ' || v_name || ' cancelado');
      end if;
      if new.points_used > 0 then
        perform private.reward_post(new.customer_id, 'estorno', new.points_used, 'checkout', new.id::text,
          'food:' || new.id || ':pontos-estorno', 'Pontos devolvidos · pedido ' || v_name,
          now() + make_interval(months => v_rule.expiry_months));
      end if;
      if new.redemption_id is not null then
        update public.reward_redemptions set status = 'ativo', used_order_id = null, used_at = null
        where id = new.redemption_id and status = 'usado' and used_order_id = new.id;
      end if;
    end if;
  end if;
  return new;
end $$;

-- Lista de pedidos da loja: mostra o prêmio do Rewards (código) e o desconto em pontos.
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
        'reward', case when rp.id is null then null else
          jsonb_build_object('code', rd.code, 'name', rp.name, 'type', rp.benefit ->> 'type') end,
        'discounts', f.discount_coupon + f.discount_points,
        'delivery', case when o.id is null then null else jsonb_build_object(
          'status', o.status, 'courier', split_part(cp.full_name, ' ', 1), 'courier_phone', cp.phone,
          'plate', (select v.plate from public.courier_vehicles v where v.courier_id = o.courier_id order by v.created_at desc limit 1)) end
      ) x
      from public.food_orders f
      join public.profiles p on p.id = f.customer_id
      join public.addresses a on a.id = f.dropoff_address_id
      left join public.orders o on o.id = f.delivery_order_id
      left join public.profiles cp on cp.id = o.courier_id
      left join public.reward_redemptions rd on rd.id = f.redemption_id
      left join public.reward_prizes rp on rp.id = rd.prize_id
      where f.restaurant_id = p_restaurant
        and (f.status in ('novo', 'aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito')
             or f.created_at > now() - interval '18 hours')
    ) t), '[]'::jsonb) end;
$$;

/** Loja confere um código de prêmio (balcão ou pedido). Só prêmios desta loja. */
create or replace function public.restaurant_redemption_check(p_restaurant uuid, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if not private.is_restaurant_member(p_restaurant) then
    raise exception 'Sem acesso a esta loja' using errcode = '42501';
  end if;
  select jsonb_build_object('code', d.code, 'name', p.name,
      'status', case when d.status = 'ativo' and d.expires_at < now() then 'expirado' else d.status end,
      'expires_at', d.expires_at, 'used_at', d.used_at,
      'customer', split_part(coalesce(nullif(pr.full_name, ''), 'Cliente'), ' ', 1),
      'order_code', (select code from public.food_orders where id = d.used_order_id))
    into v
  from public.reward_redemptions d
  join public.reward_prizes p on p.id = d.prize_id
  join public.profiles pr on pr.id = d.profile_id
  where d.code = upper(trim(p_code)) and p.partner_restaurant_id = p_restaurant;
  if v is null then raise exception 'Código não encontrado para esta loja' using errcode = 'P0002'; end if;
  return v;
end $$;

/** Loja confirma o uso do prêmio no balcão. */
create or replace function public.restaurant_redemption_use(p_restaurant uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.reward_redemptions;
begin
  if not private.is_restaurant_member(p_restaurant) then
    raise exception 'Sem acesso a esta loja' using errcode = '42501';
  end if;
  select d0.* into d from public.reward_redemptions d0
  join public.reward_prizes p on p.id = d0.prize_id
  where d0.code = upper(trim(p_code)) and p.partner_restaurant_id = p_restaurant
  for update of d0;
  if d.id is null then raise exception 'Código não encontrado para esta loja' using errcode = 'P0002'; end if;
  if d.status <> 'ativo' or d.expires_at < now() then
    raise exception 'Este prêmio já foi usado ou venceu' using errcode = 'P0001';
  end if;
  update public.reward_redemptions set status = 'usado', used_at = now() where id = d.id;
  return public.restaurant_redemption_check(p_restaurant, p_code);
end $$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'public.rewards_redeem(uuid)', 'public.my_redemptions()',
    'public.food_quote(uuid, jsonb, jsonb, text, uuid, int, boolean)',
    'public.food_order_create(uuid, jsonb, jsonb, public.payment_method, text, text, uuid, int, boolean)',
    'public.restaurant_redemption_check(uuid, text)', 'public.restaurant_redemption_use(uuid, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
revoke all on function private.reward_code() from public, anon, authenticated;
revoke all on function private.food_redemption(uuid, uuid, uuid, jsonb, numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function private.tier_delivery_status(uuid, numeric) from public, anon, authenticated;
