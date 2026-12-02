-- MotoFreela Food + Rewards · Etapa 1: tabelas, índices, RLS, Storage e Realtime.
-- Regras de negócio (pedido, pontos, resgates) ficam em funções security definer nas próximas etapas:
-- o app nunca escreve saldo, extrato, pedido ou resgate diretamente.

-- ─── Configurações (editáveis no admin) ─────────────────────────────────────
insert into private.settings (key, value) values
  ('food_accept_deadline_min', '3'::jsonb),
  ('food_cancel_after_prep', '"admin"'::jsonb),
  ('food_store_delivers_enabled', 'true'::jsonb),
  ('food_demo_visible', 'true'::jsonb),
  ('rewards_referral_points', '500'::jsonb),
  ('rewards_referral_coupon', '"INDICACAO10"'::jsonb),
  ('rewards_expiry_warning_days', '15'::jsonb)
on conflict (key) do nothing;

-- ─── Restaurantes ───────────────────────────────────────────────────────────
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  name text not null check (char_length(name) between 2 and 60),
  category text not null check (char_length(category) between 2 and 30),
  description text check (char_length(description) <= 280),
  logo_path text,
  cover_path text,
  address_id uuid references public.addresses (id) on delete set null,
  phone text check (phone is null or phone ~ '^\+55\d{10,11}$'),
  is_open boolean not null default false,
  -- [{"dow":0-6,"open":"18:00","close":"23:30"}] (dow 0 = domingo, horário de Brasília)
  opening_hours jsonb not null default '[]'::jsonb check (jsonb_typeof(opening_hours) = 'array'),
  prep_time_min smallint not null default 20 check (prep_time_min between 5 and 120),
  min_order numeric(10, 2) not null default 0 check (min_order >= 0),
  -- {"mode":"distancia"} | {"mode":"fixa","fixed":5.00}, opcional "free_above": 40.00
  delivery_fee_rule jsonb not null default '{"mode":"distancia"}'::jsonb
    check (delivery_fee_rule ->> 'mode' in ('distancia', 'fixa')),
  -- A loja pode fazer a entrega com equipe própria quando nenhum motoboy aceitar.
  store_delivers boolean not null default false,
  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  status text not null default 'rascunho' check (status in ('rascunho', 'ativo', 'pausado', 'bloqueado')),
  is_demo boolean not null default false,
  city_id uuid not null references public.cities (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index restaurants_city_idx on public.restaurants (city_id, status);
create trigger restaurants_touch before update on public.restaurants
  for each row execute function private.touch_updated_at();

create table public.restaurant_members (
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'atendente' check (role in ('dono', 'gerente', 'atendente')),
  created_at timestamptz not null default now(),
  primary key (restaurant_id, profile_id)
);
create index restaurant_members_profile_idx on public.restaurant_members (profile_id);

/** Membro do restaurante (opcionalmente com um dos papéis). */
create or replace function private.is_restaurant_member(p_restaurant uuid, p_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = p_restaurant and m.profile_id = auth.uid()
      and (p_roles is null or m.role = any (p_roles))
  );
$$;

/** Loja aparece para clientes: ativa e, se for de demonstração, só com a demonstração ligada. */
create or replace function private.restaurant_visible(p_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.restaurants r
    where r.id = p_restaurant and r.status = 'ativo'
      and (not r.is_demo or coalesce((select (value #>> '{}')::boolean from private.settings where key = 'food_demo_visible'), false))
  );
$$;
grant execute on function private.is_restaurant_member(uuid, text[]) to authenticated;
grant execute on function private.restaurant_visible(uuid) to anon, authenticated;

-- ─── Cardápio ───────────────────────────────────────────────────────────────
create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index menu_categories_restaurant_idx on public.menu_categories (restaurant_id, position);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  category_id uuid references public.menu_categories (id) on delete set null,
  name text not null check (char_length(name) between 1 and 60),
  description text check (char_length(description) <= 300),
  photo_path text,
  price numeric(10, 2) not null check (price >= 0),
  promo_price numeric(10, 2) check (promo_price is null or (promo_price >= 0 and promo_price < price)),
  is_available boolean not null default true,
  is_featured boolean not null default false,
  position smallint not null default 0,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index menu_items_restaurant_idx on public.menu_items (restaurant_id, category_id, position);
create trigger menu_items_touch before update on public.menu_items
  for each row execute function private.touch_updated_at();

create table public.menu_option_groups (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.menu_items (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  required boolean not null default false,
  min smallint not null default 0 check (min >= 0),
  max smallint not null default 1 check (max >= 0),
  position smallint not null default 0,
  constraint menu_option_groups_range check (max = 0 or max >= min)
);
create index menu_option_groups_item_idx on public.menu_option_groups (item_id, position);

create table public.menu_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.menu_option_groups (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  price_delta numeric(10, 2) not null default 0 check (price_delta >= 0),
  is_available boolean not null default true,
  position smallint not null default 0
);
create index menu_options_group_idx on public.menu_options (group_id, position);

/** Restaurante de um item / grupo (para as políticas). */
create or replace function private.menu_item_restaurant(p_item uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select restaurant_id from public.menu_items where id = p_item;
$$;
create or replace function private.option_group_restaurant(p_group uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select i.restaurant_id from public.menu_option_groups g join public.menu_items i on i.id = g.item_id where g.id = p_group;
$$;
grant execute on function private.menu_item_restaurant(uuid) to anon, authenticated;
grant execute on function private.option_group_restaurant(uuid) to anon, authenticated;

-- ─── Pedidos do Food ────────────────────────────────────────────────────────
create sequence public.food_order_code_seq start 48300;

create table public.food_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('MF-' || lpad(nextval('public.food_order_code_seq')::text, 5, '0')),
  restaurant_id uuid not null references public.restaurants (id),
  customer_id uuid not null references public.profiles (id),
  dropoff_address_id uuid not null references public.addresses (id),
  delivery_order_id uuid references public.orders (id) on delete set null,
  -- Fotografia dos itens no momento do pedido: [{item_id,name,qty,unit_price,options:[{id,name,price_delta}],notes}]
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  delivery_discount numeric(10, 2) not null default 0 check (delivery_discount >= 0),
  discount_coupon numeric(10, 2) not null default 0 check (discount_coupon >= 0),
  discount_points numeric(10, 2) not null default 0 check (discount_points >= 0),
  points_used integer not null default 0 check (points_used >= 0),
  points_earned integer not null default 0 check (points_earned >= 0),
  coupon_id uuid,
  redemption_id uuid,
  total numeric(10, 2) not null check (total >= 0),
  payment_method public.payment_method not null,
  payment_status public.payment_status not null default 'pendente',
  notes text check (char_length(notes) <= 300),
  status text not null default 'novo' check (status in
    ('novo', 'aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito', 'entregue', 'recusado', 'cancelado')),
  delivered_by text not null default 'motoboy' check (delivered_by in ('motoboy', 'loja')),
  prep_minutes smallint,
  accept_deadline timestamptz not null,
  accepted_at timestamptz,
  ready_at timestamptz,
  delivered_at timestamptz,
  cancel_reason text,
  cancelled_by uuid references public.profiles (id),
  scheduled_for timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint food_orders_total_matches check (
    total = greatest(0, subtotal + delivery_fee - delivery_discount - discount_coupon - discount_points))
);
create index food_orders_customer_idx on public.food_orders (customer_id, created_at desc);
create index food_orders_restaurant_idx on public.food_orders (restaurant_id, created_at desc);
create index food_orders_active_idx on public.food_orders (restaurant_id, status)
  where status not in ('entregue', 'recusado', 'cancelado');
create index food_orders_deadline_idx on public.food_orders (accept_deadline) where status = 'novo';
create unique index food_orders_delivery_idx on public.food_orders (delivery_order_id) where delivery_order_id is not null;
create trigger food_orders_touch before update on public.food_orders
  for each row execute function private.touch_updated_at();

create table public.food_order_events (
  id bigint generated always as identity primary key,
  food_order_id uuid not null references public.food_orders (id) on delete cascade,
  status text not null,
  actor_id uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index food_order_events_order_idx on public.food_order_events (food_order_id, created_at);

create table public.restaurant_reviews (
  id uuid primary key default gen_random_uuid(),
  food_order_id uuid not null unique references public.food_orders (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 300),
  created_at timestamptz not null default now()
);
create index restaurant_reviews_restaurant_idx on public.restaurant_reviews (restaurant_id, created_at desc);

/** Quem pode ver o pedido do Food: cliente, equipe da loja, motoboy da entrega ou admin. */
create or replace function private.can_see_food_order(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.food_orders f
    left join public.orders o on o.id = f.delivery_order_id
    where f.id = p_order and (
      f.customer_id = auth.uid()
      or private.is_restaurant_member(f.restaurant_id)
      or (o.courier_id is not null and o.courier_id = auth.uid())
    )
  );
$$;
grant execute on function private.can_see_food_order(uuid) to authenticated;

-- ─── Rewards ────────────────────────────────────────────────────────────────
create table public.reward_rules (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  points_per_real numeric(6, 3) not null check (points_per_real > 0),
  pending_until text not null default 'entregue' check (pending_until = 'entregue'),
  expiry_months smallint not null check (expiry_months between 1 and 60),
  redeem_value_cents_per_point numeric(6, 3) not null check (redeem_value_cents_per_point > 0),
  min_points_redeem integer not null check (min_points_redeem >= 0),
  max_points_pct_order smallint not null check (max_points_pct_order between 0 and 100),
  valid_from timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

create table public.reward_tiers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  min_points_12m integer not null check (min_points_12m >= 0),
  multiplier numeric(4, 2) not null check (multiplier > 0),
  -- null = sem limite (sujeito a free_delivery_min_order)
  free_deliveries_month smallint check (free_deliveries_month is null or free_deliveries_month >= 0),
  free_delivery_min_order numeric(10, 2),
  points_expire boolean not null default true,
  benefits jsonb not null default '[]'::jsonb,
  color text,
  position smallint not null default 0
);

create table public.reward_accounts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  balance integer not null default 0,
  pending integer not null default 0,
  lifetime integer not null default 0,
  points_12m integer not null default 0,
  tier_id uuid references public.reward_tiers (id),
  updated_at timestamptz not null default now()
);

create table public.reward_ledger (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('recebido', 'usado', 'pendente', 'expirado', 'estorno', 'ajuste')),
  amount integer not null check (amount <> 0),
  source text not null check (source in
    ('pedido_food', 'entrega', 'missao', 'indicacao', 'resgate', 'checkout', 'admin', 'expiracao')),
  ref_id text,
  -- Idempotência: a mesma operação nunca lança duas vezes.
  idem_key text not null unique,
  description text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index reward_ledger_profile_idx on public.reward_ledger (profile_id, created_at desc);
-- Extrato imutável: nada de update/delete, nem para o service role por engano.
create or replace function private.reward_ledger_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'O extrato de pontos não pode ser alterado' using errcode = '42501';
end $$;
create trigger reward_ledger_no_update before update or delete on public.reward_ledger
  for each row execute function private.reward_ledger_immutable();

create table public.reward_prizes (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('comida', 'entregas', 'cupons', 'produtos')),
  name text not null,
  partner_restaurant_id uuid references public.restaurants (id) on delete set null,
  partner_name text,
  description text,
  photo_path text,
  points_cost integer not null check (points_cost > 0),
  conditions text[] not null default '{}',
  validity_days smallint not null default 30 check (validity_days between 1 and 365),
  -- Para entregas/cupons: o que o resgate vira no checkout.
  benefit jsonb,
  stock integer check (stock is null or stock >= 0),
  active boolean not null default true,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  prize_id uuid not null references public.reward_prizes (id),
  points integer not null check (points > 0),
  code text not null unique check (code ~ '^MF-RW-[2-9A-HJKMNP-Z]{4}$'),
  status text not null default 'ativo' check (status in ('ativo', 'usado', 'expirado', 'cancelado')),
  expires_at timestamptz not null,
  used_order_id uuid references public.food_orders (id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index reward_redemptions_profile_idx on public.reward_redemptions (profile_id, created_at desc);

create table public.reward_missions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  icon text not null default 'Flag',
  goal integer not null check (goal > 0),
  metric text not null check (metric in ('pedidos', 'restaurantes_distintos', 'primeiro_pedido', 'indicacoes', 'fim_de_semana')),
  reward_points integer not null check (reward_points > 0),
  period text not null default 'mensal' check (period in ('mensal', 'unica')),
  active boolean not null default true,
  position smallint not null default 0,
  starts_at timestamptz,
  ends_at timestamptz
);

create table public.reward_mission_progress (
  mission_id uuid not null references public.reward_missions (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  period_key text not null,
  progress integer not null default 0,
  completed_at timestamptz,
  claimed_at timestamptz,
  primary key (mission_id, profile_id, period_key)
);

create table public.reward_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,20}$'),
  description text,
  type text not null check (type in ('frete', 'valor', 'percentual')),
  value numeric(10, 2) not null default 0 check (value >= 0),
  min_order numeric(10, 2) not null default 0 check (min_order >= 0),
  tier_id uuid references public.reward_tiers (id) on delete set null,
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  first_order_only boolean not null default false,
  -- Cupom de uso pessoal (indicação, resgate): só vale para estas contas.
  restricted boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit_per_user smallint not null default 1 check (usage_limit_per_user > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.food_orders add constraint food_orders_coupon_fk foreign key (coupon_id) references public.reward_coupons (id);
alter table public.food_orders add constraint food_orders_redemption_fk foreign key (redemption_id) references public.reward_redemptions (id);

create table public.reward_coupon_grants (
  coupon_id uuid not null references public.reward_coupons (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  primary key (coupon_id, profile_id)
);

create table public.reward_coupon_uses (
  coupon_id uuid not null references public.reward_coupons (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  food_order_id uuid not null references public.food_orders (id) on delete cascade,
  used_at timestamptz not null default now(),
  primary key (coupon_id, food_order_id)
);
create index reward_coupon_uses_profile_idx on public.reward_coupon_uses (profile_id, coupon_id);

create table public.customer_referral_codes (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z]{2,10}-[2-9A-HJKMNP-Z]{3}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.customer_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles (id) on delete cascade,
  referee_id uuid not null unique references public.profiles (id) on delete cascade,
  code text not null,
  status text not null default 'cadastrado' check (status in ('convidado', 'cadastrado', 'recompensado', 'invalido')),
  invalid_reason text,
  rewarded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint customer_referrals_not_self check (referrer_id <> referee_id)
);
create index customer_referrals_referrer_idx on public.customer_referrals (referrer_id, created_at desc);

-- ─── RLS ────────────────────────────────────────────────────────────────────
alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_option_groups enable row level security;
alter table public.menu_options enable row level security;
alter table public.food_orders enable row level security;
alter table public.food_order_events enable row level security;
alter table public.restaurant_reviews enable row level security;
alter table public.reward_rules enable row level security;
alter table public.reward_tiers enable row level security;
alter table public.reward_accounts enable row level security;
alter table public.reward_ledger enable row level security;
alter table public.reward_prizes enable row level security;
alter table public.reward_redemptions enable row level security;
alter table public.reward_missions enable row level security;
alter table public.reward_mission_progress enable row level security;
alter table public.reward_coupons enable row level security;
alter table public.reward_coupon_grants enable row level security;
alter table public.reward_coupon_uses enable row level security;
alter table public.customer_referral_codes enable row level security;
alter table public.customer_referrals enable row level security;

-- Restaurante: clientes (e visitantes do cardápio online) veem lojas ativas; a equipe vê a sua.
create policy restaurants_read on public.restaurants for select to anon, authenticated
  using (private.restaurant_visible(id) or private.is_restaurant_member(id) or private.is_admin());
-- Dono e gerente editam o perfil da loja; status, nota e demonstração só o admin (via RPC).
create policy restaurants_member_update on public.restaurants for update to authenticated
  using (private.is_restaurant_member(id, array['dono', 'gerente']))
  with check (private.is_restaurant_member(id, array['dono', 'gerente']));
revoke update on public.restaurants from authenticated, anon;
grant update (name, category, description, logo_path, cover_path, phone, is_open, opening_hours,
  prep_time_min, min_order, delivery_fee_rule, store_delivers) on public.restaurants to authenticated;
revoke insert, delete on public.restaurants from authenticated, anon;

create policy restaurant_members_read on public.restaurant_members for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_restaurant_member(restaurant_id) or private.is_admin());
revoke insert, update, delete on public.restaurant_members from authenticated, anon;

-- Cardápio: leitura pública das lojas visíveis; escrita pelo dono/gerente.
create policy menu_categories_read on public.menu_categories for select to anon, authenticated
  using (private.restaurant_visible(restaurant_id) or private.is_restaurant_member(restaurant_id) or private.is_admin());
create policy menu_categories_write on public.menu_categories for all to authenticated
  using (private.is_restaurant_member(restaurant_id, array['dono', 'gerente']))
  with check (private.is_restaurant_member(restaurant_id, array['dono', 'gerente']));

create policy menu_items_read on public.menu_items for select to anon, authenticated
  using (private.restaurant_visible(restaurant_id) or private.is_restaurant_member(restaurant_id) or private.is_admin());
create policy menu_items_write on public.menu_items for all to authenticated
  using (private.is_restaurant_member(restaurant_id, array['dono', 'gerente']))
  with check (private.is_restaurant_member(restaurant_id, array['dono', 'gerente'])
    and (category_id is null or exists (select 1 from public.menu_categories c
      where c.id = category_id and c.restaurant_id = menu_items.restaurant_id)));

create policy menu_option_groups_read on public.menu_option_groups for select to anon, authenticated
  using (private.restaurant_visible(private.menu_item_restaurant(item_id))
    or private.is_restaurant_member(private.menu_item_restaurant(item_id)) or private.is_admin());
create policy menu_option_groups_write on public.menu_option_groups for all to authenticated
  using (private.is_restaurant_member(private.menu_item_restaurant(item_id), array['dono', 'gerente']))
  with check (private.is_restaurant_member(private.menu_item_restaurant(item_id), array['dono', 'gerente']));

create policy menu_options_read on public.menu_options for select to anon, authenticated
  using (private.restaurant_visible(private.option_group_restaurant(group_id))
    or private.is_restaurant_member(private.option_group_restaurant(group_id)) or private.is_admin());
create policy menu_options_write on public.menu_options for all to authenticated
  using (private.is_restaurant_member(private.option_group_restaurant(group_id), array['dono', 'gerente']))
  with check (private.is_restaurant_member(private.option_group_restaurant(group_id), array['dono', 'gerente']));

-- Pedidos: só leitura (criação e transições por RPC).
create policy food_orders_read on public.food_orders for select to authenticated
  using (private.can_see_food_order(id));
revoke insert, update, delete on public.food_orders from authenticated, anon;
create policy food_order_events_read on public.food_order_events for select to authenticated
  using (private.can_see_food_order(food_order_id));
revoke insert, update, delete on public.food_order_events from authenticated, anon;

create policy restaurant_reviews_read on public.restaurant_reviews for select to anon, authenticated
  using (private.restaurant_visible(restaurant_id) or private.is_restaurant_member(restaurant_id) or private.is_admin());
revoke insert, update, delete on public.restaurant_reviews from authenticated, anon;

-- Rewards: regras, níveis, prêmios e missões são públicos para quem está logado.
create policy reward_rules_read on public.reward_rules for select to authenticated using (true);
create policy reward_tiers_read on public.reward_tiers for select to authenticated using (true);
create policy reward_prizes_read on public.reward_prizes for select to authenticated using (active or private.is_admin());
create policy reward_missions_read on public.reward_missions for select to authenticated using (active or private.is_admin());
-- Dados pessoais: só o dono e o admin. Nenhuma escrita direta.
create policy reward_accounts_read on public.reward_accounts for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin());
create policy reward_ledger_read on public.reward_ledger for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin());
create policy reward_redemptions_read on public.reward_redemptions for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin());
create policy reward_mission_progress_read on public.reward_mission_progress for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin());
create policy reward_coupon_grants_read on public.reward_coupon_grants for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin());
create policy reward_coupon_uses_read on public.reward_coupon_uses for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin());
create policy customer_referral_codes_read on public.customer_referral_codes for select to authenticated
  using (profile_id = (select auth.uid()) or private.is_admin());
create policy customer_referrals_read on public.customer_referrals for select to authenticated
  using (referrer_id = (select auth.uid()) or referee_id = (select auth.uid()) or private.is_admin());
-- Cupons: só o admin lista (o cliente valida o código por RPC, sem descobrir os outros).
create policy reward_coupons_admin on public.reward_coupons for select to authenticated using (private.is_admin());

revoke insert, update, delete on
  public.reward_rules, public.reward_tiers, public.reward_accounts, public.reward_ledger, public.reward_prizes,
  public.reward_redemptions, public.reward_missions, public.reward_mission_progress, public.reward_coupons,
  public.reward_coupon_grants, public.reward_coupon_uses, public.customer_referral_codes, public.customer_referrals
  from authenticated, anon;

-- ─── Storage: fotos do Food (públicas; escrita pela equipe da loja) ─────────
-- Caminho: food/{restaurant_id}/{arquivo}
create or replace function private.try_uuid(p text)
returns uuid language sql immutable set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end;
$$;
grant execute on function private.try_uuid(text) to authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('food', 'food', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy food_member_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'food' and private.is_restaurant_member(private.try_uuid((storage.foldername(name))[1]), array['dono', 'gerente']));
create policy food_member_update on storage.objects for update to authenticated using (
  bucket_id = 'food' and private.is_restaurant_member(private.try_uuid((storage.foldername(name))[1]), array['dono', 'gerente']));
create policy food_member_delete on storage.objects for delete to authenticated using (
  bucket_id = 'food' and private.is_restaurant_member(private.try_uuid((storage.foldername(name))[1]), array['dono', 'gerente']));
-- Prêmios: food/premios/{arquivo}, só o admin.
create policy food_admin_write on storage.objects for all to authenticated
  using (bucket_id = 'food' and (storage.foldername(name))[1] = 'premios' and private.has_admin_role('operacao'))
  with check (bucket_id = 'food' and (storage.foldername(name))[1] = 'premios' and private.has_admin_role('operacao'));

-- ─── Realtime (respeita RLS) ────────────────────────────────────────────────
alter publication supabase_realtime add table
  public.food_orders, public.food_order_events, public.restaurants, public.menu_items, public.reward_accounts;
