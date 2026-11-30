-- MotoFreela · 0002 · tabelas
-- Dinheiro em numeric(10,2) (reais). Coordenadas em double precision (WGS84).

-- ─── Cidades e regras de preço ──────────────────────────────────────────────
create table public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  uf char(2) not null,
  active boolean not null default false,
  timezone text not null default 'America/Sao_Paulo',
  center_lat double precision,
  center_lng double precision,
  created_at timestamptz not null default now(),
  unique (name, uf)
);

create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete cascade,
  base numeric(10, 2) not null check (base >= 0),
  per_km numeric(10, 2) not null check (per_km >= 0),
  small_fee numeric(10, 2) not null default 0 check (small_fee >= 0),
  medium_fee numeric(10, 2) not null check (medium_fee >= 0),
  large_fee numeric(10, 2) not null check (large_fee >= 0),
  service_fee numeric(10, 2) not null default 0 check (service_fee >= 0),
  night_mult numeric(4, 2) not null default 1 check (night_mult >= 1),
  night_start smallint not null default 22 check (night_start between 0 and 23),
  night_end smallint not null default 6 check (night_end between 0 and 23),
  platform_fee_pct numeric(5, 4) not null check (platform_fee_pct between 0 and 1),
  min_fare numeric(10, 2) not null check (min_fare >= 0),
  valid_from timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index pricing_rules_city_valid_idx on public.pricing_rules (city_id, valid_from desc);

-- ─── Perfis ─────────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'cliente',
  admin_role public.admin_role,
  full_name text not null default '',
  phone text unique check (phone is null or phone ~ '^\+55\d{10,11}$'),
  cpf_encrypted bytea,
  cpf_index text unique,
  cpf_masked text,
  avatar_url text,
  city_id uuid references public.cities (id) on delete set null,
  theme public.theme_pref not null default 'sistema',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_role_only_for_admin check (admin_role is null or role = 'admin')
);
create index profiles_city_idx on public.profiles (city_id);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Aceite de Termos e Política de Privacidade (LGPD): data e versão.
create table public.legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  document text not null check (document in ('termos', 'privacidade')),
  version text not null,
  accepted_at timestamptz not null default now(),
  user_agent text,
  unique (profile_id, document, version)
);

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  app text not null check (app in ('cliente', 'motoboy')),
  created_at timestamptz not null default now()
);
create index push_tokens_profile_idx on public.push_tokens (profile_id);

-- ─── Empresas ───────────────────────────────────────────────────────────────
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  cnpj text not null unique check (cnpj ~ '^\d{14}$'),
  legal_name text not null,
  trade_name text not null,
  main_address_id uuid,
  city_id uuid references public.cities (id) on delete set null,
  monthly_limit_default numeric(10, 2),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'solicitante',
  monthly_limit numeric(10, 2),
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (company_id, profile_id)
);
create index company_members_profile_idx on public.company_members (profile_id);

-- ─── Endereços e destinatários ──────────────────────────────────────────────
create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid references public.profiles (id) on delete cascade,
  company_id uuid references public.companies (id) on delete cascade,
  label text,
  street text not null,
  number text not null default 's/n',
  complement text,
  district text not null,
  city_id uuid not null references public.cities (id),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  notes text,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  constraint address_single_owner check (num_nonnulls(owner_profile_id, company_id) <= 1)
);
create index addresses_owner_idx on public.addresses (owner_profile_id);
create index addresses_company_idx on public.addresses (company_id);
alter table public.companies
  add constraint companies_main_address_fk foreign key (main_address_id) references public.addresses (id) on delete set null;

create table public.recipients (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid references public.profiles (id) on delete cascade,
  company_id uuid references public.companies (id) on delete cascade,
  name text not null,
  phone text check (phone is null or phone ~ '^\+55\d{10,11}$'),
  address_id uuid references public.addresses (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint recipient_single_owner check (num_nonnulls(owner_profile_id, company_id) = 1)
);
create index recipients_owner_idx on public.recipients (owner_profile_id);
create index recipients_company_idx on public.recipients (company_id);

-- ─── Motoboys ───────────────────────────────────────────────────────────────
create table public.couriers (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  bio text,
  years_exp smallint not null default 0 check (years_exp >= 0),
  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  deliveries_count integer not null default 0,
  show_rate smallint not null default 100 check (show_rate between 0 and 100),
  verified_at timestamptz,
  status public.courier_status not null default 'pendente',
  docs_pending boolean not null default false,
  online boolean not null default false,
  last_lat double precision,
  last_lng double precision,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index couriers_online_idx on public.couriers (online) where online;
create trigger couriers_touch before update on public.couriers
  for each row execute function private.touch_updated_at();

create table public.courier_documents (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  kind public.document_kind not null,
  storage_path text not null,
  status public.document_status not null default 'enviado',
  expires_at date,
  reviewer_id uuid references public.profiles (id) on delete set null,
  reason text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index courier_documents_courier_idx on public.courier_documents (courier_id, kind);
create index courier_documents_queue_idx on public.courier_documents (status) where status in ('enviado', 'em_analise');

create table public.courier_vehicles (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  model text not null,
  color text,
  plate text not null unique check (plate ~ '^[A-Z]{3}\d[A-Z0-9]\d{2}$'),
  year smallint check (year between 1980 and 2100),
  crlv_doc_id uuid references public.courier_documents (id) on delete set null,
  created_at timestamptz not null default now()
);
create index courier_vehicles_courier_idx on public.courier_vehicles (courier_id);

create table public.courier_equipment (
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  item text not null,
  primary key (courier_id, item)
);

create table public.courier_pricing (
  courier_id uuid primary key references public.couriers (profile_id) on delete cascade,
  shift_price numeric(10, 2) not null check (shift_price >= 0),
  shift_hours smallint not null default 5 check (shift_hours between 1 and 12),
  extra_hour numeric(10, 2) not null check (extra_hour >= 0),
  min_delivery numeric(10, 2) not null check (min_delivery >= 0),
  per_km numeric(10, 2) not null check (per_km >= 0),
  fuel_rule public.fuel_rule not null default 'incluso',
  fuel_allowance numeric(10, 2) not null default 0 check (fuel_allowance >= 0),
  per_delivery_package numeric(10, 2) not null default 0 check (per_delivery_package >= 0),
  updated_at timestamptz not null default now()
);
create trigger courier_pricing_touch before update on public.courier_pricing
  for each row execute function private.touch_updated_at();

create table public.pix_keys (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  type public.pix_key_type not null,
  key_masked text not null,
  key_encrypted bytea not null,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index pix_keys_courier_idx on public.pix_keys (courier_id);

-- ─── Pedidos ────────────────────────────────────────────────────────────────
create sequence public.order_code_seq start 20481;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('MF-' || lpad(nextval('public.order_code_seq')::text, 5, '0')),
  type public.order_type not null default 'express',
  status public.order_status not null default 'pendente',
  city_id uuid not null references public.cities (id),
  customer_id uuid not null references public.profiles (id),
  company_id uuid references public.companies (id),
  courier_id uuid references public.couriers (profile_id),
  pickup_address_id uuid not null references public.addresses (id),
  dropoff_address_id uuid not null references public.addresses (id),
  category public.delivery_category not null,
  size public.package_size not null,
  weight_kg numeric(5, 2) check (weight_kg is null or weight_kg between 0 and 15),
  notes text check (char_length(notes) <= 500),
  recipient_id uuid references public.recipients (id) on delete set null,
  recipient_name text not null,
  recipient_phone text check (recipient_phone is null or recipient_phone ~ '^\+55\d{10,11}$'),
  distance_km numeric(6, 1) not null check (distance_km >= 0),
  duration_min integer,
  pricing_rule_id uuid references public.pricing_rules (id),
  price_base numeric(10, 2) not null,
  price_distance numeric(10, 2) not null,
  price_fees numeric(10, 2) not null,
  price_service numeric(10, 2) not null default 0,
  price_night numeric(10, 2) not null default 0,
  price_total numeric(10, 2) not null check (price_total >= 0),
  courier_amount numeric(10, 2) not null,
  platform_amount numeric(10, 2) not null,
  payment_method public.payment_method not null,
  payment_status public.payment_status not null default 'pendente',
  scheduled_for timestamptz,
  recurrence_rule text,
  parent_order_id uuid references public.orders (id) on delete set null,
  expired_offers smallint not null default 0,
  cancel_reason text,
  cancelled_by uuid references public.profiles (id),
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_total_matches check (price_total = price_base + price_distance + price_fees + price_service + price_night),
  constraint orders_split_matches check (courier_amount + platform_amount = price_total)
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_company_idx on public.orders (company_id, created_at desc) where company_id is not null;
create index orders_courier_idx on public.orders (courier_id, created_at desc) where courier_id is not null;
create index orders_active_idx on public.orders (status) where status not in ('entregue', 'cancelada');
create index orders_pickup_idx on public.orders (pickup_address_id);
create index orders_dropoff_idx on public.orders (dropoff_address_id);
create trigger orders_touch before update on public.orders
  for each row execute function private.touch_updated_at();

-- Código de segurança: nunca lido direto. Só via RPC (cliente vê; motoboy valida).
create table public.order_secrets (
  order_id uuid primary key references public.orders (id) on delete cascade,
  code_encrypted bytea not null,
  code_hash text not null,
  attempts smallint not null default 0,
  locked boolean not null default false
);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.order_status not null,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_kind text not null check (actor_kind in ('cliente', 'motoboy', 'admin', 'sistema')),
  note text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

-- ─── Turnos ─────────────────────────────────────────────────────────────────
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id),
  customer_id uuid not null references public.profiles (id),
  company_id uuid references public.companies (id),
  courier_id uuid not null references public.couriers (profile_id),
  date date not null,
  start_time time not null,
  end_time time not null,
  address_id uuid not null references public.addresses (id),
  fuel_included boolean not null,
  per_delivery_fee_included boolean not null,
  notes text check (char_length(notes) <= 500),
  courier_amount numeric(10, 2) not null,
  extra_hours smallint not null default 0,
  extra_amount numeric(10, 2) not null default 0,
  fuel_amount numeric(10, 2) not null default 0,
  per_delivery_amount numeric(10, 2) not null default 0,
  fees numeric(10, 2) not null,
  total numeric(10, 2) not null,
  status public.shift_status not null default 'aguardando',
  respond_by timestamptz not null,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shift_time_order check (end_time > start_time),
  constraint shift_total_matches check (total = courier_amount + extra_amount + fuel_amount + per_delivery_amount + fees)
);
create index shifts_courier_idx on public.shifts (courier_id, date);
create index shifts_customer_idx on public.shifts (customer_id, date desc);
create index shifts_company_idx on public.shifts (company_id) where company_id is not null;
create index shifts_address_idx on public.shifts (address_id);
create trigger shifts_touch before update on public.shifts
  for each row execute function private.touch_updated_at();

create table public.courier_availability (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  weekday smallint check (weekday between 0 and 6),
  date date,
  start_time time not null,
  end_time time not null,
  kind public.availability_kind not null default 'disponivel',
  shift_id uuid references public.shifts (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint availability_weekday_or_date check (num_nonnulls(weekday, date) = 1),
  constraint availability_time_order check (end_time > start_time)
);
create index courier_availability_courier_idx on public.courier_availability (courier_id);
create index courier_availability_shift_idx on public.courier_availability (shift_id) where shift_id is not null;

create table public.order_offers (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders (id) on delete cascade,
  shift_id uuid references public.shifts (id) on delete cascade,
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  amount numeric(10, 2) not null,
  distance_km numeric(6, 1),
  expires_at timestamptz not null,
  response public.offer_response,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint offer_single_target check (num_nonnulls(order_id, shift_id) = 1)
);
create index order_offers_courier_idx on public.order_offers (courier_id, created_at desc);
create index order_offers_order_idx on public.order_offers (order_id) where order_id is not null;
create index order_offers_shift_idx on public.order_offers (shift_id) where shift_id is not null;
create unique index order_offers_one_pending on public.order_offers (coalesce(order_id, shift_id), courier_id) where response is null;

-- ─── Comprovante, avaliações e denúncias ────────────────────────────────────
create table public.proof_of_delivery (
  order_id uuid primary key references public.orders (id) on delete cascade,
  photo_path text,
  received_by text not null,
  signed_at timestamptz not null default now()
);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders (id) on delete cascade,
  shift_id uuid references public.shifts (id) on delete cascade,
  from_profile uuid not null references public.profiles (id) on delete cascade,
  to_profile uuid not null references public.profiles (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  tags text[] not null default '{}',
  comment text check (char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  constraint rating_single_target check (num_nonnulls(order_id, shift_id) = 1),
  constraint rating_not_self check (from_profile <> to_profile)
);
create unique index ratings_order_from_uidx on public.ratings (order_id, from_profile) where order_id is not null;
create unique index ratings_shift_from_uidx on public.ratings (shift_id, from_profile) where shift_id is not null;
create index ratings_to_idx on public.ratings (to_profile, created_at desc);
create index ratings_from_idx on public.ratings (from_profile);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_profile_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  reason text not null,
  details text check (char_length(details) <= 1000),
  status public.report_status not null default 'aberta',
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_reporter_idx on public.reports (reporter_id);
create index reports_target_idx on public.reports (target_profile_id);
create index reports_order_idx on public.reports (order_id);

-- ─── Mensagens ──────────────────────────────────────────────────────────────
create table public.threads (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique references public.orders (id) on delete cascade,
  shift_id uuid unique references public.shifts (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint thread_single_target check (num_nonnulls(order_id, shift_id) = 1)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_thread_idx on public.messages (thread_id, created_at);
create index messages_sender_idx on public.messages (sender_id);

-- ─── Carteira e repasses ────────────────────────────────────────────────────
create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0),
  fee numeric(10, 2) not null default 0 check (fee >= 0),
  pix_key_id uuid not null references public.pix_keys (id),
  status public.payout_status not null default 'solicitado',
  provider_ref text,
  failure_reason text,
  requested_at timestamptz not null default now(),
  paid_at timestamptz
);
create index payouts_courier_idx on public.payouts (courier_id, requested_at desc);
create index payouts_pix_key_idx on public.payouts (pix_key_id);

create table public.wallet_entries (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  kind public.wallet_kind not null,
  amount numeric(10, 2) not null,
  description text,
  order_id uuid references public.orders (id) on delete set null,
  shift_id uuid references public.shifts (id) on delete set null,
  payout_id uuid references public.payouts (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint wallet_sign check (
    (kind = 'ganho' and amount > 0) or (kind in ('taxa', 'saque') and amount < 0) or kind = 'ajuste'
  )
);
create index wallet_entries_courier_idx on public.wallet_entries (courier_id, created_at desc);
create index wallet_entries_order_idx on public.wallet_entries (order_id) where order_id is not null;
create index wallet_entries_shift_idx on public.wallet_entries (shift_id) where shift_id is not null;
create index wallet_entries_payout_idx on public.wallet_entries (payout_id) where payout_id is not null;

-- ─── Notificações, suporte e auditoria ──────────────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  channel public.notification_channel not null,
  template text not null,
  payload jsonb not null default '{}',
  status public.notification_status not null default 'pendente',
  read_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_profile_idx on public.notifications (profile_id, created_at desc);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  opener_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  shift_id uuid references public.shifts (id) on delete set null,
  category text not null,
  subject text not null,
  status public.ticket_status not null default 'aberto',
  priority public.ticket_priority not null default 'media',
  assignee_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_opener_idx on public.support_tickets (opener_id);
create index support_tickets_order_idx on public.support_tickets (order_id);
create index support_tickets_shift_idx on public.support_tickets (shift_id);
create index support_tickets_assignee_idx on public.support_tickets (assignee_id);
create index support_tickets_open_idx on public.support_tickets (status, priority) where status <> 'resolvido';
create trigger support_tickets_touch before update on public.support_tickets
  for each row execute function private.touch_updated_at();

create table public.admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_entity_idx on public.admin_audit (entity, entity_id);
create index admin_audit_admin_idx on public.admin_audit (admin_id, created_at desc);
