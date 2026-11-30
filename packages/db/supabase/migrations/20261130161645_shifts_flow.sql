-- MotoFreela · Etapa 6 · contratação por turno, agenda e conclusão automática.

-- ─── Preço do turno (igual a quoteShift do packages/core) ───────────────────
create or replace function public.quote_shift(
  p_courier uuid,
  p_start time,
  p_end time,
  p_include_per_delivery boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cp public.courier_pricing;
  v_pct numeric;
  v_hours int;
  v_hourly numeric;
  v_base_h int;
  v_extra_h int;
  v_courier numeric;
  v_extra numeric;
  v_fuel numeric;
  v_per numeric;
  v_sub numeric;
  v_fee numeric;
begin
  select * into cp from public.courier_pricing where courier_id = p_courier;
  if cp.courier_id is null or not exists (select 1 from public.couriers where profile_id = p_courier and status = 'aprovado') then
    raise exception 'Profissional indisponível para turnos' using errcode = 'P0002';
  end if;
  if p_end <= p_start then
    raise exception 'O fim do turno precisa ser depois do início' using errcode = '22023';
  end if;
  v_hours := ceil(extract(epoch from (p_end - p_start)) / 3600)::int;
  if v_hours < 1 or v_hours > 14 then
    raise exception 'Turno deve ter de 1 a 14 horas' using errcode = '22023';
  end if;
  select r.platform_fee_pct into v_pct from public.pricing_rules r
    join public.profiles p on p.city_id = r.city_id
    where p.id = p_courier and r.valid_from <= now() order by r.valid_from desc limit 1;
  v_pct := coalesce(v_pct, 0.08);
  v_hourly := round(cp.shift_price / cp.shift_hours, 2);
  v_base_h := least(v_hours, cp.shift_hours);
  v_extra_h := greatest(0, v_hours - cp.shift_hours);
  v_courier := v_base_h * v_hourly;
  v_extra := v_extra_h * cp.extra_hour;
  v_fuel := case when cp.fuel_rule = 'parte' then cp.fuel_allowance else 0 end;
  v_per := case when p_include_per_delivery then cp.per_delivery_package else 0 end;
  v_sub := v_courier + v_extra + v_fuel + v_per;
  v_fee := round(v_sub * v_pct, 2);
  return jsonb_build_object(
    'hours', v_hours, 'hourly_rate', v_hourly, 'base_hours', v_base_h, 'extra_hours', v_extra_h,
    'courier_amount', v_courier, 'extra_amount', v_extra, 'fuel_amount', v_fuel, 'fuel_included', cp.fuel_rule = 'incluso',
    'per_delivery_amount', v_per, 'per_delivery_package', cp.per_delivery_package, 'subtotal', v_sub,
    'fees', v_fee, 'platform_fee_pct', v_pct, 'total', v_sub + v_fee);
end $$;

-- Horário do turno em São Paulo → timestamptz.
create or replace function private.shift_at(p_date date, p_time time)
returns timestamptz
language sql
immutable
set search_path = ''
as $$ select (p_date + p_time) at time zone 'America/Sao_Paulo' $$;

-- ─── Proposta de turno (cliente ou empresa) ─────────────────────────────────
create or replace function public.create_shift(
  p_courier uuid,
  p_date date,
  p_start time,
  p_end time,
  p_address jsonb,
  p_include_per_delivery boolean default false,
  p_notes text default null,
  p_company uuid default null
)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  q jsonb;
  s public.shifts;
  v_addr uuid;
  v_respond timestamptz;
  a public.addresses;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role not in ('cliente', 'empresa_membro') then
    raise exception 'Só clientes e empresas contratam turnos' using errcode = '42501';
  end if;
  if p_company is not null and p_company not in (select private.my_company_ids()) then
    raise exception 'Empresa não encontrada' using errcode = 'P0002';
  end if;
  if private.shift_at(p_date, p_start) < now() + interval '30 minutes' then
    raise exception 'Escolha um horário com pelo menos 30 minutos de antecedência' using errcode = '22023';
  end if;
  if p_date > (now() at time zone 'America/Sao_Paulo')::date + 60 then
    raise exception 'Turnos podem ser marcados com até 60 dias' using errcode = '22023';
  end if;
  q := public.quote_shift(p_courier, p_start, p_end, p_include_per_delivery);
  if exists (
    select 1 from public.shifts x where x.courier_id = p_courier and x.date = p_date and x.status = 'confirmado'
      and (x.start_time, x.end_time) overlaps (p_start, p_end)
  ) or exists (
    select 1 from public.courier_availability v where v.courier_id = p_courier and v.kind = 'bloqueado'
      and (v.date = p_date or (v.date is null and v.weekday = extract(dow from p_date)))
      and (v.start_time, v.end_time) overlaps (p_start, p_end)
  ) then
    raise exception 'O profissional não está disponível nesse horário' using errcode = 'P0001';
  end if;

  v_addr := private.resolve_order_address(p_address, me.city_id);
  select * into a from public.addresses where id = v_addr;
  v_respond := least(now() + interval '10 minutes', private.shift_at(p_date, p_start));

  insert into public.shifts (city_id, customer_id, company_id, courier_id, date, start_time, end_time, address_id,
    fuel_included, per_delivery_fee_included, notes, courier_amount, extra_hours, extra_amount, fuel_amount,
    per_delivery_amount, fees, total, status, respond_by)
  values (me.city_id, me.id, p_company, p_courier, p_date, p_start, p_end, v_addr,
    (q ->> 'fuel_included')::boolean, p_include_per_delivery, nullif(trim(p_notes), ''), (q ->> 'courier_amount')::numeric,
    (q ->> 'extra_hours')::int, (q ->> 'extra_amount')::numeric, (q ->> 'fuel_amount')::numeric,
    (q ->> 'per_delivery_amount')::numeric, (q ->> 'fees')::numeric, (q ->> 'total')::numeric, 'aguardando', v_respond)
  returning * into s;

  insert into public.order_offers (shift_id, courier_id, amount, expires_at)
  values (s.id, p_courier, (q ->> 'subtotal')::numeric, v_respond);

  -- MessagingProvider (mock): mensagem de nova oportunidade de turno.
  insert into public.notifications (profile_id, channel, template, payload, status, sent_at)
  values (p_courier, 'whatsapp', 'nova_oportunidade_turno', jsonb_build_object(
    'shift_id', s.id, 'quem', coalesce((select trade_name from public.companies where id = p_company), me.full_name),
    'data', to_char(p_date, 'DD/MM'), 'inicio', to_char(p_start, 'HH24"h"MI'), 'fim', to_char(p_end, 'HH24"h"MI'),
    'endereco', a.street || ', ' || a.number || ' · ' || a.district, 'valor', (q ->> 'subtotal')::numeric,
    'botoes', jsonb_build_array('Aceitar', 'Recusar', 'Ver detalhes')), 'simulada', now());
  return s;
end $$;

-- ─── Recusa/vencimento: turno volta como recusado ───────────────────────────
create or replace function private.on_offer_refused()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.order_id is not null and new.response = 'recusada' and old.response is null then
    update public.orders set expired_offers = expired_offers + 1 where id = new.order_id and status = 'buscando';
  end if;
  if new.shift_id is not null and new.response in ('recusada', 'expirada') and old.response is null then
    update public.shifts set status = 'recusado',
      cancel_reason = case when new.response = 'expirada' then 'Sem resposta no prazo' else 'Recusado pelo profissional' end
    where id = new.shift_id and status = 'aguardando';
  end if;
  return null;
end $$;

-- ─── Cancelar turno ─────────────────────────────────────────────────────────
create or replace function public.cancel_shift(p_shift uuid, p_reason text default null)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shifts;
  v_by_courier boolean;
begin
  select * into s from public.shifts where id = p_shift for update;
  if s.id is null or not (s.customer_id = auth.uid() or s.courier_id = auth.uid()
     or s.company_id in (select private.my_company_ids()) or private.is_admin()) then
    raise exception 'Turno não encontrado' using errcode = 'P0002';
  end if;
  if s.status not in ('aguardando', 'confirmado') then
    raise exception 'Este turno não pode mais ser cancelado' using errcode = 'P0001';
  end if;
  if private.shift_at(s.date, s.start_time) <= now() then
    raise exception 'O turno já começou; fale com o suporte' using errcode = 'P0001';
  end if;
  v_by_courier := s.courier_id = auth.uid();
  if v_by_courier and coalesce(trim(p_reason), '') = '' then
    raise exception 'Motivo obrigatório' using errcode = 'P0001';
  end if;
  update public.shifts set status = 'cancelado',
    cancel_reason = coalesce(nullif(trim(p_reason), ''), case when v_by_courier then 'Cancelado pelo profissional' else 'Cancelado pelo cliente' end)
  where id = s.id returning * into s;
  update public.order_offers set response = 'expirada', responded_at = now() where shift_id = s.id and response is null;
  delete from public.courier_availability where shift_id = s.id;
  insert into public.notifications (profile_id, channel, template, payload, status, sent_at)
  values (case when v_by_courier then s.customer_id else s.courier_id end, 'whatsapp', 'cancelamento',
    jsonb_build_object('title', 'Turno cancelado', 'body', to_char(s.date, 'DD/MM') || ' · ' || to_char(s.start_time, 'HH24"h"') ||
      '–' || to_char(s.end_time, 'HH24"h"') || E'\n' || s.cancel_reason, 'shift_id', s.id), 'simulada', now());
  return s;
end $$;

-- ─── Conclusão automática: credita o profissional no fim do turno ───────────
create or replace function public.complete_shifts()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shifts;
  n int := 0;
begin
  for s in
    update public.shifts set status = 'concluido'
    where status = 'confirmado' and private.shift_at(date, end_time) <= now()
    returning *
  loop
    insert into public.wallet_entries (courier_id, kind, amount, description, shift_id)
    values (s.courier_id, 'ganho', s.courier_amount + s.extra_amount + s.fuel_amount + s.per_delivery_amount,
      'Turno ' || to_char(s.date, 'DD/MM') || ' ' || to_char(s.start_time, 'HH24"h"') || '–' || to_char(s.end_time, 'HH24"h"'), s.id);
    n := n + 1;
  end loop;
  -- Propostas que passaram do prazo sem resposta.
  update public.order_offers set response = 'expirada', responded_at = now()
    where shift_id is not null and response is null and expires_at <= now();
  return n;
end $$;

-- ─── Próximo turno do parceiro (Início) ─────────────────────────────────────
create or replace function public.courier_next_shift()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', s.id, 'date', s.date, 'start_time', s.start_time, 'end_time', s.end_time,
    'amount', s.courier_amount + s.extra_amount + s.fuel_amount + s.per_delivery_amount,
    'quem', coalesce(c.trade_name, p.full_name), 'endereco', a.street || ', ' || a.number || ' · ' || a.district,
    'lat', a.lat, 'lng', a.lng, 'starts_at', private.shift_at(s.date, s.start_time))
  from public.shifts s
  join public.profiles p on p.id = s.customer_id
  left join public.companies c on c.id = s.company_id
  join public.addresses a on a.id = s.address_id
  where s.courier_id = auth.uid() and s.status = 'confirmado' and private.shift_at(s.date, s.end_time) > now()
  order by s.date, s.start_time
  limit 1;
$$;

-- Cliente vê nome e foto do profissional contratado; profissional vê quem contratou.
create or replace function public.shift_parties(p_shift uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('courier_name', pc.full_name, 'customer_name', coalesce(c.trade_name, pu.full_name),
    'courier_phone', case when s.status = 'confirmado' then pc.phone end,
    'customer_phone', case when s.status = 'confirmado' then pu.phone end)
  from public.shifts s
  join public.profiles pc on pc.id = s.courier_id
  join public.profiles pu on pu.id = s.customer_id
  left join public.companies c on c.id = s.company_id
  where s.id = p_shift and private.can_see_shift(s.id);
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.quote_shift(uuid, time, time, boolean)',
    'public.create_shift(uuid, date, time, time, jsonb, boolean, text, uuid)',
    'public.cancel_shift(uuid, text)', 'public.courier_next_shift()', 'public.shift_parties(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function public.complete_shifts() from public, anon, authenticated;
revoke all on function private.shift_at(date, time) from public, anon;
grant execute on function private.shift_at(date, time) to authenticated;

select cron.schedule('mf-complete-shifts', '* * * * *', 'select public.complete_shifts()');
