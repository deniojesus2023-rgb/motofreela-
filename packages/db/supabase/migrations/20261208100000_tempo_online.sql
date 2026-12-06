-- Tempo online do parceiro no dia (Início 41a/41b: "Xh YYmin").
-- Guarda quando ficou online e soma o tempo do dia ao ficar offline. Só o gatilho mexe nesses campos.

alter table public.couriers
  add column if not exists online_since timestamptz,
  add column if not exists online_day date,
  add column if not exists online_day_seconds integer not null default 0;

create or replace function private.courier_online_clock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  z constant text := 'America/Sao_Paulo';
  today date := (now() at time zone z)::date;
  day_start timestamptz := (today::timestamp at time zone z);
begin
  -- Ninguém escreve nesses campos direto.
  new.online_since := old.online_since;
  new.online_day := old.online_day;
  new.online_day_seconds := old.online_day_seconds;

  if new.online and not old.online then
    new.online_since := now();
  elsif old.online and not new.online then
    if new.online_day is distinct from today then
      new.online_day := today;
      new.online_day_seconds := 0;
    end if;
    if old.online_since is not null then
      new.online_day_seconds := new.online_day_seconds
        + greatest(0, extract(epoch from now() - greatest(old.online_since, day_start)))::int;
    end if;
    new.online_since := null;
  end if;
  return new;
end;
$$;

drop trigger if exists couriers_online_clock on public.couriers;
create trigger couriers_online_clock
  before update on public.couriers
  for each row execute function private.courier_online_clock();

-- Quem já está online começa a contar agora.
alter table public.couriers disable trigger couriers_online_clock;
update public.couriers set online_since = now() where online and online_since is null;
alter table public.couriers enable trigger couriers_online_clock;

-- Minutos online hoje (somados + sessão aberta).
create or replace function private.courier_online_minutes(c public.couriers)
returns integer
language sql
stable
set search_path = ''
as $$
  select ((
    case when c.online_day = (now() at time zone 'America/Sao_Paulo')::date then c.online_day_seconds else 0 end
    + case when c.online and c.online_since is not null then
        greatest(0, extract(epoch from now() - greatest(
          c.online_since,
          ((now() at time zone 'America/Sao_Paulo')::date::timestamp at time zone 'America/Sao_Paulo')
        )))::int
      else 0 end
  ) / 60)::int;
$$;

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
    'ofertas_abertas', (select count(*) from public.order_offers f where f.courier_id = auth.uid() and f.response is null and f.expires_at > now()),
    'online_min', coalesce((select private.courier_online_minutes(c) from public.couriers c where c.profile_id = auth.uid()), 0)
  );
$$;
