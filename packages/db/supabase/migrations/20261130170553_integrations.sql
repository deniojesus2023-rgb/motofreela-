-- MotoFreela · Etapa 10 · integrações reais atrás de flags (mapas, pagamento, mensagens, push).

insert into private.settings (key, value) values
  ('payments_live', 'false'::jsonb),
  ('functions_url', to_jsonb('https://imokibfnwnkgfpeenzaf.supabase.co/functions/v1'::text))
on conflict (key) do nothing;

-- ─── Distância de rota (MapsProvider) ───────────────────────────────────────
create table if not exists public.route_cache (
  from_lat numeric(9, 4) not null,
  from_lng numeric(9, 4) not null,
  to_lat numeric(9, 4) not null,
  to_lng numeric(9, 4) not null,
  km numeric(6, 1) not null check (km > 0),
  minutes int,
  created_at timestamptz not null default now(),
  primary key (from_lat, from_lng, to_lat, to_lng)
);
alter table public.route_cache enable row level security; -- só a Edge Function (service role) escreve

create or replace function private.route_km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select km from public.route_cache
      where from_lat = round(a_lat::numeric, 4) and from_lng = round(a_lng::numeric, 4)
        and to_lat = round(b_lat::numeric, 4) and to_lng = round(b_lng::numeric, 4)
        and created_at > now() - interval '30 days'),
    greatest(0.5, round((public.haversine_km(a_lat, a_lng, b_lat, b_lng) * 1.3)::numeric, 1)));
$$;
grant execute on function private.route_km(double precision, double precision, double precision, double precision) to authenticated;

-- ─── Pagamento real (PaymentProvider) ───────────────────────────────────────
create or replace function private.payments_live()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select coalesce((select (value #>> '{}')::boolean from private.settings where key = 'payments_live'), false) $$;
grant execute on function private.payments_live() to authenticated;

-- Webhook do gateway (só service role): marca o pedido como pago.
create or replace function public.confirm_payment(p_order_id uuid, p_provider_ref text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('mf.trusted', 'on', true);
  update public.orders set payment_status = 'pago' where id = p_order_id and payment_status in ('pendente', 'autorizado');
  insert into public.order_events (order_id, status, actor_kind, note)
  select id, status, 'sistema', 'Pagamento confirmado · ' || p_provider_ref from public.orders where id = p_order_id;
end $$;
revoke all on function public.confirm_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.confirm_payment(uuid, text) to service_role;

-- Preço com a distância de rota e, com pagamento real ligado, Pix/cartão aguardando confirmação.
do $$
declare d text;
begin
  select pg_get_functiondef('public.create_express_order(jsonb,jsonb,public.delivery_category,public.package_size,text,text,text,public.payment_method,uuid,timestamptz,text)'::regprocedure) into d;
  d := replace(d, 'v_km := greatest(0.5, round((public.haversine_km(a.lat, a.lng, b.lat, b.lng) * 1.3)::numeric, 1));',
                  'v_km := private.route_km(a.lat, a.lng, b.lat, b.lng);');
  d := replace(d, $q$when p_payment_method::text = 'faturado' then 'autorizado' else 'pago' end::public.payment_status,$q$,
                  $q$when p_payment_method::text = 'faturado' then 'autorizado' when private.payments_live() then 'pendente' else 'pago' end::public.payment_status,$q$);
  if position('private.route_km' in d) = 0 or position('private.payments_live' in d) = 0 then
    raise exception 'create_express_order mudou: revise a migração de integrações';
  end if;
  execute d;
end $$;

-- ─── Notificações → Edge Function notify (push + WhatsApp) ──────────────────
create or replace function private.on_notification_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value #>> '{}' from private.settings where key = 'functions_url');
begin
  if v_url is not null then
    perform net.http_post(url := v_url || '/notify', body := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000);
  end if;
  return null;
end $$;
drop trigger if exists notifications_dispatch on public.notifications;
create trigger notifications_dispatch after insert on public.notifications
  for each row execute function private.on_notification_created();

-- Configuração do pagamento real também pelo painel (super-admin).
do $$
declare d text;
begin
  select pg_get_functiondef('public.admin_set_setting(text,jsonb)'::regprocedure) into d;
  d := replace(d, $q$p_key not in ('simulation', 'payout_fee', 'payout_min')$q$, $q$p_key not in ('simulation', 'payout_fee', 'payout_min', 'payments_live')$q$);
  execute d;
end $$;
