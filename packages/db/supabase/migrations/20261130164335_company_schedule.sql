-- MotoFreela · Etapa 8 · modo empresa (faturado, limites), entregas agendadas e recorrentes.
alter type public.payment_method add value if not exists 'faturado';

-- ─── Limite mensal do colaborador ───────────────────────────────────────────
create or replace function private.company_month_spend(p_company uuid, p_profile uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(o.price_total) from public.orders o
    where o.company_id = p_company and o.customer_id = p_profile and o.status <> 'cancelada' and o.recurrence_rule is null
      and (o.created_at at time zone 'America/Sao_Paulo') >= date_trunc('month', now() at time zone 'America/Sao_Paulo')), 0)
  + coalesce((select sum(s.total) from public.shifts s
    where s.company_id = p_company and s.customer_id = p_profile and s.status in ('aguardando', 'confirmado', 'concluido')
      and (s.created_at at time zone 'America/Sao_Paulo') >= date_trunc('month', now() at time zone 'America/Sao_Paulo')), 0);
$$;

create or replace function private.check_company_limit(p_company uuid, p_amount numeric)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.company_members;
  v_spent numeric;
begin
  select * into m from public.company_members where company_id = p_company and profile_id = auth.uid();
  if m.company_id is null then
    raise exception 'Você não faz parte desta empresa' using errcode = '42501';
  end if;
  if m.role = 'admin' or m.monthly_limit is null then return; end if;
  v_spent := private.company_month_spend(p_company, auth.uid());
  if v_spent + p_amount > m.monthly_limit then
    raise exception 'Limite mensal da empresa atingido: usado % de %', private.brl(v_spent), private.brl(m.monthly_limit) using errcode = 'P0001';
  end if;
end $$;

-- ─── Recorrência (RRULE simples: FREQ=DAILY|WEEKLY;BYDAY=MO,TU…;UNTIL=AAAAMMDD;COUNT=n) ──
create or replace function private.valid_rrule(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p ~ '^FREQ=(DAILY|WEEKLY)(;BYDAY=(MO|TU|WE|TH|FR|SA|SU)(,(MO|TU|WE|TH|FR|SA|SU))*)?(;UNTIL=\d{8})?(;COUNT=\d{1,3})?$'
$$;

/** Próxima ocorrência depois de p_after, no mesmo horário local de p_base. */
create or replace function private.next_occurrence(p_rrule text, p_base timestamptz, p_after timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_base at time zone 'America/Sao_Paulo';
  v_time time := v_local::time;
  v_day date := greatest((p_after at time zone 'America/Sao_Paulo')::date, v_local::date);
  v_days text := substring(p_rrule from 'BYDAY=([A-Z,]+)');
  v_until date := to_date(substring(p_rrule from 'UNTIL=(\d{8})'), 'YYYYMMDD');
  v_codes text[] := array['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  v_ts timestamptz;
begin
  for i in 0..14 loop
    v_ts := (v_day + i + v_time) at time zone 'America/Sao_Paulo';
    continue when v_ts <= p_after;
    exit when v_until is not null and v_day + i > v_until;
    if p_rrule like 'FREQ=DAILY%' or v_days is null
       or v_codes[extract(dow from v_day + i)::int + 1] = any (string_to_array(v_days, ',')) then
      return v_ts;
    end if;
  end loop;
  return null;
end $$;

-- ─── Pedido Express / empresa / agendado / recorrente ──────────────────────
drop function if exists public.create_express_order(jsonb, jsonb, public.delivery_category, public.package_size, text, text, text, public.payment_method, uuid);
create or replace function public.create_express_order(
  p_pickup jsonb,
  p_dropoff jsonb,
  p_category public.delivery_category,
  p_size public.package_size,
  p_recipient_name text,
  p_recipient_phone text default null,
  p_notes text default null,
  p_payment_method public.payment_method default 'pix',
  p_company_id uuid default null,
  p_scheduled_for timestamptz default null,
  p_rrule text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_city uuid;
  v_pick uuid;
  v_drop uuid;
  a public.addresses;
  b public.addresses;
  v_km numeric;
  qt jsonb;
  o public.orders;
  v_when timestamptz := p_scheduled_for;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if p_company_id is not null and p_company_id not in (select private.my_company_ids()) then
    raise exception 'Você não faz parte desta empresa' using errcode = '42501';
  end if;
  if p_payment_method::text = 'faturado' and p_company_id is null then
    raise exception 'Faturado só para pedidos da empresa' using errcode = '22023';
  end if;
  if coalesce(trim(p_recipient_name), '') = '' then
    raise exception 'Informe quem vai receber' using errcode = '22023';
  end if;
  if p_recipient_phone is not null and p_recipient_phone !~ '^\+55\d{10,11}$' then
    raise exception 'WhatsApp do destinatário inválido' using errcode = '22023';
  end if;
  if p_rrule is not null then
    if not private.valid_rrule(p_rrule) then
      raise exception 'Regra de repetição inválida' using errcode = '22023';
    end if;
    if v_when is null then
      raise exception 'Escolha o horário da primeira entrega' using errcode = '22023';
    end if;
    v_when := private.next_occurrence(p_rrule, v_when, now() + interval '14 minutes');
    if v_when is null then
      raise exception 'A repetição não tem nenhuma data futura' using errcode = '22023';
    end if;
  end if;
  if v_when is not null and (v_when < now() + interval '15 minutes' or v_when > now() + interval '60 days') then
    raise exception 'Agende com pelo menos 15 minutos e até 60 dias de antecedência' using errcode = '22023';
  end if;
  select coalesce(p.city_id, (select id from public.cities where active order by created_at limit 1)) into v_city
  from public.profiles p where p.id = auth.uid();

  v_pick := private.resolve_order_address(p_pickup, v_city);
  v_drop := private.resolve_order_address(p_dropoff, v_city);
  select * into a from public.addresses where id = v_pick;
  select * into b from public.addresses where id = v_drop;
  v_km := greatest(0.5, round((public.haversine_km(a.lat, a.lng, b.lat, b.lng) * 1.3)::numeric, 1));
  if v_km > 40 then
    raise exception 'Destino fora da área atendida' using errcode = 'P0001';
  end if;
  qt := public.quote_express(v_city, v_km, p_size, coalesce(v_when, now()));
  if p_company_id is not null and p_rrule is null then
    perform private.check_company_limit(p_company_id, (qt ->> 'total')::numeric);
  end if;

  insert into public.orders (type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size, notes,
    recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance, price_fees,
    price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status,
    scheduled_for, recurrence_rule)
  values (case when p_company_id is null then 'express' else 'empresa' end::public.order_type, v_city, auth.uid(), p_company_id,
    v_pick, v_drop, p_category, p_size, nullif(trim(p_notes), ''), trim(p_recipient_name), p_recipient_phone, v_km,
    ceil(v_km * 3)::int + 3, (qt ->> 'pricing_rule_id')::uuid, (qt ->> 'base')::numeric, (qt ->> 'distance')::numeric,
    (qt ->> 'size_fee')::numeric + (qt ->> 'min_fare_adjustment')::numeric, (qt ->> 'service_fee')::numeric,
    (qt ->> 'night_surcharge')::numeric, (qt ->> 'total')::numeric, (qt ->> 'courier_amount')::numeric,
    (qt ->> 'platform_amount')::numeric, p_payment_method,
    case when p_payment_method = 'dinheiro' or p_rrule is not null then 'pendente'
         when p_payment_method::text = 'faturado' then 'autorizado' else 'pago' end::public.payment_status,
    v_when, p_rrule)
  returning * into o;

  if v_when is not null then
    return o; -- fica em `pendente` até a hora (release_scheduled_orders)
  end if;
  return private.apply_transition(o, 'buscando', 'sistema', null, null, null);
end $$;
revoke all on function public.create_express_order(jsonb, jsonb, public.delivery_category, public.package_size, text, text, text, public.payment_method, uuid, timestamptz, text) from public, anon;
grant execute on function public.create_express_order(jsonb, jsonb, public.delivery_category, public.package_size, text, text, text, public.payment_method, uuid, timestamptz, text) to authenticated;

-- Libera agendados na hora e gera as ocorrências das recorrências (pg_cron, a cada minuto).
create or replace function public.release_scheduled_orders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  c public.orders;
  n int := 0;
  v_next timestamptz;
  v_count int;
  v_done int;
begin
  perform set_config('mf.trusted', 'on', true);
  -- Únicos: viram busca 10 min antes do horário.
  for o in select * from public.orders where status = 'pendente' and recurrence_rule is null
      and scheduled_for is not null and scheduled_for <= now() + interval '10 minutes' for update skip locked loop
    perform private.apply_transition(o, 'buscando', 'sistema', null, null, null);
    n := n + 1;
  end loop;
  -- Recorrentes: cria a ocorrência como pedido filho e avança o modelo.
  for o in select * from public.orders where status = 'pendente' and recurrence_rule is not null
      and scheduled_for is not null and scheduled_for <= now() + interval '10 minutes' for update skip locked loop
    insert into public.orders (type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size, notes,
      recipient_id, recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance, price_fees,
      price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status, scheduled_for, parent_order_id)
    values (o.type, o.city_id, o.customer_id, o.company_id, o.pickup_address_id, o.dropoff_address_id, o.category, o.size, o.notes,
      o.recipient_id, o.recipient_name, o.recipient_phone, o.distance_km, o.duration_min, o.pricing_rule_id, o.price_base, o.price_distance,
      o.price_fees, o.price_service, o.price_night, o.price_total, o.courier_amount, o.platform_amount, o.payment_method,
      case when o.payment_method = 'dinheiro' then 'pendente' when o.payment_method::text = 'faturado' then 'autorizado' else 'pago' end::public.payment_status,
      o.scheduled_for, o.id)
    returning * into c;
    perform private.apply_transition(c, 'buscando', 'sistema', null, null, null);
    n := n + 1;
    select count(*) into v_done from public.orders where parent_order_id = o.id;
    v_count := nullif(substring(o.recurrence_rule from 'COUNT=(\d+)'), '')::int;
    v_next := case when v_count is not null and v_done >= v_count then null
      else private.next_occurrence(o.recurrence_rule, o.scheduled_for, o.scheduled_for + interval '1 minute') end;
    if v_next is null then
      update public.orders set status = 'cancelada', cancel_reason = 'Repetição encerrada' where id = o.id;
      insert into public.order_events (order_id, status, actor_kind, note) values (o.id, 'cancelada', 'sistema', 'Repetição encerrada');
    else
      update public.orders set scheduled_for = v_next where id = o.id;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.release_scheduled_orders() from public, anon, authenticated;
select cron.schedule('mf-release-scheduled', '* * * * *', 'select public.release_scheduled_orders()');

-- Turno pela empresa também respeita o limite do colaborador.
create or replace function private.on_company_shift()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.company_id is not null and auth.uid() is not null then
    perform private.check_company_limit(new.company_id, new.total);
  end if;
  return new;
end $$;
drop trigger if exists shifts_company_limit on public.shifts;
create trigger shifts_company_limit before insert on public.shifts for each row execute function private.on_company_shift();

-- ─── Painel da empresa ──────────────────────────────────────────────────────
create or replace function public.company_dashboard(p_company uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.companies;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_month timestamp := date_trunc('month', now() at time zone 'America/Sao_Paulo');
  me public.company_members;
begin
  select * into me from public.company_members where company_id = p_company and profile_id = auth.uid();
  if me.company_id is null and not private.is_admin() then
    raise exception 'Empresa não encontrada' using errcode = 'P0002';
  end if;
  select * into c from public.companies where id = p_company;
  return jsonb_build_object(
    'id', c.id, 'trade_name', c.trade_name, 'cnpj', c.cnpj, 'my_role', me.role, 'my_limit', me.monthly_limit,
    'my_spent', private.company_month_spend(p_company, auth.uid()),
    'members', (select count(*) from public.company_members where company_id = p_company and accepted_at is not null),
    'pending_invites', (select count(*) from public.company_invites where company_id = p_company and accepted_at is null),
    'entregas_hoje', (select count(*) from public.orders o where o.company_id = p_company and o.recurrence_rule is null
       and (o.created_at at time zone 'America/Sao_Paulo')::date = v_today and o.status <> 'pendente'),
    'em_andamento', (select count(*) from public.orders o where o.company_id = p_company
       and o.status in ('buscando', 'aceita', 'a_caminho_retirada', 'coletado', 'em_transito')),
    'gasto_mes', coalesce((select sum(o.price_total) from public.orders o where o.company_id = p_company and o.recurrence_rule is null
       and o.status <> 'cancelada' and o.status <> 'pendente' and (o.created_at at time zone 'America/Sao_Paulo') >= v_month), 0)
       + coalesce((select sum(s.total) from public.shifts s where s.company_id = p_company and s.status in ('confirmado', 'concluido')
       and (s.created_at at time zone 'America/Sao_Paulo') >= v_month), 0),
    'proximas', coalesce((select jsonb_agg(x order by x ->> 'at') from (
        select jsonb_build_object('kind', case when o.recurrence_rule is null then 'agendada' else 'recorrente' end, 'id', o.id,
          'at', o.scheduled_for, 'title', case when o.recurrence_rule is null then 'Entrega agendada' else 'Recorrente · ' || o.recipient_name end,
          'sub', a.street || ', ' || a.number, 'rrule', o.recurrence_rule, 'total', o.price_total) x
        from public.orders o join public.addresses a on a.id = o.dropoff_address_id
        where o.company_id = p_company and o.status = 'pendente' and o.scheduled_for is not null
        union all
        select jsonb_build_object('kind', 'turno', 'id', s.id, 'at', private.shift_at(s.date, s.start_time),
          'title', 'Turno · ' || p.full_name, 'sub', to_char(s.start_time, 'HH24"h"') || '–' || to_char(s.end_time, 'HH24"h"'),
          'status', s.status, 'total', s.total)
        from public.shifts s join public.profiles p on p.id = s.courier_id
        where s.company_id = p_company and s.status in ('aguardando', 'confirmado') and private.shift_at(s.date, s.end_time) > now()
        order by 1 limit 8) t), '[]'::jsonb),
    'favoritos', coalesce((select jsonb_agg(jsonb_build_object('courier_id', f.courier_id, 'name', p.full_name, 'count', f.n,
          'rating', cc.rating_avg) order by f.n desc)
        from (select courier_id, count(*) n from public.orders where company_id = p_company and status = 'entregue' and courier_id is not null
              group by courier_id order by count(*) desc limit 4) f
        join public.profiles p on p.id = f.courier_id join public.couriers cc on cc.profile_id = f.courier_id), '[]'::jsonb)
  );
end $$;

create or replace function public.company_team(p_company uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_company in (select private.my_company_ids()) or private.is_admin() then jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('profile_id', m.profile_id, 'name', p.full_name, 'phone', p.phone,
        'role', m.role, 'monthly_limit', m.monthly_limit, 'spent', private.company_month_spend(p_company, m.profile_id))
        order by m.role, p.full_name)
      from public.company_members m join public.profiles p on p.id = m.profile_id
      where m.company_id = p_company and m.accepted_at is not null), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'phone', i.phone, 'monthly_limit', i.monthly_limit,
        'created_at', i.created_at) order by i.created_at desc)
      from public.company_invites i where i.company_id = p_company and i.accepted_at is null), '[]'::jsonb)
  ) end;
$$;

do $$
declare f text;
begin
  foreach f in array array['public.company_dashboard(uuid)', 'public.company_team(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function private.check_company_limit(uuid, numeric) from public, anon;
revoke all on function private.company_month_spend(uuid, uuid) from public, anon;
grant execute on function private.check_company_limit(uuid, numeric) to authenticated;
grant execute on function private.company_month_spend(uuid, uuid) to authenticated;
grant execute on function private.valid_rrule(text) to authenticated;
grant execute on function private.next_occurrence(text, timestamptz, timestamptz) to authenticated;
