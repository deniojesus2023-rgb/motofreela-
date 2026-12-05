-- Campanhas (etapa 3): bônus por entrega em horário de pico, chuva ou alta demanda.
-- A parte do cliente entra no frete sem linha própria (vai junto da taxa de tamanho). O motoboy recebe o bônus na
-- carteira quando conclui a entrega, até o limite semanal da campanha. A chuva vem do Open-Meteo (pg_net, a cada 10 min).

-- ─── Clima por cidade ───────────────────────────────────────────────────────
create table public.city_weather (
  city_id uuid primary key references public.cities (id) on delete cascade,
  raining boolean not null default false,
  precip_mm numeric(6, 2),
  weather_code int,
  checked_at timestamptz,
  -- Ajuste manual do admin (vale até manual_until).
  manual_raining boolean,
  manual_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.city_weather enable row level security;
create policy city_weather_admin_read on public.city_weather for select to authenticated
  using (private.has_admin_role('operacao'));

create table private.weather_requests (
  request_id bigint primary key,
  city_id uuid not null references public.cities (id) on delete cascade,
  created_at timestamptz not null default now()
);

/** Está chovendo agora? (ajuste manual vence; leitura automática vale por 40 min) */
create or replace function private.city_raining(p_city uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select case when w.manual_until > now() then w.manual_raining
                               when w.checked_at > now() - interval '40 minutes' then w.raining
                               else false end
                   from public.city_weather w where w.city_id = p_city), false);
$$;

/** Lê as respostas pendentes do Open-Meteo e pede de novo para as cidades com campanha de chuva no ar. */
create or replace function public.weather_tick()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  q record;
  j jsonb;
  v_mm numeric;
  v_code int;
  n int := 0;
begin
  for q in select wr.request_id, wr.city_id, r.status_code, r.content, wr.created_at
      from private.weather_requests wr left join net._http_response r on r.id = wr.request_id loop
    if q.status_code is null then
      -- Sem resposta em 30 min: desiste deste pedido.
      if q.created_at < now() - interval '30 minutes' then
        delete from private.weather_requests where request_id = q.request_id;
      end if;
      continue;
    end if;
    begin
      j := q.content::jsonb -> 'current';
    exception when others then
      j := null;
    end;
    if q.status_code = 200 and j is not null then
      v_mm := coalesce((j ->> 'precipitation')::numeric, (j ->> 'rain')::numeric, 0);
      v_code := (j ->> 'weather_code')::int;
      insert into public.city_weather (city_id, raining, precip_mm, weather_code, checked_at, updated_at)
      values (q.city_id, v_mm >= 0.1 or v_code between 51 and 67 or v_code between 80 and 82 or v_code >= 95,
        v_mm, v_code, now(), now())
      on conflict (city_id) do update set raining = excluded.raining, precip_mm = excluded.precip_mm,
        weather_code = excluded.weather_code, checked_at = excluded.checked_at, updated_at = now();
      n := n + 1;
    end if;
    delete from private.weather_requests where request_id = q.request_id;
  end loop;

  -- Novos pedidos (só onde há campanha de chuva ativa e a cidade tem coordenadas).
  for q in select ci.id, ci.center_lat, ci.center_lng from public.cities ci
      where ci.active and ci.center_lat is not null and ci.center_lng is not null
        and exists (select 1 from public.campaigns c where c.kind = 'bonus_entrega' and c.status = 'ativa'
                    and c.starts_at <= now() + interval '15 minutes' and (c.ends_at is null or c.ends_at > now())
                    and (c.city_id is null or c.city_id = ci.id)
                    and coalesce((c.config -> 'triggers' ->> 'rain')::boolean, false))
        and not exists (select 1 from private.weather_requests wr where wr.city_id = ci.id)
        and not exists (select 1 from public.city_weather w where w.city_id = ci.id and w.checked_at > now() - interval '8 minutes') loop
    insert into private.weather_requests (request_id, city_id)
    values (net.http_get(
      'https://api.open-meteo.com/v1/forecast?latitude=' || round(q.center_lat::numeric, 4)
        || '&longitude=' || round(q.center_lng::numeric, 4) || '&current=precipitation,rain,weather_code',
      timeout_milliseconds := 8000), q.id);
  end loop;
  return n;
end $$;
revoke all on function public.weather_tick() from public, anon, authenticated;
select cron.schedule('mf-weather', '*/10 * * * *', 'select public.weather_tick()');

-- ─── Gatilhos ───────────────────────────────────────────────────────────────
/** Alta demanda: pedidos esperando motoboy (buscando ou sem profissionais, últimos 45 min) ≥ 3 e ≥ motoboys livres. */
create or replace function private.city_high_demand(p_city uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select count(*) n from public.orders where city_id = p_city and status in ('buscando', 'sem_profissionais')
      and created_at > now() - interval '45 minutes'
  ), f as (
    select count(*) n from public.couriers c join public.profiles p on p.id = c.profile_id
    where c.online and c.status = 'aprovado' and p.city_id = p_city
      and not exists (select 1 from public.orders o where o.courier_id = c.profile_id
                      and o.status in ('aceita', 'a_caminho_retirada', 'coletado', 'em_transito'))
  )
  select b.n >= 3 and b.n >= f.n from b, f;
$$;

/** Admin: força chuva (true), força sem chuva (false) por 3 h, ou volta ao automático (null). */
create or replace function public.admin_set_rain(p_city uuid, p_raining boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_admin_role('operacao') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  insert into public.city_weather (city_id, manual_raining, manual_until, updated_at)
  values (p_city, p_raining, case when p_raining is null then null else now() + interval '3 hours' end, now())
  on conflict (city_id) do update set manual_raining = excluded.manual_raining, manual_until = excluded.manual_until,
    updated_at = now();
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'chuva_manual', 'cidade', p_city::text, jsonb_build_object('raining', p_raining));
  return public.admin_city_weather(p_city);
end $$;
revoke all on function public.admin_set_rain(uuid, boolean) from public, anon;
grant execute on function public.admin_set_rain(uuid, boolean) to authenticated;

create or replace function public.admin_city_weather(p_city uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not private.has_admin_role('operacao') then null else
    jsonb_build_object('city_id', p_city, 'raining', private.city_raining(p_city),
      'auto_raining', w.raining, 'precip_mm', w.precip_mm, 'checked_at', w.checked_at,
      'manual', case when w.manual_until > now() then w.manual_raining end, 'manual_until',
      case when w.manual_until > now() then w.manual_until end,
      'demand', private.city_high_demand(p_city))
  end
  from (select 1) x left join public.city_weather w on w.city_id = p_city;
$$;

/** Motivo do bônus desta campanha agora ('horario', 'chuva', 'demanda') ou null. */
create or replace function private.campaign_bonus_reason(c public.campaigns, p_city uuid, p_at timestamptz)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_local timestamp;
  v_dow int;
  v_time time;
  s jsonb;
  v_start time;
  v_end time;
begin
  if c.kind <> 'bonus_entrega' or c.status <> 'ativa' or c.starts_at > p_at or (c.ends_at is not null and c.ends_at <= p_at)
     or (c.city_id is not null and c.city_id <> p_city) then
    return null;
  end if;
  select timezone into v_tz from public.cities where id = p_city;
  v_local := p_at at time zone coalesce(v_tz, 'America/Sao_Paulo');
  v_dow := extract(dow from v_local)::int;
  v_time := v_local::time;
  for s in select * from jsonb_array_elements(coalesce(c.config -> 'triggers' -> 'schedule', '[]'::jsonb)) loop
    v_start := (s ->> 'start')::time;
    v_end := (s ->> 'end')::time;
    if v_end > v_start then
      if v_time >= v_start and v_time < v_end and (s -> 'days') @> to_jsonb(v_dow) then return 'horario'; end if;
    else
      -- Vira a meia-noite (ex.: 22:00 → 02:00): depois da meia-noite conta o dia anterior.
      if v_time >= v_start and (s -> 'days') @> to_jsonb(v_dow) then return 'horario'; end if;
      if v_time < v_end and (s -> 'days') @> to_jsonb((v_dow + 6) % 7) then return 'horario'; end if;
    end if;
  end loop;
  if coalesce((c.config -> 'triggers' ->> 'rain')::boolean, false) and private.city_raining(p_city) then
    return 'chuva';
  end if;
  if coalesce((c.config -> 'triggers' ->> 'demand')::boolean, false) and private.city_high_demand(p_city) then
    return 'demanda';
  end if;
  return null;
end $$;

/** Melhor bônus valendo agora na cidade: valor ao motoboy e quanto o cliente e a plataforma pagam. */
create or replace function private.delivery_bonus(p_city uuid, p_at timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_reason text;
  v_amount numeric;
  v_plat numeric;
  best jsonb;
begin
  if p_city is null then return null; end if;
  for c in select * from public.campaigns where kind = 'bonus_entrega' and status = 'ativa'
      and (city_id is null or city_id = p_city) order by (config ->> 'amount')::numeric desc, created_at loop
    v_reason := private.campaign_bonus_reason(c, p_city, coalesce(p_at, now()));
    continue when v_reason is null;
    v_amount := round(coalesce((c.config ->> 'amount')::numeric, 0), 2);
    continue when v_amount <= 0;
    v_plat := case c.config ->> 'paid_by'
                when 'plataforma' then v_amount
                when 'ambos' then least(v_amount, round(coalesce((c.config ->> 'platform_amount')::numeric, v_amount / 2), 2))
                else 0 end;
    best := jsonb_build_object('campaign_id', c.id, 'amount', v_amount, 'customer', v_amount - v_plat,
      'platform', v_plat, 'reason', v_reason);
    exit;
  end loop;
  return best;
end $$;
revoke all on function private.delivery_bonus(uuid, timestamptz) from public, anon, authenticated;

-- ─── Cotação: a parte do cliente entra no frete (junto da taxa de tamanho) ──
create or replace function public.quote_express(
  p_city uuid,
  p_distance_km numeric,
  p_size public.package_size,
  p_at timestamptz default now()
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.pricing_rules;
  v_tz text;
  v_km numeric := round(p_distance_km, 1);
  v_dist numeric;
  v_size numeric;
  v_raw numeric;
  v_floor numeric;
  v_hour int;
  v_night boolean;
  v_freight numeric;
  v_platform numeric;
  v_extra numeric;
begin
  if p_distance_km is null or p_distance_km < 0 or p_distance_km > 200 then
    raise exception 'Distância inválida' using errcode = '22023';
  end if;
  r := private.current_pricing_rule(p_city, p_at);
  if r.id is null then
    raise exception 'Cidade sem regra de preço' using errcode = 'P0002';
  end if;
  select timezone into v_tz from public.cities where id = p_city;

  v_dist := round(v_km * r.per_km, 2);
  v_size := case p_size when 'P' then r.small_fee when 'M' then r.medium_fee else r.large_fee end;
  v_raw := r.base + v_dist + v_size;
  v_floor := greatest(r.min_fare, v_raw);
  v_hour := extract(hour from p_at at time zone v_tz);
  v_night := case when r.night_start > r.night_end then v_hour >= r.night_start or v_hour < r.night_end
                  else v_hour >= r.night_start and v_hour < r.night_end end;
  v_freight := case when v_night then round(v_floor * r.night_mult, 2) else v_floor end;
  v_platform := round(v_freight * r.platform_fee_pct, 2) + r.service_fee;
  -- Bônus de campanha pago pelo cliente: sem linha própria. A MotoFreela recebe e repassa ao motoboy na entrega.
  v_extra := coalesce((private.delivery_bonus(p_city, p_at) ->> 'customer')::numeric, 0);

  return jsonb_build_object(
    'pricing_rule_id', r.id,
    'distance_km', v_km,
    'base', r.base,
    'distance', v_dist,
    'size_fee', v_size + v_extra,
    'min_fare_adjustment', v_floor - v_raw,
    'night_surcharge', v_freight - v_floor,
    'service_fee', r.service_fee,
    'freight', v_freight + v_extra,
    'total', v_freight + r.service_fee + v_extra,
    'courier_amount', v_freight + r.service_fee - v_platform,
    'platform_amount', v_platform + v_extra,
    'is_night', v_night
  );
end $$;
revoke all on function public.quote_express(uuid, numeric, public.package_size, timestamptz) from public, anon;
grant execute on function public.quote_express(uuid, numeric, public.package_size, timestamptz) to authenticated;

-- ─── Pedido guarda o bônus; entrega concluída paga o motoboy ────────────────
alter table public.orders
  add column if not exists campaign_id uuid references public.campaigns (id) on delete set null,
  add column if not exists campaign_bonus numeric(10, 2) not null default 0 check (campaign_bonus >= 0),
  add column if not exists campaign_platform numeric(10, 2) not null default 0 check (campaign_platform >= 0);

-- Mesmo momento da cotação: entrega do Food cota agora; agendadas cotam no horário marcado.
create or replace function private.on_order_campaign_bonus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  b jsonb;
begin
  -- Contratação direta (perfil): o parceiro já recebe o frete inteiro, incluindo a parte do cliente.
  if new.pricing_rule_id is null or new.campaign_id is not null or new.origin = 'perfil' then return new; end if;
  b := private.delivery_bonus(new.city_id,
    case when new.food_order_id is not null then now() else coalesce(new.scheduled_for, now()) end);
  if b is not null then
    new.campaign_id := (b ->> 'campaign_id')::uuid;
    new.campaign_bonus := (b ->> 'amount')::numeric;
    new.campaign_platform := (b ->> 'platform')::numeric;
  end if;
  return new;
end $$;
drop trigger if exists orders_campaign_bonus on public.orders;
create trigger orders_campaign_bonus before insert on public.orders
  for each row execute function private.on_order_campaign_bonus();

create table public.campaign_bonus_payouts (
  order_id uuid primary key references public.orders (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  amount numeric(10, 2) not null check (amount >= 0),
  platform_part numeric(10, 2) not null default 0,
  -- Valor do pedido que não foi pago por causa do limite semanal (fica com a MotoFreela).
  capped numeric(10, 2) not null default 0,
  wallet_entry_id uuid references public.wallet_entries (id) on delete set null,
  created_at timestamptz not null default now()
);
create index campaign_bonus_payouts_courier_idx on public.campaign_bonus_payouts (courier_id, campaign_id, created_at desc);
create index campaign_bonus_payouts_campaign_idx on public.campaign_bonus_payouts (campaign_id);
alter table public.campaign_bonus_payouts enable row level security;
create policy campaign_bonus_payouts_read on public.campaign_bonus_payouts for select to authenticated
  using (courier_id = (select auth.uid()) or private.has_admin_role('operacao'));

/** Início da semana (segunda, 0h) no fuso da cidade. */
create or replace function private.week_start(p_city uuid, p_at timestamptz default now())
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (date_trunc('week', p_at at time zone coalesce(tz, 'America/Sao_Paulo'))) at time zone coalesce(tz, 'America/Sao_Paulo')
  from (select (select timezone from public.cities where id = p_city) tz) x;
$$;

-- O gasto da campanha conta também a parte do bônus paga pela plataforma.
create or replace function private.campaign_spent(p_campaign uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(amount) from public.campaign_rewards where campaign_id = p_campaign and status <> 'cancelado'), 0)
       + coalesce((select sum(platform_part) from public.campaign_bonus_payouts where campaign_id = p_campaign), 0);
$$;

create or replace function private.on_delivery_bonus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_cap numeric;
  v_week numeric;
  v_pay numeric;
  v_plat numeric;
  v_wallet uuid;
  v_city uuid;
begin
  if not (new.status = 'entregue' and old.status is distinct from 'entregue' and new.courier_id is not null
          and new.campaign_id is not null and new.campaign_bonus > 0) then
    return null;
  end if;
  if exists (select 1 from public.campaign_bonus_payouts where order_id = new.id) then return null; end if;
  select * into c from public.campaigns where id = new.campaign_id;
  if c.id is null then return null; end if;
  select city_id into v_city from public.profiles where id = new.courier_id;
  v_cap := nullif((c.config ->> 'weekly_cap')::numeric, 0);
  select coalesce(sum(amount), 0) into v_week from public.campaign_bonus_payouts
  where courier_id = new.courier_id and campaign_id = c.id
    and created_at >= private.week_start(coalesce(v_city, new.city_id));
  v_pay := case when v_cap is null then new.campaign_bonus else greatest(0, least(new.campaign_bonus, v_cap - v_week)) end;
  v_plat := least(new.campaign_platform, v_pay);
  -- Parte da plataforma além do teto: não paga e pausa a campanha (aviso único ao admin).
  if v_plat > 0 and private.campaign_spent(c.id) + v_plat > c.budget then
    perform private.campaign_award(c, new.courier_id, 0, null, 'pix', 2 * c.budget + 1, null, false);
    v_pay := v_pay - v_plat;
    v_plat := 0;
  end if;
  if v_pay > 0 then
    insert into public.wallet_entries (courier_id, kind, amount, description, order_id)
    values (new.courier_id, 'ajuste', v_pay, 'Bônus · ' || c.name, new.id) returning id into v_wallet;
  end if;
  insert into public.campaign_bonus_payouts (order_id, campaign_id, courier_id, amount, platform_part, capped, wallet_entry_id)
  values (new.id, c.id, new.courier_id, v_pay, v_plat, new.campaign_bonus - v_pay, v_wallet);
  return null;
end $$;
drop trigger if exists orders_bonus_payout on public.orders;
create trigger orders_bonus_payout after update of status on public.orders
  for each row execute function private.on_delivery_bonus();

-- ─── Admin e Parceiro ───────────────────────────────────────────────────────
create or replace function public.admin_campaigns()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not private.has_admin_role('operacao') then '[]'::jsonb else
    coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('city_name', ci.name,
        'live', c.status = 'ativa' and c.starts_at <= now() and (c.ends_at is null or c.ends_at > now()),
        'spent', private.campaign_spent(c.id),
        'paid', (select coalesce(sum(amount), 0) from public.campaign_rewards where campaign_id = c.id and status in ('pago', 'entregue')),
        'winners', (select count(distinct courier_id) from public.campaign_rewards where campaign_id = c.id and status <> 'cancelado')
                   + (select count(distinct courier_id) from public.campaign_bonus_payouts where campaign_id = c.id and amount > 0),
        'to_deliver', (select count(*) from public.campaign_rewards where campaign_id = c.id and status = 'a_entregar'),
        'in_review', (select count(*) from public.campaign_rewards where campaign_id = c.id and status = 'em_analise'),
        'bonus', case when c.kind = 'bonus_entrega' then (select jsonb_build_object(
            'orders', count(*), 'paid', coalesce(sum(amount), 0), 'platform', coalesce(sum(platform_part), 0),
            'capped', coalesce(sum(capped), 0), 'couriers', count(distinct courier_id))
          from public.campaign_bonus_payouts where campaign_id = c.id) end,
        'active_now', case when c.kind = 'bonus_entrega' and c.city_id is not null
          then private.campaign_bonus_reason(c, c.city_id, now()) end)
      order by (c.status = 'ativa') desc, c.created_at desc)
    from public.campaigns c left join public.cities ci on ci.id = c.city_id), '[]'::jsonb) end;
$$;

create or replace function public.courier_campaigns()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select c.profile_id, c.verified_at, p.city_id from public.couriers c join public.profiles p on p.id = c.profile_id
    where c.profile_id = auth.uid() and c.status = 'aprovado'
  ), live as (
    select x.* from public.campaigns x, me
    where x.status = 'ativa' and x.starts_at <= now() and (x.ends_at is null or x.ends_at > now())
      and (x.city_id is null or x.city_id = me.city_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'name', l.name, 'kind', l.kind, 'starts_at', l.starts_at, 'ends_at', l.ends_at,
      'banner_title', l.banner_title, 'banner_text', l.banner_text, 'banner_image', l.banner_image,
      'rules', l.rules, 'config', l.config,
      'eligible', case when l.kind = 'boas_vindas' then coalesce(me.verified_at >= l.starts_at, false) else true end,
      'window_end', case when l.kind = 'boas_vindas' and me.verified_at is not null
        then me.verified_at + make_interval(days => coalesce((l.config ->> 'window_days')::int, 60)) end,
      'deliveries', case
        when l.kind = 'boas_vindas' then (select n from private.campaign_deliveries(me.profile_id, me.verified_at,
          me.verified_at + make_interval(days => coalesce((l.config ->> 'window_days')::int, 60))))
        when l.kind = 'desafio' then (select n from private.campaign_deliveries(me.profile_id, l.starts_at, l.ends_at))
        when l.kind = 'bonus_entrega' then (select count(*)::int from public.campaign_bonus_payouts
          where campaign_id = l.id and courier_id = me.profile_id and amount > 0)
        else 0 end,
      'bonus_now', case when l.kind = 'bonus_entrega' then private.campaign_bonus_reason(l, me.city_id, now()) end,
      'week_earned', case when l.kind = 'bonus_entrega' then (select coalesce(sum(amount), 0) from public.campaign_bonus_payouts
          where campaign_id = l.id and courier_id = me.profile_id and created_at >= private.week_start(me.city_id)) end,
      'rewards', coalesce((select jsonb_agg(jsonb_build_object('tier', r.tier, 'kind', r.kind, 'amount', r.amount,
          'prize', r.prize, 'status', r.status, 'release_at', r.release_at,
          'related', split_part(rp.full_name, ' ', 1)) order by r.created_at)
        from public.campaign_rewards r left join public.profiles rp on rp.id = r.related_id
        where r.campaign_id = l.id and r.courier_id = me.profile_id), '[]'::jsonb),
      'referrals', case when l.kind = 'indicacao' then coalesce((select jsonb_agg(jsonb_build_object(
          'name', split_part(coalesce(nullif(p.full_name, ''), 'Motoboy'), ' ', 1),
          'since', cr.created_at,
          'deliveries', (select n from private.campaign_deliveries(cr.referred_id, cr.created_at,
            cr.created_at + make_interval(days => coalesce((l.config ->> 'window_days')::int, 60))))) order by cr.created_at desc)
        from public.courier_referrals cr join public.profiles p on p.id = cr.referred_id
        where cr.referrer_id = me.profile_id and cr.created_at >= l.starts_at), '[]'::jsonb) end,
      'referred_by', case when l.kind = 'indicacao' then (select jsonb_build_object(
          'name', split_part(coalesce(nullif(p.full_name, ''), 'Motoboy'), ' ', 1), 'since', cr.created_at,
          'deliveries', (select n from private.campaign_deliveries(me.profile_id, cr.created_at,
            cr.created_at + make_interval(days => coalesce((l.config ->> 'window_days')::int, 60)))))
        from public.courier_referrals cr join public.profiles p on p.id = cr.referrer_id
        where cr.referred_id = me.profile_id and cr.created_at >= l.starts_at) end
    ) order by (l.kind = 'bonus_entrega' and private.campaign_bonus_reason(l, me.city_id, now()) is not null) desc,
       l.starts_at desc), '[]'::jsonb)
  from live l, me;
$$;
