-- Etapa 8: painel admin do Food e do Rewards, relatórios e auditoria.
-- Toda escrita do admin nestas tabelas passa pela auditoria (admin_audit), como no resto do painel.

do $$
declare t text;
begin
  foreach t in array array[
    'restaurants', 'restaurant_members', 'restaurant_invites', 'food_orders', 'reward_rules', 'reward_tiers',
    'reward_prizes', 'reward_missions', 'reward_coupons', 'reward_redemptions', 'customer_referrals'
  ] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_admin()', t || '_audit', t);
  end loop;
end $$;

-- Configurações do Food e do Rewards editáveis no painel.
create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
begin
  if p_key like 'food_%' or p_key like 'rewards_%' then
    perform private.require_admin('operacao');
  else
    perform private.require_admin('super_admin');
  end if;
  if p_key not in ('simulation', 'payout_fee', 'payout_min', 'payments_live', 'dispatch_radius_km',
      'food_accept_deadline_min', 'food_store_delivers_enabled', 'food_demo_visible',
      'rewards_referral_points', 'rewards_referral_coupon', 'rewards_expiry_warning_days') then
    raise exception 'Configuração desconhecida' using errcode = '22023';
  end if;
  if p_key = 'dispatch_radius_km' and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 1 and 100) then
    raise exception 'O raio deve ficar entre 1 e 100 km' using errcode = '22023';
  end if;
  if p_key = 'food_accept_deadline_min' and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 1 and 30) then
    raise exception 'O prazo de aceite deve ficar entre 1 e 30 minutos' using errcode = '22023';
  end if;
  if p_key = 'rewards_referral_points' and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric not between 0 and 10000) then
    raise exception 'Pontos da indicação entre 0 e 10.000' using errcode = '22023';
  end if;
  if p_key in ('food_store_delivers_enabled', 'food_demo_visible') and jsonb_typeof(p_value) <> 'boolean' then
    raise exception 'Valor inválido' using errcode = '22023';
  end if;
  select value into v_old from private.settings where key = p_key;
  insert into private.settings (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'update', 'settings', p_key, jsonb_build_object(p_key, jsonb_build_object('de', v_old, 'para', p_value)));
end $$;

-- ─── Food: restaurantes ─────────────────────────────────────────────────────

/** Lista de restaurantes com equipe, pedidos e vendas. */
create or replace function public.admin_restaurants()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'financeiro', 'suporte');
  return coalesce((select jsonb_agg(x order by x ->> 'name') from (
    select jsonb_build_object(
      'id', r.id, 'slug', r.slug, 'name', r.name, 'category', r.category, 'status', r.status, 'is_demo', r.is_demo,
      'is_open', r.is_open, 'city', c.name, 'city_id', r.city_id, 'created_at', r.created_at, 'phone', r.phone,
      'has_address', r.address_id is not null,
      'items', (select count(*) from public.menu_items m where m.restaurant_id = r.id),
      'members', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'phone', p.phone, 'role', rm.role)), '[]')
                  from public.restaurant_members rm join public.profiles p on p.id = rm.profile_id where rm.restaurant_id = r.id),
      'invites', (select coalesce(jsonb_agg(jsonb_build_object('phone', i.phone, 'role', i.role)), '[]')
                  from public.restaurant_invites i where i.restaurant_id = r.id and i.accepted_at is null),
      'orders_30d', (select count(*) from public.food_orders f where f.restaurant_id = r.id
                     and f.created_at > now() - interval '30 days' and f.status = 'entregue'),
      'gmv_30d', (select coalesce(sum(f.subtotal), 0) from public.food_orders f where f.restaurant_id = r.id
                  and f.created_at > now() - interval '30 days' and f.status = 'entregue'),
      'open_orders', (select count(*) from public.food_orders f where f.restaurant_id = r.id
                      and f.status in ('novo', 'aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito'))
    ) x
    from public.restaurants r join public.cities c on c.id = r.city_id
  ) t), '[]'::jsonb);
end $$;

/** Cadastra um restaurante (rascunho) e convida o dono pelo celular. */
create or replace function public.admin_restaurant_create(
  p_name text, p_slug text, p_category text, p_city uuid, p_owner_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_admin('operacao');
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) not between 3 and 40 then
    raise exception 'Link inválido: use letras minúsculas, números e hífen (3 a 40)' using errcode = '22023';
  end if;
  if exists (select 1 from public.restaurants where slug = p_slug) then
    raise exception 'Já existe uma loja com este link' using errcode = '23505';
  end if;
  insert into public.restaurants (name, slug, category, city_id, status)
  values (trim(p_name), p_slug, trim(p_category), p_city, 'rascunho')
  returning id into v_id;
  if nullif(trim(coalesce(p_owner_phone, '')), '') is not null then
    perform public.invite_restaurant_member(v_id, p_owner_phone, 'dono');
  end if;
  return jsonb_build_object('id', v_id, 'slug', p_slug);
end $$;

/** Aprovar (ativo), pausar, bloquear ou voltar para rascunho; demonstração liga/desliga. */
create or replace function public.admin_restaurant_set(p_restaurant uuid, p_status text default null,
  p_is_demo boolean default null, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.restaurants;
begin
  perform private.require_admin('operacao');
  select * into r from public.restaurants where id = p_restaurant for update;
  if r.id is null then raise exception 'Loja não encontrada' using errcode = 'P0002'; end if;
  if p_status is not null and p_status not in ('rascunho', 'ativo', 'pausado', 'bloqueado') then
    raise exception 'Situação inválida' using errcode = '22023';
  end if;
  if p_status = 'ativo' and r.address_id is null then
    raise exception 'A loja precisa do endereço de retirada antes de ser aprovada' using errcode = 'P0001';
  end if;
  if p_status in ('pausado', 'bloqueado') and coalesce(trim(p_reason), '') = '' then
    raise exception 'Informe o motivo' using errcode = '22023';
  end if;
  update public.restaurants set
    status = coalesce(p_status, status),
    is_demo = coalesce(p_is_demo, is_demo),
    is_open = case when p_status in ('pausado', 'bloqueado') then false else is_open end
  where id = r.id;
  if p_reason is not null then
    insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
    values (auth.uid(), 'motivo', 'restaurants', r.id::text, jsonb_build_object('status', p_status, 'motivo', p_reason));
    perform private.notify(m.profile_id, 'food', jsonb_build_object('title',
      case p_status when 'pausado' then 'Sua loja foi pausada' when 'bloqueado' then 'Sua loja foi bloqueada' else 'Atualização da sua loja' end,
      'body', p_reason, 'url', '/'))
    from public.restaurant_members m where m.restaurant_id = r.id and m.role = 'dono';
  end if;
end $$;

-- ─── Food: pedidos ao vivo ──────────────────────────────────────────────────

create or replace function public.admin_food_orders(p_filter text default 'ativos')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'suporte', 'financeiro');
  return coalesce((select jsonb_agg(x order by (x ->> 'created_at') desc) from (
    select jsonb_build_object(
      'id', f.id, 'code', f.code, 'status', f.status, 'restaurant', r.name, 'restaurant_id', r.id,
      'customer', p.full_name, 'customer_phone', p.phone, 'subtotal', f.subtotal, 'total', f.total,
      'payment_method', f.payment_method, 'payment_status', f.payment_status, 'created_at', f.created_at,
      'accept_deadline', f.accept_deadline, 'ready_at', f.ready_at, 'delivered_by', f.delivered_by,
      'points_used', f.points_used, 'points_earned', f.points_earned, 'cancel_reason', f.cancel_reason,
      'discounts', f.delivery_discount + f.discount_coupon + f.discount_points,
      'delivery', case when o.id is null then null else jsonb_build_object('id', o.id, 'code', o.code, 'status', o.status,
        'courier', cp.full_name) end
    ) x
    from public.food_orders f
    join public.restaurants r on r.id = f.restaurant_id
    join public.profiles p on p.id = f.customer_id
    left join public.orders o on o.id = f.delivery_order_id
    left join public.profiles cp on cp.id = o.courier_id
    where case p_filter
      when 'ativos' then f.status in ('novo', 'aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito')
      when 'problemas' then (f.status in ('em_preparo', 'pronto') and o.status = 'sem_profissionais')
        or (f.status = 'novo' and f.accept_deadline < now())
        or (f.status = 'em_preparo' and f.ready_at < now() - interval '20 minutes')
      when 'hoje' then f.created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'
      else f.created_at > now() - interval '7 days' end
    limit 300
  ) t), '[]'::jsonb);
end $$;

/** Admin cancela um pedido do Food em qualquer etapa antes da entrega: estorna, devolve pontos e cancela a entrega. */
create or replace function public.admin_food_cancel(p_order uuid, p_reason text)
returns public.food_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
  o public.orders;
begin
  perform private.require_admin('operacao', 'suporte');
  if coalesce(trim(p_reason), '') = '' then raise exception 'Informe o motivo' using errcode = '22023'; end if;
  select * into f from public.food_orders where id = p_order for update;
  if f.id is null then raise exception 'Pedido não encontrado' using errcode = 'P0002'; end if;
  if f.status in ('entregue', 'recusado', 'cancelado') then
    raise exception 'Este pedido já foi encerrado' using errcode = 'P0001';
  end if;
  perform set_config('mf.food', 'on', true);
  perform set_config('mf.trusted', 'on', true);
  select * into o from public.orders where id = f.delivery_order_id for update;
  if o.id is not null and o.status not in ('entregue', 'cancelada') then
    update public.orders set status = 'cancelada', cancel_reason = 'Pedido do Food cancelado: ' || trim(p_reason) where id = o.id;
    update public.order_offers set response = 'expirada', responded_at = now() where order_id = o.id and response is null;
    insert into public.order_events (order_id, status, actor_kind, note) values (o.id, 'cancelada', 'admin', trim(p_reason));
  end if;
  update public.food_orders set status = 'cancelado', cancel_reason = trim(p_reason), cancelled_by = auth.uid(),
    payment_status = case when payment_status = 'pago' then 'estornado' else payment_status end::public.payment_status
  where id = f.id returning * into f;
  delete from public.reward_coupon_uses where food_order_id = f.id;
  insert into public.food_order_events (food_order_id, status, actor_id, note) values (f.id, 'cancelado', auth.uid(), trim(p_reason));
  perform private.notify(f.customer_id, 'food', jsonb_build_object('title', 'Pedido ' || f.code || ' cancelado',
    'body', trim(p_reason) || '. O valor foi estornado.', 'url', '/food/pedido/' || f.id));
  return f;
end $$;

-- ─── Rewards: configuração ──────────────────────────────────────────────────

-- Regras: o admin só cria versões novas (nunca edita a antiga). Níveis, prêmios, missões e cupons: edição direta.
drop policy if exists reward_rules_admin_insert on public.reward_rules;
create policy reward_rules_admin_insert on public.reward_rules for insert to authenticated
  with check (private.has_admin_role('operacao'));
grant insert on public.reward_rules to authenticated;
revoke update, delete on public.reward_rules from authenticated;

do $$
declare t text;
begin
  foreach t in array array['reward_tiers', 'reward_prizes', 'reward_missions', 'reward_coupons'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (private.has_admin_role(''operacao'')) with check (private.has_admin_role(''operacao''))', t || '_admin_write', t);
    execute format('grant insert, update on public.%I to authenticated', t);
    execute format('revoke delete on public.%I from authenticated', t);
  end loop;
end $$;
-- Lista de cupons completa para o admin (o cliente valida por RPC).
grant select on public.reward_coupons to authenticated;

/** Nova versão da regra de pontos (vale a partir de agora, ou da data informada). */
create or replace function public.admin_reward_rule_new(p_rule jsonb)
returns public.reward_rules
language plpgsql
security definer
set search_path = ''
as $$
declare
  cur public.reward_rules;
  r public.reward_rules;
  v_version text;
begin
  perform private.require_admin('operacao');
  cur := private.reward_rule_current();
  v_version := coalesce(nullif(trim(p_rule ->> 'version'), ''),
    split_part(cur.version, '.', 1) || '.' || (coalesce(nullif(split_part(cur.version, '.', 2), ''), '0')::int + 1));
  insert into public.reward_rules (version, points_per_real, expiry_months, redeem_value_cents_per_point,
    min_points_redeem, max_points_pct_order, valid_from, created_by)
  values (v_version,
    coalesce((p_rule ->> 'points_per_real')::numeric, cur.points_per_real),
    coalesce((p_rule ->> 'expiry_months')::int, cur.expiry_months),
    coalesce((p_rule ->> 'cents_per_point')::numeric, cur.redeem_value_cents_per_point),
    coalesce((p_rule ->> 'min_points_redeem')::int, cur.min_points_redeem),
    coalesce((p_rule ->> 'max_points_pct_order')::int, cur.max_points_pct_order),
    greatest(now(), coalesce((p_rule ->> 'valid_from')::timestamptz, now())), auth.uid())
  returning * into r;
  return r;
end $$;

/** Ajuste manual de pontos (crédito ou débito) com motivo obrigatório e auditoria. */
create or replace function public.admin_reward_adjust(p_profile uuid, p_amount int, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_rule public.reward_rules;
  v_bal int;
begin
  perform private.require_admin('operacao', 'financeiro');
  if coalesce(trim(p_reason), '') = '' or char_length(trim(p_reason)) < 5 then
    raise exception 'Escreva o motivo do ajuste' using errcode = '22023';
  end if;
  if p_amount = 0 or abs(p_amount) > 100000 then raise exception 'Quantidade inválida' using errcode = '22023'; end if;
  perform private.reward_refresh(p_profile);
  select balance into v_bal from public.reward_accounts where profile_id = p_profile for update;
  if p_amount < 0 and coalesce(v_bal, 0) + p_amount < 0 then
    raise exception 'O débito deixaria o saldo negativo (saldo: % pts)', coalesce(v_bal, 0) using errcode = 'P0001';
  end if;
  v_rule := private.reward_rule_current();
  perform private.reward_post(p_profile, 'ajuste', p_amount, 'admin', v_id::text, 'ajuste:' || v_id,
    'Ajuste: ' || trim(p_reason),
    case when p_amount > 0 then now() + make_interval(months => v_rule.expiry_months) end);
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'ajuste_pontos', 'reward_ledger', p_profile::text,
    jsonb_build_object('pontos', p_amount, 'motivo', trim(p_reason), 'saldo_antes', coalesce(v_bal, 0)));
  return jsonb_build_object('balance', (select balance from public.reward_accounts where profile_id = p_profile));
end $$;

/** Conta de pontos de um cliente (busca por nome ou telefone) para o ajuste manual. */
create or replace function public.admin_reward_accounts(p_search text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := '%' || lower(trim(coalesce(p_search, ''))) || '%';
  v_digits text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
begin
  perform private.require_admin('operacao', 'financeiro', 'suporte');
  if char_length(trim(coalesce(p_search, ''))) < 3 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', p.id, 'name', p.full_name, 'phone', p.phone,
      'balance', coalesce(a.balance, 0), 'pending', coalesce(a.pending, 0), 'points_12m', coalesce(a.points_12m, 0),
      'tier', t.name,
      'ledger', (select coalesce(jsonb_agg(jsonb_build_object('kind', l.kind, 'amount', l.amount, 'description', l.description,
          'created_at', l.created_at) order by l.id desc), '[]')
        from (select * from public.reward_ledger l0 where l0.profile_id = p.id order by l0.id desc limit 8) l)) x
    from public.profiles p
    left join public.reward_accounts a on a.profile_id = p.id
    left join public.reward_tiers t on t.id = a.tier_id
    where p.role = 'cliente' and p.deleted_at is null
      and (lower(p.full_name) like v_q or (char_length(v_digits) >= 4 and p.phone like '%' || v_digits || '%'))
    limit 20
  ) t), '[]'::jsonb);
end $$;

-- ─── Relatórios ─────────────────────────────────────────────────────────────

/**
 * Relatório do Food e do Rewards no período: pedidos, vendas, cancelamentos, por loja;
 * pontos emitidos, usados, vencidos, passivo em R$; resgates por prêmio; conversão das missões; indicações.
 */
create or replace function public.admin_food_rewards_report(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'America/Sao_Paulo';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_cents numeric := (private.reward_rule_current()).redeem_value_cents_per_point;
begin
  perform private.require_admin('operacao', 'financeiro');
  return jsonb_build_object(
    'food', (select jsonb_build_object(
        'orders', count(*),
        'delivered', count(*) filter (where status = 'entregue'),
        'cancelled', count(*) filter (where status in ('recusado', 'cancelado')),
        'refused', count(*) filter (where status = 'recusado'),
        'gmv', coalesce(sum(subtotal) filter (where status = 'entregue'), 0),
        'delivery_fees', coalesce(sum(delivery_fee - delivery_discount) filter (where status = 'entregue'), 0),
        'discounts', coalesce(sum(discount_coupon + discount_points + delivery_discount) filter (where status = 'entregue'), 0),
        'avg_ticket', coalesce(round(avg(subtotal) filter (where status = 'entregue'), 2), 0),
        'store_delivered', count(*) filter (where status = 'entregue' and delivered_by = 'loja'))
      from public.food_orders where created_at >= v_from and created_at < v_to),
    'by_restaurant', coalesce((select jsonb_agg(x order by (x ->> 'gmv')::numeric desc) from (
        select jsonb_build_object('name', r.name, 'orders', count(f.id) filter (where f.status = 'entregue'),
          'cancelled', count(f.id) filter (where f.status in ('recusado', 'cancelado')),
          'gmv', coalesce(sum(f.subtotal) filter (where f.status = 'entregue'), 0)) x
        from public.restaurants r
        left join public.food_orders f on f.restaurant_id = r.id and f.created_at >= v_from and f.created_at < v_to
        group by r.id, r.name having count(f.id) > 0) t), '[]'),
    'points', (select jsonb_build_object(
        'issued', coalesce(sum(amount) filter (where amount > 0 and kind in ('recebido', 'ajuste', 'estorno')), 0),
        'used', coalesce(-sum(amount) filter (where kind = 'usado'), 0),
        'used_checkout', coalesce(-sum(amount) filter (where kind = 'usado' and source = 'checkout'), 0),
        'used_redeem', coalesce(-sum(amount) filter (where kind = 'usado' and source = 'resgate'), 0),
        'expired', coalesce(-sum(amount) filter (where kind = 'expirado'), 0),
        'adjusted', coalesce(sum(amount) filter (where kind = 'ajuste'), 0),
        'by_source', (select coalesce(jsonb_object_agg(source, s), '{}') from (
          select source, sum(amount) s from public.reward_ledger
          where created_at >= v_from and created_at < v_to and amount > 0 and kind in ('recebido', 'ajuste')
          group by source) z))
      from public.reward_ledger where created_at >= v_from and created_at < v_to),
    'liability', (select jsonb_build_object('points', coalesce(sum(balance), 0), 'pending', coalesce(sum(pending), 0),
        'brl', round(coalesce(sum(balance), 0) * v_cents / 100, 2), 'accounts', count(*) filter (where balance > 0))
      from public.reward_accounts),
    'tiers', coalesce((select jsonb_agg(jsonb_build_object('name', t.name,
        'accounts', (select count(*) from public.reward_accounts a where a.tier_id = t.id)) order by t.min_points_12m)
      from public.reward_tiers t), '[]'),
    'redemptions', coalesce((select jsonb_agg(x order by (x ->> 'count')::int desc) from (
        select jsonb_build_object('name', p.name, 'count', count(d.id), 'points', coalesce(sum(d.points), 0),
          'used', count(d.id) filter (where d.status = 'usado'), 'stock', p.stock) x
        from public.reward_prizes p
        left join public.reward_redemptions d on d.prize_id = p.id and d.created_at >= v_from and d.created_at < v_to
        group by p.id, p.name, p.stock) t), '[]'),
    'missions', coalesce((select jsonb_agg(x order by (x ->> 'position')::int) from (
        select jsonb_build_object('title', m.title, 'position', m.position,
          'participants', count(mp.profile_id) filter (where mp.progress > 0),
          'completed', count(mp.profile_id) filter (where mp.completed_at is not null),
          'claimed', count(mp.profile_id) filter (where mp.claimed_at is not null),
          'points', count(mp.profile_id) filter (where mp.claimed_at is not null) * m.reward_points) x
        from public.reward_missions m
        left join public.reward_mission_progress mp on mp.mission_id = m.id
          and coalesce(mp.claimed_at, mp.completed_at, now()) >= v_from
        group by m.id, m.title, m.position, m.reward_points) t), '[]'),
    'referrals', (select jsonb_build_object('total', count(*),
        'rewarded', count(*) filter (where status = 'recompensado'),
        'waiting', count(*) filter (where status = 'cadastrado'),
        'invalid', count(*) filter (where status = 'invalido'))
      from public.customer_referrals where created_at >= v_from and created_at < v_to)
  );
end $$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'public.admin_restaurants()', 'public.admin_restaurant_create(text, text, text, uuid, text)',
    'public.admin_restaurant_set(uuid, text, boolean, text)', 'public.admin_food_orders(text)',
    'public.admin_food_cancel(uuid, text)', 'public.admin_reward_rule_new(jsonb)',
    'public.admin_reward_adjust(uuid, int, text)', 'public.admin_reward_accounts(text)',
    'public.admin_food_rewards_report(date, date)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
