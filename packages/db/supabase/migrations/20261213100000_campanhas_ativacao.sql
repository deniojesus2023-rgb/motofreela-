-- Campanhas (etapa 4): desafio com ativação pelo entregador, repetição diária e avisos configuráveis.
--
-- Regras novas do desafio (config, travadas com a campanha no ar):
--   metric          'entregas' (padrão) ou 'ganhos' (valor ganho nas entregas);
--   deliveries      meta de entregas (metric = entregas);
--   goal_amount     meta em R$ ganhos (metric = ganhos);
--   opt_in          o entregador precisa tocar em "Ativar" e só contam as entregas depois disso;
--   repeat_days     [0..6] (0 = domingo): a meta zera e vale de novo em cada um desses dias;
--   day_start/end   'HH:MM': janela do dia em que a meta vale (só com repeat_days);
--   activate_until  'HH:MM': último horário para ativar no dia;
--   slots           vagas por rodada (primeiros a ativar);
--   daily_budget    teto por dia (com ativação, reserva o prêmio de cada ativação);
--   pay_now         paga na hora em que bate a meta (sem esperar 7 dias).
-- Textos, imagens e avisos (ui, editáveis a qualquer momento): botão, confirmação, comemoração,
-- aviso do dia (horário, título e texto), aviso de ativação, de "falta pouco" e de meta batida.
-- Variáveis nos textos: {meta} {premio} {feito} {faltam} {fim}.

alter table public.campaigns add column if not exists ui jsonb not null default '{}'::jsonb;

-- Rodada: o dia (com repetição) ou o período todo (sem repetição).
alter table public.campaign_rewards add column if not exists round date;
drop index if exists public.campaign_rewards_once;
create unique index campaign_rewards_once on public.campaign_rewards
  (campaign_id, courier_id, tier, coalesce(related_id, '00000000-0000-0000-0000-000000000000'::uuid),
   coalesce(round, '1970-01-01'::date));

create table public.campaign_activations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  round date not null,
  activated_at timestamptz not null default now(),
  -- Fim da rodada no momento da ativação (as entregas contam de activated_at até aqui).
  ends_at timestamptz not null,
  near_sent_at timestamptz,
  done_at timestamptz,
  unique (campaign_id, courier_id, round)
);
create index campaign_activations_round_idx on public.campaign_activations (campaign_id, round);
create index campaign_activations_open_idx on public.campaign_activations (courier_id, ends_at) where done_at is null;
alter table public.campaign_activations enable row level security;
create policy campaign_activations_read on public.campaign_activations for select to authenticated
  using (courier_id = (select auth.uid()) or private.has_admin_role('operacao'));

-- Aviso do dia já enviado (uma vez por rodada).
create table public.campaign_notices (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  round date not null,
  sent_at timestamptz not null default now(),
  recipients int not null default 0,
  primary key (campaign_id, round)
);
alter table public.campaign_notices enable row level security;
create policy campaign_notices_admin on public.campaign_notices for select to authenticated
  using (private.has_admin_role('operacao'));

-- ─── Ajudantes ──────────────────────────────────────────────────────────────
create or replace function private.campaign_tz(p_city uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select timezone from public.cities where id = p_city), 'America/Sao_Paulo');
$$;

create or replace function private.campaign_repeats(c public.campaigns)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(c.config -> 'repeat_days') = 'array' and jsonb_array_length(c.config -> 'repeat_days') > 0;
$$;

/**
 * Rodada que vale no instante p_at: o dia (com repetição) ou o período inteiro.
 * open = dá para contar entregas agora; today = hoje é dia da campanha (mesmo fora do horário).
 */
create or replace function private.campaign_round(c public.campaigns, p_tz text, p_at timestamptz default now())
returns table (round date, starts timestamptz, ends timestamptz, open boolean, today boolean)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_at at time zone p_tz;
  v_day date := v_local::date;
  v_start time := coalesce(nullif(c.config ->> 'day_start', '')::time, '00:00');
  v_end text := coalesce(nullif(c.config ->> 'day_end', ''), '23:59');
  v_in boolean := c.starts_at <= p_at and (c.ends_at is null or c.ends_at > p_at);
begin
  if private.campaign_repeats(c) then
    round := v_day;
    starts := greatest((v_day + v_start) at time zone p_tz, c.starts_at);
    ends := case when v_end >= '23:59' then (v_day + 1)::timestamp at time zone p_tz
                 else (v_day + v_end::time) at time zone p_tz end;
    if c.ends_at is not null then ends := least(ends, c.ends_at); end if;
    today := v_in and (extract(dow from v_day)::int) in
      (select (x #>> '{}')::int from jsonb_array_elements(c.config -> 'repeat_days') x);
    open := today and p_at >= starts and p_at < ends;
  else
    round := (c.starts_at at time zone p_tz)::date;
    starts := c.starts_at;
    ends := coalesce(c.ends_at, 'infinity'::timestamptz);
    today := v_in;
    open := v_in;
  end if;
  return next;
end $$;

/** Entregas válidas no intervalo (mesmas regras de campaign_deliveries) e o valor ganho nelas. */
create or replace function private.campaign_stats(p_courier uuid, p_from timestamptz, p_to timestamptz)
returns table (n int, earned numeric, top_share numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with d as (
    select o.customer_id, o.courier_amount + coalesce(o.campaign_bonus, 0) as v from public.orders o
    join public.order_secrets s on s.order_id = o.id and s.verified_at is not null
    join public.profiles cu on cu.id = o.customer_id
    join public.profiles me on me.id = p_courier
    where o.courier_id = p_courier and o.status = 'entregue'
      and o.delivered_at >= p_from and (p_to is null or o.delivered_at < p_to)
      and o.customer_id <> p_courier
      and (cu.phone is null or me.phone is null or cu.phone <> me.phone)
  )
  select count(*)::int, coalesce(sum(v), 0)::numeric,
    coalesce((select max(g.c)::numeric / nullif(sum(g.c), 0) from (select count(*) c from d group by customer_id) g), 0)
  from d;
$$;

create or replace function private.campaign_goal(c public.campaigns)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when c.config ->> 'metric' = 'ganhos' then coalesce((c.config ->> 'goal_amount')::numeric, 0)
              else coalesce((c.config ->> 'deliveries')::numeric, 0) end;
$$;

create or replace function private.brl_text(v numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  -- "R$ 1.234,50" (independe do idioma do servidor).
  select 'R$ ' || translate(to_char(coalesce(v, 0), 'FM999,999,990.00'), ',.', '.,');
$$;

/** Troca as variáveis dos textos configurados no admin. */
create or replace function private.campaign_fill(p_text text, c public.campaigns, p_done numeric, p_ends timestamptz,
  p_tz text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_ganhos boolean := c.config ->> 'metric' = 'ganhos';
  v_goal numeric := private.campaign_goal(c);
  v_left numeric := greatest(0, v_goal - coalesce(p_done, 0));
  v_prize text := coalesce(nullif(trim(c.config ->> 'prize'), ''), private.brl_text((c.config ->> 'amount')::numeric));
  fmt_v text;
begin
  if p_text is null then return null; end if;
  fmt_v := case when v_ganhos then private.brl_text(v_goal) else v_goal::int || ' entregas' end;
  return replace(replace(replace(replace(replace(p_text,
    '{meta}', fmt_v),
    '{premio}', v_prize),
    '{feito}', case when v_ganhos then private.brl_text(p_done) else coalesce(p_done, 0)::int::text end),
    '{faltam}', case when v_ganhos then private.brl_text(v_left)
                     else v_left::int || case when v_left = 1 then ' entrega' else ' entregas' end end),
    '{fim}', case when p_ends is null or p_ends = 'infinity'::timestamptz then 'o fim da campanha'
                  -- Fim à meia-noite aparece como 23h59 (o dia todo).
                  when to_char(p_ends at time zone p_tz, 'HH24MI') = '0000' then '23h59'
                  else to_char(p_ends at time zone p_tz, 'HH24"h"MI') end);
end $$;

-- ─── Validação ──────────────────────────────────────────────────────────────
create or replace function private.campaign_config_ok(p_kind text, c jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  t jsonb;
  v_prev int := 0;
  v_hhmm text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  if p_kind in ('boas_vindas', 'indicacao') then
    if coalesce((c ->> 'window_days')::int, 0) not between 1 and 365 then
      return 'Informe o prazo em dias (1 a 365)';
    end if;
    if jsonb_typeof(c -> 'tiers') <> 'array' or jsonb_array_length(c -> 'tiers') = 0 then
      return 'Adicione pelo menos uma meta';
    end if;
    for t in select * from jsonb_array_elements(c -> 'tiers') loop
      if coalesce((t ->> 'deliveries')::int, 0) <= v_prev then
        return 'As metas de entregas precisam ser crescentes';
      end if;
      v_prev := (t ->> 'deliveries')::int;
      if p_kind = 'boas_vindas' and coalesce(trim(t ->> 'prize'), '') = '' then
        return 'Descreva o prêmio de cada meta';
      end if;
      if coalesce((t ->> 'amount')::numeric, -1) < 0 then
        return 'Informe o valor (ou custo) de cada meta';
      end if;
    end loop;
  elsif p_kind = 'desafio' then
    if coalesce(c ->> 'metric', 'entregas') not in ('entregas', 'ganhos') then return 'Escolha o tipo de meta'; end if;
    if coalesce(c ->> 'metric', 'entregas') = 'entregas' and coalesce((c ->> 'deliveries')::int, 0) <= 0 then
      return 'Informe a meta de entregas';
    end if;
    if c ->> 'metric' = 'ganhos' and coalesce((c ->> 'goal_amount')::numeric, 0) <= 0 then
      return 'Informe a meta em R$ ganhos';
    end if;
    if coalesce((c ->> 'amount')::numeric, 0) <= 0 and coalesce(trim(c ->> 'prize'), '') = '' then
      return 'Informe o valor ou o prêmio';
    end if;
    if c ? 'repeat_days' and jsonb_typeof(c -> 'repeat_days') = 'array' then
      if exists (select 1 from jsonb_array_elements(c -> 'repeat_days') x
                 where jsonb_typeof(x) <> 'number' or (x #>> '{}')::int not between 0 and 6) then
        return 'Dias da semana inválidos';
      end if;
    end if;
    if coalesce(c ->> 'day_start', '00:00') !~ v_hhmm or coalesce(c ->> 'day_end', '23:59') !~ v_hhmm then
      return 'Use horários no formato 00:00';
    end if;
    if coalesce(c ->> 'day_end', '23:59') <= coalesce(c ->> 'day_start', '00:00') then
      return 'O horário de fim precisa ser depois do início';
    end if;
    if nullif(c ->> 'activate_until', '') is not null and c ->> 'activate_until' !~ v_hhmm then
      return 'Use o formato 00:00 no prazo para ativar';
    end if;
    if nullif(c ->> 'slots', '') is not null and (c ->> 'slots')::int <= 0 then
      return 'As vagas precisam ser maiores que zero';
    end if;
    if nullif(c ->> 'daily_budget', '') is not null and (c ->> 'daily_budget')::numeric < 0 then
      return 'O teto por dia não pode ser negativo';
    end if;
  elsif p_kind = 'bonus_entrega' then
    if coalesce((c ->> 'amount')::numeric, 0) <= 0 then return 'Informe o bônus por entrega'; end if;
    if coalesce(c ->> 'paid_by', '') not in ('cliente', 'plataforma', 'ambos') then
      return 'Escolha quem paga o bônus';
    end if;
    if not (coalesce((c -> 'triggers' ->> 'rain')::boolean, false) or coalesce((c -> 'triggers' ->> 'demand')::boolean, false)
            or jsonb_array_length(coalesce(c -> 'triggers' -> 'schedule', '[]'::jsonb)) > 0) then
      return 'Escolha quando o bônus liga (horário, chuva ou alta demanda)';
    end if;
  end if;
  return null;
end $$;

/** Textos e avisos: tamanhos e horários. */
create or replace function private.campaign_ui_ok(u jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  k text;
  lim int;
  lbl text;
begin
  for k, lim, lbl in select * from (values ('cta_label', 24, 'Texto do botão'), ('active_label', 24, 'Texto depois de ativar'),
      ('confirm_title', 60, 'Título da confirmação'), ('confirm_text', 400, 'Texto da confirmação'),
      ('success_title', 60, 'Título da comemoração'), ('success_text', 200, 'Texto da comemoração'),
      ('notify_title', 60, 'Título do aviso do dia'), ('notify_body', 160, 'Texto do aviso do dia'),
      ('activated_title', 60, 'Título do aviso de ativação'), ('activated_body', 160, 'Texto do aviso de ativação'),
      ('near_title', 60, 'Título do aviso de falta pouco'), ('near_body', 160, 'Texto do aviso de falta pouco'),
      ('done_title', 60, 'Título do aviso de meta batida'), ('done_body', 160, 'Texto do aviso de meta batida'),
      ('kicker', 24, 'Etiqueta do card')) v(k, lim, lbl) loop
    if char_length(coalesce(u ->> k, '')) > lim then
      return '"' || lbl || '" pode ter até ' || lim || ' caracteres';
    end if;
  end loop;
  if nullif(u ->> 'notify_at', '') is not null and u ->> 'notify_at' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    return 'Use o formato 00:00 no horário do aviso';
  end if;
  if nullif(u ->> 'near_left', '') is not null and (u ->> 'near_left')::numeric <= 0 then
    return 'O aviso de "falta pouco" precisa de um número maior que zero';
  end if;
  return null;
end $$;

-- ─── Admin: salvar, duplicar, ativar ────────────────────────────────────────
create or replace function public.admin_campaign_save(p jsonb)
returns public.campaigns
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_err text;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_ui jsonb := coalesce(p -> 'ui', '{}'::jsonb);
begin
  if not private.has_admin_role('operacao') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  v_err := coalesce(private.campaign_config_ok(p ->> 'kind', coalesce(p -> 'config', '{}'::jsonb)),
    private.campaign_ui_ok(v_ui));
  if v_err is not null then raise exception '%', v_err using errcode = '22023'; end if;
  if v_id is null then
    insert into public.campaigns (name, kind, city_id, starts_at, ends_at, budget, config, ui, banner_title, banner_text,
      banner_image, rules, created_by)
    values (trim(p ->> 'name'), p ->> 'kind', nullif(p ->> 'city_id', '')::uuid,
      coalesce(nullif(p ->> 'starts_at', '')::timestamptz, now()), nullif(p ->> 'ends_at', '')::timestamptz,
      coalesce((p ->> 'budget')::numeric, 500), coalesce(p -> 'config', '{}'::jsonb), v_ui, trim(p ->> 'banner_title'),
      nullif(trim(p ->> 'banner_text'), ''), nullif(p ->> 'banner_image', ''), nullif(trim(p ->> 'rules'), ''), auth.uid())
    returning * into c;
    insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
    values (auth.uid(), 'criar', 'campanha', c.id::text, to_jsonb(c));
  else
    select * into c from public.campaigns where id = v_id for update;
    if c.id is null then raise exception 'Campanha não encontrada' using errcode = 'P0002'; end if;
    if c.status = 'ativa' and (p ->> 'kind' <> c.kind or p -> 'config' <> c.config
        or coalesce(nullif(p ->> 'starts_at', '')::timestamptz, c.starts_at) <> c.starts_at) then
      raise exception 'Pause a campanha para mudar as regras ou o início' using errcode = 'P0001';
    end if;
    update public.campaigns set name = trim(p ->> 'name'), kind = p ->> 'kind', city_id = nullif(p ->> 'city_id', '')::uuid,
      starts_at = coalesce(nullif(p ->> 'starts_at', '')::timestamptz, starts_at), ends_at = nullif(p ->> 'ends_at', '')::timestamptz,
      budget = coalesce((p ->> 'budget')::numeric, budget), config = coalesce(p -> 'config', config), ui = v_ui,
      banner_title = trim(p ->> 'banner_title'), banner_text = nullif(trim(p ->> 'banner_text'), ''),
      banner_image = nullif(p ->> 'banner_image', ''), rules = nullif(trim(p ->> 'rules'), ''), updated_at = now()
    where id = c.id returning * into c;
    insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
    values (auth.uid(), 'editar', 'campanha', c.id::text, to_jsonb(c));
  end if;
  return c;
end $$;

create or replace function public.admin_campaign_duplicate(p_id uuid)
returns public.campaigns
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
begin
  if not private.has_admin_role('operacao') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  insert into public.campaigns (name, kind, city_id, starts_at, ends_at, budget, config, ui, banner_title, banner_text,
    banner_image, rules, created_by)
  select left(name || ' (cópia)', 80), kind, city_id, now(), null, budget, config, ui, banner_title, banner_text,
    banner_image, rules, auth.uid()
  from public.campaigns where id = p_id
  returning * into c;
  if c.id is null then raise exception 'Campanha não encontrada' using errcode = 'P0002'; end if;
  return c;
end $$;

-- Com aviso do dia programado, o aviso sai no horário (e não na hora de ligar a campanha).
create or replace function public.admin_campaign_status(p_id uuid, p_status text)
returns public.campaigns
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_first boolean;
begin
  if not private.has_admin_role('operacao') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if p_status not in ('ativa', 'pausada', 'encerrada') then
    raise exception 'Situação inválida' using errcode = '22023';
  end if;
  select * into c from public.campaigns where id = p_id for update;
  if c.id is null then raise exception 'Campanha não encontrada' using errcode = 'P0002'; end if;
  if c.status = 'encerrada' then raise exception 'Campanha encerrada. Duplique para usar de novo.' using errcode = 'P0001'; end if;
  if p_status = 'ativa' and c.ends_at is not null and c.ends_at <= now() then
    raise exception 'O período desta campanha já terminou' using errcode = 'P0001';
  end if;
  v_first := p_status = 'ativa' and c.activated_at is null;
  update public.campaigns set status = p_status, updated_at = now(),
    activated_at = case when p_status = 'ativa' then coalesce(activated_at, now()) else activated_at end
  where id = c.id returning * into c;
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), p_status, 'campanha', c.id::text, jsonb_build_object('status', p_status));
  if v_first and nullif(c.ui ->> 'notify_at', '') is null then
    perform private.notify(co.profile_id, 'campanha', jsonb_build_object('campaign_id', c.id,
      'title', c.banner_title, 'body', coalesce(c.banner_text, 'Toque para ver como participar.'),
      'url', '/campanhas/' || c.id))
    from public.couriers co join public.profiles p on p.id = co.profile_id
    where co.status = 'aprovado' and (c.city_id is null or p.city_id = c.city_id);
  end if;
  if v_first and nullif(c.ui ->> 'notify_at', '') is not null then
    perform public.campaigns_notice_tick();
  end if;
  return c;
end $$;

-- ─── Prêmio (com rodada e pagamento na hora) ────────────────────────────────
drop function if exists private.campaign_award(public.campaigns, uuid, int, uuid, text, numeric, text, boolean);
create or replace function private.campaign_award(c public.campaigns, p_courier uuid, p_tier int, p_related uuid,
  p_kind text, p_amount numeric, p_prize text, p_suspicious boolean, p_round date default null,
  p_done numeric default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_now boolean := coalesce((c.config ->> 'pay_now')::boolean, false) and not p_suspicious;
  v_tz text;
begin
  if exists (select 1 from public.campaign_rewards where campaign_id = c.id and courier_id = p_courier and tier = p_tier
      and coalesce(related_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_related, '00000000-0000-0000-0000-000000000000'::uuid)
      and coalesce(round, '1970-01-01'::date) = coalesce(p_round, '1970-01-01'::date)) then
    return false;
  end if;
  if private.campaign_spent(c.id) + p_amount > c.budget then
    if (select budget_alerted_at from public.campaigns where id = c.id) is null then
      update public.campaigns set status = case when status = 'ativa' then 'pausada' else status end,
        budget_alerted_at = now(), updated_at = now() where id = c.id;
      perform private.notify(p.id, 'campanha', jsonb_build_object('title', 'Teto atingido: ' || c.name,
        'body', 'A campanha foi pausada. Aumente o teto para continuar pagando novas metas.', 'url', '/campanhas'))
      from public.profiles p where p.admin_role in ('super_admin', 'operacao') and p.deleted_at is null;
    end if;
    return false;
  end if;
  insert into public.campaign_rewards (campaign_id, courier_id, tier, related_id, kind, amount, prize, status, round, release_at)
  values (c.id, p_courier, p_tier, p_related, p_kind, p_amount, p_prize,
    case when p_suspicious then 'em_analise' else 'aguardando' end, p_round,
    case when v_now then now() else now() + interval '7 days' end)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then return false; end if;
  select private.campaign_tz(city_id) into v_tz from public.profiles where id = p_courier;
  perform private.notify(p_courier, 'campanha', jsonb_build_object('campaign_id', c.id,
    'title', coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'done_title'), ''), c, p_done, null, v_tz),
      case when p_kind = 'brinde' then 'Meta batida: ' || p_prize
           else 'Meta batida: R$ ' || replace(to_char(p_amount, 'FM999990.00'), '.', ',') end),
    'body', case when p_suspicious then 'Seu prêmio está em análise. Avisamos quando for liberado.'
                 else coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'done_body'), ''), c, p_done, null, v_tz),
                   case when p_kind = 'brinde' then 'Em até 7 dias combinamos a entrega do seu prêmio.'
                        when v_now then 'O valor já está na sua carteira.'
                        else 'O valor cai na sua carteira em 7 dias.' end) end,
    'url', '/campanhas/' || c.id));
  if v_now then perform private.campaign_rewards_release(); end if;
  return true;
end $$;
revoke all on function private.campaign_award(public.campaigns, uuid, int, uuid, text, numeric, text, boolean, date, numeric)
  from public, anon, authenticated;

/** Prêmios liberados: Pix cai na carteira; brinde vai para "a entregar". Pagamento na hora já avisou. */
create or replace function private.campaign_rewards_release()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  v_wallet uuid;
  n int := 0;
begin
  for w in select r.*, c.name, c.config from public.campaign_rewards r join public.campaigns c on c.id = r.campaign_id
      where r.status = 'aguardando' and r.release_at <= now() for update of r skip locked loop
    if w.kind = 'pix' then
      insert into public.wallet_entries (courier_id, kind, amount, description)
      values (w.courier_id, 'ajuste', w.amount, 'Campanha · ' || w.name) returning id into v_wallet;
      update public.campaign_rewards set status = 'pago', wallet_entry_id = v_wallet, updated_at = now() where id = w.id;
      if not coalesce((w.config ->> 'pay_now')::boolean, false) then
        perform private.notify(w.courier_id, 'pagamento', jsonb_build_object(
          'title', 'Bônus de campanha · R$ ' || replace(to_char(w.amount, 'FM999990.00'), '.', ','),
          'body', w.name || ': já está na sua carteira.', 'url', '/(tabs)/ganhos'));
      end if;
    else
      update public.campaign_rewards set status = 'a_entregar', updated_at = now() where id = w.id;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.campaign_rewards_release() from public, anon, authenticated;

-- ─── Avaliação das metas ────────────────────────────────────────────────────
/** Desafio com ativação ou repetição: confere as rodadas abertas (todas ou só deste entregador). */
create or replace function private.campaign_evaluate_rounds(c public.campaigns, p_courier uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  d record;
  rd record;
  v_goal numeric := private.campaign_goal(c);
  v_ganhos boolean := c.config ->> 'metric' = 'ganhos';
  v_done numeric;
  v_near numeric := nullif(c.ui ->> 'near_left', '')::numeric;
  v_kind text := case when coalesce((c.config ->> 'amount')::numeric, 0) > 0 then 'pix' else 'brinde' end;
  n int := 0;
begin
  if coalesce((c.config ->> 'opt_in')::boolean, false) then
    for a in select x.*, private.campaign_tz(p.city_id) tz from public.campaign_activations x
        join public.profiles p on p.id = x.courier_id
        where x.campaign_id = c.id and x.done_at is null and x.ends_at > now() - interval '1 hour'
          and (p_courier is null or x.courier_id = p_courier) loop
      select * into d from private.campaign_stats(a.courier_id, a.activated_at, a.ends_at);
      v_done := case when v_ganhos then d.earned else d.n end;
      if v_goal > 0 and v_done >= v_goal then
        if private.campaign_award(c, a.courier_id, 0, null, v_kind, coalesce((c.config ->> 'amount')::numeric, 0),
            c.config ->> 'prize', d.n >= 10 and d.top_share > 0.5, a.round, v_done) then
          n := n + 1;
        end if;
        update public.campaign_activations set done_at = now() where id = a.id;
      elsif v_near is not null and a.near_sent_at is null and a.ends_at > now() and v_done > 0
          and v_goal - v_done <= v_near then
        update public.campaign_activations set near_sent_at = now() where id = a.id;
        perform private.notify(a.courier_id, 'campanha', jsonb_build_object('campaign_id', c.id,
          'title', coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'near_title'), ''), c, v_done, a.ends_at, a.tz),
            'Falta pouco!'),
          'body', coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'near_body'), ''), c, v_done, a.ends_at, a.tz),
            private.campaign_fill('Faltam só {faltam} para ganhar {premio}.', c, v_done, a.ends_at, a.tz)),
          'url', '/campanhas/' || c.id));
      end if;
    end loop;
  else
    -- Repetição sem ativação: todos os entregadores da cidade participam da rodada de hoje.
    for a in select co.profile_id courier_id, private.campaign_tz(p.city_id) tz from public.couriers co
        join public.profiles p on p.id = co.profile_id
        where co.status = 'aprovado' and (c.city_id is null or p.city_id = c.city_id)
          and (p_courier is null or co.profile_id = p_courier) loop
      select * into rd from private.campaign_round(c, a.tz, now());
      continue when not rd.today;
      select * into d from private.campaign_stats(a.courier_id, rd.starts, rd.ends);
      v_done := case when v_ganhos then d.earned else d.n end;
      if v_goal > 0 and v_done >= v_goal then
        if private.campaign_award(c, a.courier_id, 0, null, v_kind, coalesce((c.config ->> 'amount')::numeric, 0),
            c.config ->> 'prize', d.n >= 10 and d.top_share > 0.5, rd.round, v_done) then
          n := n + 1;
        end if;
      end if;
    end loop;
  end if;
  return n;
end $$;
revoke all on function private.campaign_evaluate_rounds(public.campaigns, uuid) from public, anon, authenticated;

create or replace function private.campaigns_evaluate(p_courier uuid default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  r record;
  t jsonb;
  i int;
  d record;
  n int := 0;
  v_win interval;
  v_max int;
  v_goal numeric;
  v_done numeric;
begin
  for c in select * from public.campaigns where status = 'ativa' and starts_at <= now() for update skip locked loop
    v_win := make_interval(days => coalesce((c.config ->> 'window_days')::int, 60));
    if c.kind = 'boas_vindas' then
      for r in select co.profile_id, co.verified_at from public.couriers co join public.profiles p on p.id = co.profile_id
          where co.status = 'aprovado' and co.verified_at >= c.starts_at and (c.ends_at is null or co.verified_at < c.ends_at)
            and (c.city_id is null or p.city_id = c.city_id) and (p_courier is null or co.profile_id = p_courier) loop
        select * into d from private.campaign_deliveries(r.profile_id, r.verified_at, r.verified_at + v_win);
        i := 0;
        for t in select * from jsonb_array_elements(c.config -> 'tiers') loop
          if d.n >= (t ->> 'deliveries')::int then
            if private.campaign_award(c, r.profile_id, i, null, 'brinde', (t ->> 'amount')::numeric, t ->> 'prize',
                d.n >= 10 and d.top_share > 0.5) then n := n + 1; end if;
          end if;
          i := i + 1;
        end loop;
      end loop;
    elsif c.kind = 'desafio' and (coalesce((c.config ->> 'opt_in')::boolean, false) or private.campaign_repeats(c)) then
      n := n + private.campaign_evaluate_rounds(c, p_courier);
    elsif c.kind = 'desafio' then
      v_goal := private.campaign_goal(c);
      for r in select co.profile_id from public.couriers co join public.profiles p on p.id = co.profile_id
          where co.status = 'aprovado' and (c.city_id is null or p.city_id = c.city_id)
            and (p_courier is null or co.profile_id = p_courier) loop
        select * into d from private.campaign_stats(r.profile_id, c.starts_at, c.ends_at);
        v_done := case when c.config ->> 'metric' = 'ganhos' then d.earned else d.n end;
        if v_goal > 0 and v_done >= v_goal then
          if private.campaign_award(c, r.profile_id, 0, null,
              case when coalesce((c.config ->> 'amount')::numeric, 0) > 0 then 'pix' else 'brinde' end,
              coalesce((c.config ->> 'amount')::numeric, 0), c.config ->> 'prize', d.n >= 10 and d.top_share > 0.5,
              null, v_done) then
            n := n + 1;
          end if;
        end if;
      end loop;
    elsif c.kind = 'indicacao' then
      v_max := coalesce((c.config ->> 'max_per_referrer')::int, 5);
      for r in select cr.* from public.courier_referrals cr
          join public.couriers ref on ref.profile_id = cr.referrer_id and ref.status = 'aprovado'
          join public.couriers nov on nov.profile_id = cr.referred_id and nov.status = 'aprovado'
          join public.profiles p on p.id = cr.referred_id
          where cr.created_at >= c.starts_at and (c.ends_at is null or cr.created_at < c.ends_at)
            and (c.city_id is null or p.city_id = c.city_id)
            and (p_courier is null or p_courier in (cr.referred_id, cr.referrer_id)) loop
        continue when not exists (select 1 from public.campaign_rewards where campaign_id = c.id
            and courier_id = r.referrer_id and related_id = r.referred_id)
          and (select count(distinct related_id) from public.campaign_rewards where campaign_id = c.id
            and courier_id = r.referrer_id and status <> 'cancelado') >= v_max;
        select * into d from private.campaign_deliveries(r.referred_id, r.created_at, r.created_at + v_win);
        i := 0;
        for t in select * from jsonb_array_elements(c.config -> 'tiers') loop
          if d.n >= (t ->> 'deliveries')::int then
            if private.campaign_spent(c.id) + 2 * (t ->> 'amount')::numeric <= c.budget then
              if private.campaign_award(c, r.referrer_id, i, r.referred_id, 'pix', (t ->> 'amount')::numeric, null,
                  d.n >= 10 and d.top_share > 0.5) then n := n + 1; end if;
              if private.campaign_award(c, r.referred_id, i, r.referrer_id, 'pix', (t ->> 'amount')::numeric, null,
                  d.n >= 10 and d.top_share > 0.5) then n := n + 1; end if;
            else
              perform private.campaign_award(c, r.referrer_id, i, r.referred_id, 'pix', 2 * c.budget + 1, null, false);
            end if;
          end if;
          i := i + 1;
        end loop;
      end loop;
    end if;
  end loop;
  return n;
end $$;
revoke all on function private.campaigns_evaluate(uuid) from public, anon, authenticated;

-- ─── Entregador: ativar ─────────────────────────────────────────────────────
/** Situação da rodada de hoje para este entregador (o que o card mostra). */
create or replace function private.campaign_round_info(c public.campaigns, p_courier uuid, p_city uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text := private.campaign_tz(coalesce(c.city_id, p_city));
  rd record;
  a public.campaign_activations;
  d record;
  v_opt boolean := coalesce((c.config ->> 'opt_in')::boolean, false);
  v_ganhos boolean := c.config ->> 'metric' = 'ganhos';
  v_taken int;
  v_slots int := nullif(c.config ->> 'slots', '')::int;
  v_block text;
  v_done numeric;
  v_until timestamptz;
  v_reward jsonb;
begin
  select 0::int as n, 0::numeric as earned, 0::numeric as top_share into d;
  select * into rd from private.campaign_round(c, v_tz, now());
  select * into a from public.campaign_activations where campaign_id = c.id and courier_id = p_courier and round = rd.round;
  select count(*) into v_taken from public.campaign_activations where campaign_id = c.id and round = rd.round;
  if nullif(c.config ->> 'activate_until', '') is not null then
    v_until := (rd.round + (c.config ->> 'activate_until')::time) at time zone v_tz;
  end if;
  if a.id is not null then
    select * into d from private.campaign_stats(p_courier, a.activated_at, a.ends_at);
  elsif not v_opt and rd.today then
    select * into d from private.campaign_stats(p_courier, rd.starts, rd.ends);
  end if;
  v_done := case when v_ganhos then coalesce(d.earned, 0) else coalesce(d.n, 0) end;
  v_block := case
    when not rd.today then 'fora_do_dia'
    when now() < rd.starts then 'antes_do_horario'
    when not rd.open then 'encerrada_hoje'
    when v_until is not null and now() > v_until then 'prazo'
    when v_slots is not null and v_taken >= v_slots then 'vagas'
    else null end;
  select jsonb_build_object('status', r.status, 'amount', r.amount, 'kind', r.kind) into v_reward
  from public.campaign_rewards r where r.campaign_id = c.id and r.courier_id = p_courier
    and coalesce(r.round, '1970-01-01'::date) = rd.round
  limit 1;
  return jsonb_build_object(
    'round', rd.round, 'starts', rd.starts, 'ends', case when rd.ends = 'infinity'::timestamptz then null else rd.ends end,
    'open', rd.open, 'today', rd.today, 'opt_in', v_opt, 'repeat', private.campaign_repeats(c),
    'metric', coalesce(c.config ->> 'metric', 'entregas'), 'goal', private.campaign_goal(c),
    'activated_at', a.activated_at, 'done', coalesce(a.done_at is not null, false) or v_reward is not null,
    'reward', v_reward, 'progress', v_done,
    'counting', (a.id is not null or not v_opt) and rd.open,
    'can_activate', v_opt and a.id is null and v_block is null,
    'block', case when a.id is null then v_block end,
    'activate_until', v_until,
    'slots_left', case when v_slots is not null then greatest(0, v_slots - v_taken) end);
end $$;
revoke all on function private.campaign_round_info(public.campaigns, uuid, uuid) from public, anon, authenticated;

create or replace function public.courier_campaign_activate(p_campaign uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  me record;
  rd record;
  v_tz text;
  v_info jsonb;
  v_amount numeric;
  v_open int;
  v_round_n int;
  v_daily numeric;
begin
  select co.profile_id, p.city_id into me from public.couriers co join public.profiles p on p.id = co.profile_id
  where co.profile_id = auth.uid() and co.status = 'aprovado';
  if me.profile_id is null then raise exception 'Só entregadores aprovados participam' using errcode = '42501'; end if;
  select * into c from public.campaigns where id = p_campaign for update;
  if c.id is null or c.status <> 'ativa' or c.kind <> 'desafio' or not coalesce((c.config ->> 'opt_in')::boolean, false)
     or (c.city_id is not null and c.city_id <> me.city_id) then
    raise exception 'Esta promoção não está disponível para você' using errcode = 'P0001';
  end if;
  v_info := private.campaign_round_info(c, me.profile_id, me.city_id);
  if v_info ->> 'activated_at' is not null then
    raise exception 'Você já ativou esta promoção hoje' using errcode = 'P0001';
  end if;
  if v_info ->> 'block' is not null then
    raise exception '%', case v_info ->> 'block'
      when 'fora_do_dia' then 'Hoje esta promoção não vale'
      when 'antes_do_horario' then 'A promoção ainda não começou'
      when 'encerrada_hoje' then 'A promoção de hoje já terminou'
      when 'prazo' then 'O prazo para ativar hoje já passou'
      when 'vagas' then 'As vagas de hoje acabaram'
      else 'Não foi possível ativar' end using errcode = 'P0001';
  end if;
  v_tz := private.campaign_tz(coalesce(c.city_id, me.city_id));
  select * into rd from private.campaign_round(c, v_tz, now());
  -- Reserva do prêmio: cada ativação em aberto conta como prêmio a pagar.
  v_amount := coalesce((c.config ->> 'amount')::numeric, 0);
  select count(*) into v_open from public.campaign_activations
  where campaign_id = c.id and done_at is null and ends_at > now();
  if v_amount > 0 and private.campaign_spent(c.id) + (v_open + 1) * v_amount > c.budget then
    raise exception 'As vagas desta promoção acabaram' using errcode = 'P0001';
  end if;
  v_daily := nullif(c.config ->> 'daily_budget', '')::numeric;
  if v_daily is not null and v_amount > 0 then
    select count(*) into v_round_n from public.campaign_activations where campaign_id = c.id and round = rd.round;
    if (v_round_n + 1) * v_amount > v_daily then
      raise exception 'As vagas de hoje acabaram' using errcode = 'P0001';
    end if;
  end if;
  insert into public.campaign_activations (campaign_id, courier_id, round, ends_at)
  values (c.id, me.profile_id, rd.round, rd.ends);
  perform private.notify(me.profile_id, 'campanha', jsonb_build_object('campaign_id', c.id,
    'title', coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'activated_title'), ''), c, 0, rd.ends, v_tz), 'Bônus ativado!'),
    'body', coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'activated_body'), ''), c, 0, rd.ends, v_tz),
      private.campaign_fill('Faça {meta} até {fim} e ganhe {premio}.', c, 0, rd.ends, v_tz)),
    'url', '/campanhas/' || c.id));
  return private.campaign_round_info(c, me.profile_id, me.city_id);
end $$;
revoke all on function public.courier_campaign_activate(uuid) from public, anon;
grant execute on function public.courier_campaign_activate(uuid) to authenticated;

-- ─── Aviso do dia ───────────────────────────────────────────────────────────
/** No horário configurado, avisa os entregadores da cidade (uma vez por rodada). */
create or replace function public.campaigns_notice_tick()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  rd record;
  v_tz text;
  v_at timestamptz;
  v_n int;
  total int := 0;
begin
  for c in select * from public.campaigns where status = 'ativa' and kind = 'desafio'
      and nullif(ui ->> 'notify_at', '') is not null and starts_at <= now() and (ends_at is null or ends_at > now()) loop
    v_tz := private.campaign_tz(c.city_id);
    select * into rd from private.campaign_round(c, v_tz, now());
    continue when not rd.today or now() >= rd.ends;
    v_at := greatest((rd.round + (c.ui ->> 'notify_at')::time) at time zone v_tz, c.starts_at);
    continue when now() < v_at;
    continue when exists (select 1 from public.campaign_notices where campaign_id = c.id and round = rd.round);
    with dest as (
      select co.profile_id from public.couriers co join public.profiles p on p.id = co.profile_id
      where co.status = 'aprovado' and (c.city_id is null or p.city_id = c.city_id)
        and not exists (select 1 from public.campaign_activations x
                        where x.campaign_id = c.id and x.courier_id = co.profile_id and x.round = rd.round)
    ), sent as (
      select private.notify(dest.profile_id, 'campanha', jsonb_build_object('campaign_id', c.id,
        'title', coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'notify_title'), ''), c, 0, rd.ends, v_tz), c.banner_title),
        'body', coalesce(private.campaign_fill(nullif(trim(c.ui ->> 'notify_body'), ''), c, 0, rd.ends, v_tz),
          c.banner_text, 'Toque para ver como participar.'),
        'url', '/campanhas/' || c.id)) from dest
    )
    select count(*) into v_n from sent;
    insert into public.campaign_notices (campaign_id, round, recipients) values (c.id, rd.round, v_n)
    on conflict do nothing;
    total := total + v_n;
  end loop;
  return total;
end $$;
revoke all on function public.campaigns_notice_tick() from public, anon, authenticated;
select cron.schedule('mf-campaigns-notice', '*/5 * * * *', 'select public.campaigns_notice_tick()');

-- ─── Leituras ───────────────────────────────────────────────────────────────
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
        'activations', (select count(*) from public.campaign_activations where campaign_id = c.id),
        'bonus', case when c.kind = 'bonus_entrega' then (select jsonb_build_object(
            'orders', count(*), 'paid', coalesce(sum(amount), 0), 'platform', coalesce(sum(platform_part), 0),
            'capped', coalesce(sum(capped), 0), 'couriers', count(distinct courier_id))
          from public.campaign_bonus_payouts where campaign_id = c.id) end,
        'active_now', case when c.kind = 'bonus_entrega' and c.city_id is not null
          then private.campaign_bonus_reason(c, c.city_id, now()) end)
      order by (c.status = 'ativa') desc, c.created_at desc)
    from public.campaigns c left join public.cities ci on ci.id = c.city_id), '[]'::jsonb) end;
$$;

/** Relatório por dia: quantos ativaram, quantos bateram a meta, quanto foi pago e se o aviso saiu. */
create or replace function public.admin_campaign_days(p_campaign uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not private.has_admin_role('operacao') then '[]'::jsonb else
    coalesce((select jsonb_agg(jsonb_build_object('round', r.round, 'activated', r.activated, 'done', r.done,
        'amount', r.amount, 'paid', r.paid, 'in_review', r.in_review, 'notice_sent_at', n.sent_at,
        'notice_recipients', n.recipients) order by r.round desc)
      from (
        select k.round,
          (select count(*) from public.campaign_activations a where a.campaign_id = p_campaign and a.round = k.round) activated,
          (select count(*) from public.campaign_rewards w where w.campaign_id = p_campaign and w.round = k.round
             and w.status <> 'cancelado') done,
          (select coalesce(sum(amount), 0) from public.campaign_rewards w where w.campaign_id = p_campaign
             and w.round = k.round and w.status <> 'cancelado') amount,
          (select coalesce(sum(amount), 0) from public.campaign_rewards w where w.campaign_id = p_campaign
             and w.round = k.round and w.status in ('pago', 'entregue')) paid,
          (select count(*) from public.campaign_rewards w where w.campaign_id = p_campaign and w.round = k.round
             and w.status = 'em_analise') in_review
        from (select round from public.campaign_activations where campaign_id = p_campaign
              union select round from public.campaign_rewards where campaign_id = p_campaign and round is not null
              union select round from public.campaign_notices where campaign_id = p_campaign) k
      ) r left join public.campaign_notices n on n.campaign_id = p_campaign and n.round = r.round), '[]'::jsonb) end;
$$;
revoke all on function public.admin_campaign_days(uuid) from public, anon;
grant execute on function public.admin_campaign_days(uuid) to authenticated;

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
  ), info as (
    select l.id, case when l.kind = 'desafio' and (coalesce((l.config ->> 'opt_in')::boolean, false) or private.campaign_repeats(l))
      then private.campaign_round_info(l, me.profile_id, me.city_id) end as round
    from live l, me
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'name', l.name, 'kind', l.kind, 'starts_at', l.starts_at, 'ends_at', l.ends_at,
      'banner_title', l.banner_title, 'banner_text', l.banner_text, 'banner_image', l.banner_image,
      'rules', l.rules, 'config', l.config, 'ui', l.ui, 'round', i.round,
      'eligible', case when l.kind = 'boas_vindas' then coalesce(me.verified_at >= l.starts_at, false) else true end,
      'window_end', case when l.kind = 'boas_vindas' and me.verified_at is not null
        then me.verified_at + make_interval(days => coalesce((l.config ->> 'window_days')::int, 60)) end,
      'deliveries', case
        when i.round is not null then case when l.config ->> 'metric' = 'ganhos' then 0 else (i.round ->> 'progress')::numeric::int end
        when l.kind = 'boas_vindas' then (select n from private.campaign_deliveries(me.profile_id, me.verified_at,
          me.verified_at + make_interval(days => coalesce((l.config ->> 'window_days')::int, 60))))
        when l.kind = 'desafio' then (select n from private.campaign_stats(me.profile_id, l.starts_at, l.ends_at))
        when l.kind = 'bonus_entrega' then (select count(*)::int from public.campaign_bonus_payouts
          where campaign_id = l.id and courier_id = me.profile_id and amount > 0)
        else 0 end,
      'earned', case when l.kind = 'desafio' and l.config ->> 'metric' = 'ganhos' then
        coalesce((i.round ->> 'progress')::numeric, (select earned from private.campaign_stats(me.profile_id, l.starts_at, l.ends_at))) end,
      'bonus_now', case when l.kind = 'bonus_entrega' then private.campaign_bonus_reason(l, me.city_id, now()) end,
      'week_earned', case when l.kind = 'bonus_entrega' then (select coalesce(sum(amount), 0) from public.campaign_bonus_payouts
          where campaign_id = l.id and courier_id = me.profile_id and created_at >= private.week_start(me.city_id)) end,
      'rewards', coalesce((select jsonb_agg(jsonb_build_object('tier', r.tier, 'kind', r.kind, 'amount', r.amount,
          'prize', r.prize, 'status', r.status, 'release_at', r.release_at, 'round', r.round,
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
    ) order by
       -- Primeiro o que pede ação ou vale agora: bônus ligado, ativação disponível, rodada de hoje.
       (l.kind = 'bonus_entrega' and private.campaign_bonus_reason(l, me.city_id, now()) is not null) desc,
       coalesce((i.round ->> 'can_activate')::boolean, false) desc,
       coalesce((i.round ->> 'counting')::boolean, false) desc,
       l.starts_at desc), '[]'::jsonb)
  from live l join info i on i.id = l.id, me;
$$;
