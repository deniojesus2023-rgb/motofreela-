-- Rewards v2 (27a–27d): base do anel (prêmio anterior e menor prêmio), cupons exclusivos do nível
-- e explicação de cada benefício dos níveis ("Título|Explicação").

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
  v_prev int;
  v_min int;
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

  -- Prêmio anterior (o mais caro que o saldo já cobre) e o mais barato do catálogo: base do anel.
  select coalesce(max(points_cost), 0) into v_prev from public.reward_prizes
  where active and (stock is null or stock > 0) and points_cost <= a.balance
    and (v_next is null or points_cost < (v_next ->> 'points_cost')::int);
  select min(points_cost) into v_min from public.reward_prizes where active and (stock is null or stock > 0);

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
    'prev_prize_cost', v_prev,
    'min_prize_cost', v_min,
    'rule', jsonb_build_object('version', r.version, 'points_per_real', r.points_per_real,
      'expiry_months', r.expiry_months, 'cents_per_point', r.redeem_value_cents_per_point,
      'min_points_redeem', r.min_points_redeem, 'max_points_pct_order', r.max_points_pct_order),
    'coupons', (
      select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'type', c.type, 'value', c.value,
        'min_order', c.min_order, 'ends_at', c.ends_at, 'description', c.description,
        'restaurant', rs.name, 'exclusive', c.tier_id is not null, 'first_order_only', c.first_order_only) order by c.ends_at nulls last), '[]'::jsonb)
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

update public.reward_tiers set benefits = v.b
from (values
  ('Bronze', '["1 ponto a cada R$ 1|Em todo pedido do Food", "Catálogo de prêmios|Troque pontos por comida, entregas e cupons", "Missões mensais|Pontos extras todo mês"]'::jsonb),
  ('Prata', '["1,25 ponto a cada R$ 1|25% a mais em todo pedido", "1 entrega grátis por mês|Aplicada sozinha no checkout", "Cupom de aniversário|No mês do seu aniversário"]'::jsonb),
  ('Ouro', '["1,5 ponto a cada R$ 1|50% a mais em todo pedido", "2 entregas grátis por mês|Aplicadas sozinhas no checkout", "Ofertas exclusivas|Cupons só para o nível Ouro", "Prioridade em turnos de motoboy|Seu pedido de turno passa na frente"]'::jsonb),
  ('Black', '["2 pontos a cada R$ 1|O dobro em todo pedido", "Entrega grátis acima de R$ 40|Em todo pedido do Food, sem limite no mês", "Pontos não expiram|Enquanto você for Black", "Suporte prioritário|Atendimento na frente da fila"]'::jsonb)
) v(name, b)
where reward_tiers.name = v.name and reward_tiers.benefits::text not like '%|%';
