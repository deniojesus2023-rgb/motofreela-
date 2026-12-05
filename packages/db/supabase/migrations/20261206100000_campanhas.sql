-- Campanhas para motoboys (etapa 1): o admin cria, programa, ativa e pausa campanhas; o app Parceiro
-- mostra banner e "Promoções ativas" com o progresso. Pagamentos automáticos: etapa 2. Bônus de pico,
-- chuva e alta demanda: etapa 3.

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 80),
  kind text not null check (kind in ('boas_vindas', 'indicacao', 'desafio', 'bonus_entrega')),
  -- Cidade da campanha (null = todas).
  city_id uuid references public.cities (id) on delete set null,
  status text not null default 'rascunho' check (status in ('rascunho', 'ativa', 'pausada', 'encerrada')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  -- Teto: ao atingir, a campanha para de aceitar novos participantes.
  budget numeric(10, 2) not null default 500 check (budget >= 0),
  -- Regras do tipo (metas, valores, gatilhos). Formato em private.campaign_config_ok.
  config jsonb not null default '{}'::jsonb,
  banner_title text not null check (char_length(banner_title) between 3 and 60),
  banner_text text check (char_length(banner_text) <= 140),
  banner_image text,
  rules text check (char_length(rules) <= 4000),
  created_by uuid references public.profiles (id) on delete set null,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_period check (ends_at is null or ends_at > starts_at)
);
create index campaigns_active_idx on public.campaigns (status, starts_at, ends_at);
alter table public.campaigns enable row level security;
create policy campaigns_admin on public.campaigns for all to authenticated
  using (private.has_admin_role('operacao')) with check (private.has_admin_role('operacao'));

-- Banner: food/campanhas/{arquivo}, só o admin escreve (o bucket food é público para leitura).
create policy food_campaign_write on storage.objects for all to authenticated
  using (bucket_id = 'food' and (storage.foldername(name))[1] = 'campanhas' and private.has_admin_role('operacao'))
  with check (bucket_id = 'food' and (storage.foldername(name))[1] = 'campanhas' and private.has_admin_role('operacao'));

/** Confere o formato das regras de cada tipo (metas crescentes, valores positivos). */
create or replace function private.campaign_config_ok(p_kind text, c jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  t jsonb;
  v_prev int := 0;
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
    if coalesce((c ->> 'deliveries')::int, 0) <= 0 then return 'Informe a meta de entregas'; end if;
    if coalesce((c ->> 'amount')::numeric, 0) <= 0 and coalesce(trim(c ->> 'prize'), '') = '' then
      return 'Informe o valor ou o prêmio';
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

-- ─── Admin ──────────────────────────────────────────────────────────────────
create or replace function public.admin_campaigns()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not private.has_admin_role('operacao') then '[]'::jsonb else
    coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('city_name', ci.name,
        'live', c.status = 'ativa' and c.starts_at <= now() and (c.ends_at is null or c.ends_at > now()))
      order by (c.status = 'ativa') desc, c.created_at desc)
    from public.campaigns c left join public.cities ci on ci.id = c.city_id), '[]'::jsonb) end;
$$;
revoke all on function public.admin_campaigns() from public, anon;
grant execute on function public.admin_campaigns() to authenticated;

/** Cria (sem id) ou edita uma campanha. Campanha ativa só muda texto, banner, fim e teto. */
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
begin
  if not private.has_admin_role('operacao') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  v_err := private.campaign_config_ok(p ->> 'kind', coalesce(p -> 'config', '{}'::jsonb));
  if v_err is not null then raise exception '%', v_err using errcode = '22023'; end if;
  if v_id is null then
    insert into public.campaigns (name, kind, city_id, starts_at, ends_at, budget, config, banner_title, banner_text,
      banner_image, rules, created_by)
    values (trim(p ->> 'name'), p ->> 'kind', nullif(p ->> 'city_id', '')::uuid,
      coalesce(nullif(p ->> 'starts_at', '')::timestamptz, now()), nullif(p ->> 'ends_at', '')::timestamptz,
      coalesce((p ->> 'budget')::numeric, 500), coalesce(p -> 'config', '{}'::jsonb), trim(p ->> 'banner_title'),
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
      budget = coalesce((p ->> 'budget')::numeric, budget), config = coalesce(p -> 'config', config),
      banner_title = trim(p ->> 'banner_title'), banner_text = nullif(trim(p ->> 'banner_text'), ''),
      banner_image = nullif(p ->> 'banner_image', ''), rules = nullif(trim(p ->> 'rules'), ''), updated_at = now()
    where id = c.id returning * into c;
    insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
    values (auth.uid(), 'editar', 'campanha', c.id::text, to_jsonb(c));
  end if;
  return c;
end $$;
revoke all on function public.admin_campaign_save(jsonb) from public, anon;
grant execute on function public.admin_campaign_save(jsonb) to authenticated;

/** Ativar, pausar ou encerrar. Ao ativar, os motoboys da cidade recebem o aviso. */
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
  if v_first then
    perform private.notify(co.profile_id, 'campanha', jsonb_build_object('campaign_id', c.id,
      'title', c.banner_title, 'body', coalesce(c.banner_text, 'Toque para ver como participar.'),
      'url', '/campanhas/' || c.id))
    from public.couriers co join public.profiles p on p.id = co.profile_id
    where co.status = 'aprovado' and (c.city_id is null or p.city_id = c.city_id);
  end if;
  return c;
end $$;
revoke all on function public.admin_campaign_status(uuid, text) from public, anon;
grant execute on function public.admin_campaign_status(uuid, text) to authenticated;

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
  insert into public.campaigns (name, kind, city_id, starts_at, ends_at, budget, config, banner_title, banner_text,
    banner_image, rules, created_by)
  select left(name || ' (cópia)', 80), kind, city_id, now(), null, budget, config, banner_title, banner_text,
    banner_image, rules, auth.uid()
  from public.campaigns where id = p_id
  returning * into c;
  if c.id is null then raise exception 'Campanha não encontrada' using errcode = 'P0002'; end if;
  return c;
end $$;
revoke all on function public.admin_campaign_duplicate(uuid) from public, anon;
grant execute on function public.admin_campaign_duplicate(uuid) to authenticated;

-- ─── Parceiro ───────────────────────────────────────────────────────────────
/**
 * Campanhas no ar para este motoboy (cidade e período), com o progresso:
 *  - boas_vindas: só para quem foi aprovado depois do início; entregas desde a aprovação, dentro do prazo;
 *  - desafio / bonus_entrega: entregas no período da campanha;
 *  - indicacao: entregas dos indicados (etapa 2 liga os indicados).
 */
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
        when l.kind = 'boas_vindas' then (select count(*) from public.orders o where o.courier_id = me.profile_id
          and o.status = 'entregue' and o.delivered_at >= me.verified_at
          and o.delivered_at < me.verified_at + make_interval(days => coalesce((l.config ->> 'window_days')::int, 60)))
        when l.kind in ('desafio', 'bonus_entrega') then (select count(*) from public.orders o where o.courier_id = me.profile_id
          and o.status = 'entregue' and o.delivered_at >= l.starts_at and (l.ends_at is null or o.delivered_at < l.ends_at))
        else 0 end
    ) order by l.starts_at desc), '[]'::jsonb)
  from live l, me;
$$;
revoke all on function public.courier_campaigns() from public, anon;
grant execute on function public.courier_campaigns() to authenticated;

-- Campanha que passa do fim vira "encerrada" (pg_cron, a cada hora).
create or replace function public.campaigns_close_expired()
returns int
language sql
security definer
set search_path = ''
as $$
  with u as (update public.campaigns set status = 'encerrada', updated_at = now()
    where status in ('ativa', 'pausada') and ends_at is not null and ends_at <= now() returning 1)
  select count(*)::int from u;
$$;
revoke all on function public.campaigns_close_expired() from public, anon, authenticated;
select cron.schedule('mf-campaigns-close', '7 * * * *', 'select public.campaigns_close_expired()');
