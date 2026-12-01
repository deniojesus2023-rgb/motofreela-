-- MotoFreela · Contratação pelo perfil (0% de comissão) e datas de pagamento/estorno.
-- A lógica de despacho direcionado entra na etapa de contratação; aqui só os dados.

alter table public.orders
  add column origin text not null default 'plataforma' check (origin in ('plataforma', 'perfil')),
  add column direct_courier_id uuid references public.couriers (profile_id) on delete set null,
  add column source_slug text,
  add column processing_fee numeric(10, 2) not null default 0 check (processing_fee >= 0),
  add column paid_at timestamptz,
  add column refunded_at timestamptz,
  add constraint orders_perfil_direct check (origin = 'plataforma' or direct_courier_id is not null);
create index orders_direct_courier_idx on public.orders (direct_courier_id, created_at desc)
  where direct_courier_id is not null;
create index orders_company_paid_idx on public.orders (company_id, paid_at) where company_id is not null and paid_at is not null;

alter table public.shifts
  add column origin text not null default 'plataforma' check (origin in ('plataforma', 'perfil')),
  add column source_slug text,
  add column processing_fee numeric(10, 2) not null default 0 check (processing_fee >= 0);

-- Processamento do pagamento (taxa do gateway): 1,99% enquanto não houver contrato definido.
insert into private.settings (key, value) values ('processing_pct', '0.0199'::jsonb) on conflict (key) do nothing;

create or replace function private.processing_pct()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::numeric from private.settings where key = 'processing_pct'), 0.0199);
$$;

/**
 * Datas de confirmação do pagamento e de estorno (base da receita elegível das indicações).
 * Nos pedidos da plataforma pagos por Pix, cartão ou fatura, registra a taxa do gateway (a plataforma absorve).
 */
create or replace function private.orders_payment_times()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.processing_fee = 0 and new.origin = 'plataforma'
     and new.payment_method in ('pix', 'cartao', 'faturado') then
    new.processing_fee := round(new.price_total * private.processing_pct(), 2);
  end if;
  if new.payment_status = 'pago' and (tg_op = 'INSERT' or old.payment_status is distinct from 'pago') then
    new.paid_at := coalesce(new.paid_at, now());
  end if;
  if new.payment_status = 'estornado' and (tg_op = 'INSERT' or old.payment_status is distinct from 'estornado') then
    new.refunded_at := coalesce(new.refunded_at, now());
  end if;
  return new;
end $$;
create trigger orders_payment_times before insert or update of payment_status on public.orders
  for each row execute function private.orders_payment_times();

-- Pedidos já pagos: a confirmação conta a partir da entrega.
update public.orders set paid_at = coalesce(delivered_at, updated_at) where payment_status = 'pago' and paid_at is null;
update public.orders set refunded_at = updated_at where payment_status = 'estornado' and refunded_at is null;

/** Desempenho da página do parceiro logado nos últimos N dias (com o período anterior para comparar). */
create or replace function public.my_page_stats(p_days int default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as (
    select now() - make_interval(days => greatest(1, least(p_days, 365))) as since,
           now() - make_interval(days => 2 * greatest(1, least(p_days, 365))) as prev
  )
  select jsonb_build_object(
    'views', (select count(*) from public.public_page_events e, w where e.courier_id = auth.uid() and e.kind = 'view' and e.created_at >= w.since),
    'views_prev', (select count(*) from public.public_page_events e, w where e.courier_id = auth.uid() and e.kind = 'view'
                   and e.created_at >= w.prev and e.created_at < w.since),
    'requests', (select count(*) from public.orders o, w where o.direct_courier_id = auth.uid() and o.origin = 'perfil' and o.created_at >= w.since)
              + (select count(*) from public.shifts s, w where s.courier_id = auth.uid() and s.origin = 'perfil' and s.created_at >= w.since),
    'requests_prev', (select count(*) from public.orders o, w where o.direct_courier_id = auth.uid() and o.origin = 'perfil'
                      and o.created_at >= w.prev and o.created_at < w.since)
              + (select count(*) from public.shifts s, w where s.courier_id = auth.uid() and s.origin = 'perfil'
                 and s.created_at >= w.prev and s.created_at < w.since),
    'completed', (select count(*) from public.orders o, w where o.courier_id = auth.uid() and o.origin = 'perfil' and o.status = 'entregue' and o.delivered_at >= w.since)
              + (select count(*) from public.shifts s, w where s.courier_id = auth.uid() and s.origin = 'perfil' and s.status = 'concluido' and s.updated_at >= w.since),
    'earnings', coalesce((select sum(o.courier_amount) from public.orders o, w where o.courier_id = auth.uid() and o.origin = 'perfil' and o.status = 'entregue' and o.delivered_at >= w.since), 0)
              + coalesce((select sum(s.courier_amount + s.extra_amount + s.fuel_amount + s.per_delivery_amount) from public.shifts s, w
                          where s.courier_id = auth.uid() and s.origin = 'perfil' and s.status = 'concluido' and s.updated_at >= w.since), 0)
  );
$$;
revoke all on function public.my_page_stats(int) from public, anon;
grant execute on function public.my_page_stats(int) to authenticated;
