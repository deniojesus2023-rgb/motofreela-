-- Início do parceiro (50a–d): "Aceitas" = ofertas aceitas hoje (horário de São Paulo).
create or replace function public.courier_dashboard()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with tz as (select 'America/Sao_Paulo'::text z),
  w as (
    select e.amount, e.kind, (e.created_at at time zone (select z from tz)) as t from public.wallet_entries e where e.courier_id = auth.uid()
  ),
  now_l as (select (now() at time zone (select z from tz)) as n)
  select jsonb_build_object(
    'hoje', coalesce((select sum(amount) from w where kind in ('ganho', 'ajuste') and t::date = (select n::date from now_l)), 0),
    'semana', coalesce((select sum(amount) from w where kind in ('ganho', 'ajuste') and t >= date_trunc('week', (select n from now_l))), 0),
    'mes', coalesce((select sum(amount) from w where kind in ('ganho', 'ajuste') and t >= date_trunc('month', (select n from now_l))), 0),
    'saldo', coalesce((select sum(amount) from w), 0),
    'entregas_hoje', (select count(*) from public.orders o where o.courier_id = auth.uid() and o.status = 'entregue'
                       and (o.delivered_at at time zone (select z from tz))::date = (select n::date from now_l)),
    'aceitas_hoje', (select count(*) from public.order_offers f where f.courier_id = auth.uid() and f.response = 'aceita'
                       and (f.responded_at at time zone (select z from tz))::date = (select n::date from now_l)),
    'ofertas_abertas', (select count(*) from public.order_offers f where f.courier_id = auth.uid() and f.response is null and f.expires_at > now()),
    'online_min', coalesce((select private.courier_online_minutes(c) from public.couriers c where c.profile_id = auth.uid()), 0)
  );
$$;
