-- Rewards · Etapa 5: extrato de pontos (pendente → recebido), saldo em cache e resumo para o app.
--
-- Extrato imutável, sempre com sinal:
--   pendente +N ao criar o pedido do Food; pendente −N quando entrega (e entra recebido +N) ou cancela.
--   saldo = soma de tudo que não é pendente; pendente = soma dos pendentes.
-- Cada lançamento tem idem_key única: repetir a operação não lança de novo.

/** Regra de pontos em vigor (a versão mais nova já válida). */
create or replace function private.reward_rule_current()
returns public.reward_rules
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.reward_rules where valid_from <= now() order by valid_from desc limit 1;
$$;

/** Nível atual da pessoa (Bronze quando ainda não tem conta). */
create or replace function private.reward_tier_of(p_profile uuid)
returns public.reward_tiers
language sql
stable
security definer
set search_path = ''
as $$
  select t.* from public.reward_tiers t
  where t.id = coalesce((select tier_id from public.reward_accounts where profile_id = p_profile),
                        (select id from public.reward_tiers order by min_points_12m limit 1));
$$;

/** Recalcula o cache da conta a partir do extrato. O nível só sobe aqui; descer é no cron diário. */
create or replace function private.reward_refresh(p_profile uuid)
returns public.reward_accounts
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.reward_accounts;
  v_balance int;
  v_pending int;
  v_lifetime int;
  v_12m int;
  v_tier uuid;
begin
  select coalesce(sum(amount) filter (where kind <> 'pendente'), 0),
         coalesce(sum(amount) filter (where kind = 'pendente'), 0),
         coalesce(sum(amount) filter (where kind in ('recebido', 'ajuste') and amount > 0), 0),
         coalesce(sum(amount) filter (where kind = 'recebido' and amount > 0 and created_at > now() - interval '12 months'), 0)
    into v_balance, v_pending, v_lifetime, v_12m
  from public.reward_ledger where profile_id = p_profile;

  select id into v_tier from public.reward_tiers where min_points_12m <= v_12m order by min_points_12m desc limit 1;
  insert into public.reward_accounts as ra (profile_id, balance, pending, lifetime, points_12m, tier_id, updated_at)
  values (p_profile, v_balance, v_pending, v_lifetime, v_12m, v_tier, now())
  on conflict (profile_id) do update set
    balance = excluded.balance, pending = excluded.pending, lifetime = excluded.lifetime,
    points_12m = excluded.points_12m, updated_at = now(),
    tier_id = case
      when ra.tier_id is null then excluded.tier_id
      when (select min_points_12m from public.reward_tiers where id = excluded.tier_id)
         > (select min_points_12m from public.reward_tiers where id = ra.tier_id) then excluded.tier_id
      else ra.tier_id end
  returning * into a;
  return a;
end $$;

/** Lança no extrato (idempotente pela chave) e atualiza o cache. Devolve true se lançou agora. */
create or replace function private.reward_post(
  p_profile uuid, p_kind text, p_amount int, p_source text, p_ref text, p_idem text, p_description text,
  p_expires_at timestamptz default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if p_amount = 0 then return false; end if;
  insert into public.reward_ledger (profile_id, kind, amount, source, ref_id, idem_key, description, expires_at)
  values (p_profile, p_kind, p_amount, p_source, p_ref, p_idem, p_description, p_expires_at)
  on conflict (idem_key) do nothing
  returning id into v_id;
  if v_id is null then return false; end if;
  perform private.reward_refresh(p_profile);
  return true;
end $$;

/** Pontos de um pedido: floor(subtotal × pontos por real × multiplicador do nível). Igual a core/rewards.ts. */
create or replace function private.reward_points_for(p_profile uuid, p_subtotal numeric)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, floor(round(p_subtotal * 100) * r.points_per_real * t.multiplier / 100 + 0.000001))::int
  from private.reward_rule_current() r, private.reward_tier_of(p_profile) t;
$$;

-- Pedido criado: grava os pontos que vai ganhar.
create or replace function private.food_points_on_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.points_earned := coalesce(private.reward_points_for(new.customer_id, new.subtotal), 0);
  return new;
end $$;

drop trigger if exists food_orders_points_set on public.food_orders;
create trigger food_orders_points_set before insert on public.food_orders
  for each row execute function private.food_points_on_insert();

-- Depois de criado: pendente +N. Na entrega: sai do pendente e entra recebido com validade. Cancelado: sai do pendente.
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
  if new.points_earned <= 0 then return new; end if;
  select name into v_name from public.restaurants where id = new.restaurant_id;
  if tg_op = 'INSERT' then
    perform private.reward_post(new.customer_id, 'pendente', new.points_earned, 'pedido_food', new.id::text,
      'food:' || new.id || ':pendente', 'Pedido ' || v_name);
  elsif new.status is distinct from old.status then
    if new.status = 'entregue' then
      v_rule := private.reward_rule_current();
      v_tier := private.reward_tier_of(new.customer_id);
      v_exp := case when v_tier.points_expire then now() + make_interval(months => v_rule.expiry_months) end;
      perform private.reward_post(new.customer_id, 'pendente', -new.points_earned, 'pedido_food', new.id::text,
        'food:' || new.id || ':pendente-sai', 'Pedido ' || v_name || ' entregue');
      perform private.reward_post(new.customer_id, 'recebido', new.points_earned, 'pedido_food', new.id::text,
        'food:' || new.id || ':recebido', 'Pedido ' || v_name, v_exp);
    elsif new.status in ('recusado', 'cancelado') and old.status <> 'entregue' then
      perform private.reward_post(new.customer_id, 'pendente', -new.points_earned, 'pedido_food', new.id::text,
        'food:' || new.id || ':pendente-sai', 'Pedido ' || v_name || ' cancelado');
    end if;
  end if;
  return new;
end $$;

drop trigger if exists food_orders_points_sync on public.food_orders;
create trigger food_orders_points_sync after insert or update of status on public.food_orders
  for each row execute function private.food_points_sync();

/**
 * Resumo do Rewards para o app do cliente: saldo, pendente, nível, próximo nível, próximo prêmio,
 * quanto vence em 30 dias e a regra em vigor. Cria a conta (Bronze) se ainda não existir.
 */
create or replace function public.my_rewards()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.reward_accounts;
  t public.reward_tiers;
  nt public.reward_tiers;
  r public.reward_rules;
  v_next jsonb;
  v_expiring int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  select * into a from public.reward_accounts where profile_id = auth.uid();
  if a.profile_id is null then a := private.reward_refresh(auth.uid()); end if;
  select * into t from public.reward_tiers where id = a.tier_id;
  select * into nt from public.reward_tiers where min_points_12m > t.min_points_12m order by min_points_12m limit 1;
  r := private.reward_rule_current();

  select jsonb_build_object('id', p.id, 'name', p.name, 'points_cost', p.points_cost, 'photo_path', p.photo_path)
    into v_next
  from public.reward_prizes p
  where p.active and (p.stock is null or p.stock > 0)
  order by (p.points_cost <= a.balance), case when p.points_cost > a.balance then p.points_cost end, p.points_cost desc
  limit 1;

  -- Lotes abertos (FIFO pela validade) que vencem em até 30 dias.
  with credits as (
    select row_number() over (order by coalesce(expires_at, 'infinity'::timestamptz), id) n, amount, expires_at
    from public.reward_ledger
    where profile_id = auth.uid() and kind <> 'pendente' and amount > 0
  ), debt as (
    select coalesce(-sum(amount), 0)::int d from public.reward_ledger
    where profile_id = auth.uid() and kind <> 'pendente' and amount < 0
  ), lots as (
    select c.n, c.expires_at,
      greatest(0, least(c.amount, sum(c.amount) over (order by c.n) - (select d from debt)))::int left_amount
    from credits c
  )
  select coalesce(sum(left_amount), 0) into v_expiring
  from lots where expires_at is not null and expires_at <= now() + interval '30 days';

  return jsonb_build_object(
    'balance', a.balance, 'pending', a.pending, 'lifetime', a.lifetime, 'points_12m', a.points_12m,
    'expiring_30d', v_expiring,
    'tier', jsonb_build_object('id', t.id, 'name', t.name, 'multiplier', t.multiplier, 'color', t.color,
      'points_expire', t.points_expire, 'free_deliveries_month', t.free_deliveries_month,
      'free_delivery_min_order', t.free_delivery_min_order, 'benefits', t.benefits, 'min_points_12m', t.min_points_12m),
    'next_tier', case when nt.id is null then null else
      jsonb_build_object('name', nt.name, 'min_points_12m', nt.min_points_12m, 'multiplier', nt.multiplier) end,
    'next_prize', v_next,
    'rule', jsonb_build_object('version', r.version, 'points_per_real', r.points_per_real,
      'expiry_months', r.expiry_months, 'cents_per_point', r.redeem_value_cents_per_point,
      'min_points_redeem', r.min_points_redeem, 'max_points_pct_order', r.max_points_pct_order),
    'coupons', (
      select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'type', c.type, 'value', c.value,
        'min_order', c.min_order, 'ends_at', c.ends_at, 'description', c.description,
        'restaurant', rs.name) order by c.ends_at nulls last), '[]'::jsonb)
      from public.reward_coupons c
      left join public.restaurants rs on rs.id = c.restaurant_id
      where c.active and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
        and (not c.restricted or exists (select 1 from public.reward_coupon_grants g where g.coupon_id = c.id and g.profile_id = auth.uid()))
        and (c.tier_id is null or c.tier_id = t.id)
        and (select count(*) from public.reward_coupon_uses u
             where u.coupon_id = c.id and u.profile_id = auth.uid()) < c.usage_limit_per_user
        and (not c.first_order_only or not exists (select 1 from public.food_orders fo
             where fo.customer_id = auth.uid() and fo.status not in ('recusado', 'cancelado')))
    ));
end $$;

revoke all on function private.reward_rule_current() from public, anon, authenticated;
revoke all on function private.reward_tier_of(uuid) from public, anon, authenticated;
revoke all on function private.reward_refresh(uuid) from public, anon, authenticated;
revoke all on function private.reward_post(uuid, text, int, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function private.reward_points_for(uuid, numeric) from public, anon, authenticated;
revoke all on function public.my_rewards() from public, anon;
grant execute on function public.my_rewards() to authenticated;

-- Pedidos do Food que já existiam: pontos pendentes (ou recebidos, se já entregues).
do $$
declare f public.food_orders;
begin
  for f in select * from public.food_orders where points_earned = 0 order by created_at loop
    update public.food_orders set points_earned = coalesce(private.reward_points_for(f.customer_id, f.subtotal), 0)
    where id = f.id returning * into f;
    if f.points_earned > 0 then
      perform private.reward_post(f.customer_id, 'pendente', f.points_earned, 'pedido_food', f.id::text,
        'food:' || f.id || ':pendente', 'Pedido ' || (select name from public.restaurants where id = f.restaurant_id));
      if f.status = 'entregue' then
        perform private.reward_post(f.customer_id, 'pendente', -f.points_earned, 'pedido_food', f.id::text,
          'food:' || f.id || ':pendente-sai', 'Pedido entregue');
        perform private.reward_post(f.customer_id, 'recebido', f.points_earned, 'pedido_food', f.id::text,
          'food:' || f.id || ':recebido', 'Pedido ' || (select name from public.restaurants where id = f.restaurant_id),
          now() + interval '12 months');
      elsif f.status in ('recusado', 'cancelado') then
        perform private.reward_post(f.customer_id, 'pendente', -f.points_earned, 'pedido_food', f.id::text,
          'food:' || f.id || ':pendente-sai', 'Pedido cancelado');
      end if;
    end if;
  end loop;
end $$;
