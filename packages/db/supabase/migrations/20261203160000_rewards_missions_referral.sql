-- Rewards · Etapa 7: missões, níveis e validade por rotina diária, aviso de pontos a vencer e indicação de clientes.

alter table public.customer_referrals add column if not exists device_hash text;
create index if not exists customer_referrals_device_idx on public.customer_referrals (device_hash) where device_hash is not null;

/** Chave do período da missão (igual a core/rewards.ts missionPeriodKey). */
create or replace function private.mission_period_key(p_period text, p_at timestamptz default now())
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_period = 'unica' then 'unica' else to_char(p_at at time zone 'America/Sao_Paulo', 'YYYY-MM') end;
$$;

/** Recalcula o progresso das missões ativas da pessoa no período atual. */
create or replace function private.mission_refresh(p_profile uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.reward_missions;
  v_key text;
  v_from timestamptz;
  v_prog int;
begin
  for m in select * from public.reward_missions
           where active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()) loop
    v_key := private.mission_period_key(m.period);
    v_from := case when m.period = 'unica' then '-infinity'::timestamptz
                   else date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' end;
    v_prog := case m.metric
      when 'pedidos' then (select count(*) from public.food_orders
        where customer_id = p_profile and status = 'entregue' and delivered_at >= v_from)
      when 'primeiro_pedido' then (select least(1, count(*)) from public.food_orders
        where customer_id = p_profile and status = 'entregue')
      when 'restaurantes_distintos' then (select count(distinct restaurant_id) from public.food_orders
        where customer_id = p_profile and status = 'entregue' and delivered_at >= v_from)
      when 'fim_de_semana' then (select count(*) from public.food_orders
        where customer_id = p_profile and status = 'entregue' and delivered_at >= v_from
          and extract(isodow from created_at at time zone 'America/Sao_Paulo') in (5, 6, 7))
      when 'indicacoes' then (select count(*) from public.customer_referrals
        where referrer_id = p_profile and status = 'recompensado' and rewarded_at >= v_from)
      else 0 end;
    insert into public.reward_mission_progress as mp (mission_id, profile_id, period_key, progress, completed_at)
    values (m.id, p_profile, v_key, least(v_prog, m.goal), case when v_prog >= m.goal then now() end)
    on conflict (mission_id, profile_id, period_key) do update set
      progress = greatest(mp.progress, least(v_prog, m.goal)),
      completed_at = coalesce(mp.completed_at, case when v_prog >= m.goal then now() end);
  end loop;
end $$;

/** Missões do período com o progresso da pessoa. */
create or replace function public.my_missions()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  perform private.mission_refresh(auth.uid());
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'title', m.title, 'description', m.description, 'icon', m.icon, 'goal', m.goal,
      'metric', m.metric, 'reward_points', m.reward_points, 'period', m.period,
      'progress', coalesce(p.progress, 0), 'completed_at', p.completed_at, 'claimed_at', p.claimed_at)
      order by m.position)
    from public.reward_missions m
    left join public.reward_mission_progress p on p.mission_id = m.id and p.profile_id = auth.uid()
      and p.period_key = private.mission_period_key(m.period)
    where m.active and (m.starts_at is null or m.starts_at <= now()) and (m.ends_at is null or m.ends_at > now())
  ), '[]'::jsonb);
end $$;

/** "Receber": credita os pontos da missão concluída, uma vez por período. */
create or replace function public.rewards_claim_mission(p_mission uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.reward_missions;
  p public.reward_mission_progress;
  v_key text;
  v_rule public.reward_rules;
  v_tier public.reward_tiers;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  select * into m from public.reward_missions where id = p_mission and active;
  if m.id is null then raise exception 'Missão indisponível' using errcode = 'P0002'; end if;
  perform private.mission_refresh(auth.uid());
  v_key := private.mission_period_key(m.period);
  select * into p from public.reward_mission_progress
  where mission_id = m.id and profile_id = auth.uid() and period_key = v_key for update;
  if p.completed_at is null then raise exception 'Conclua a missão para receber' using errcode = 'P0001'; end if;
  if p.claimed_at is not null then raise exception 'Você já recebeu esta missão' using errcode = 'P0001'; end if;
  v_rule := private.reward_rule_current();
  v_tier := private.reward_tier_of(auth.uid());
  perform private.reward_post(auth.uid(), 'recebido', m.reward_points, 'missao', m.id::text,
    'missao:' || m.id || ':' || auth.uid() || ':' || v_key, 'Missão ' || m.title,
    case when v_tier.points_expire then now() + make_interval(months => v_rule.expiry_months) end);
  update public.reward_mission_progress set claimed_at = now()
  where mission_id = m.id and profile_id = auth.uid() and period_key = v_key;
  return jsonb_build_object('points', m.reward_points,
    'balance', (select balance from public.reward_accounts where profile_id = auth.uid()));
end $$;

-- ─── Indicação de clientes ──────────────────────────────────────────────────

/** Código de indicação: PRIMEIRONOME-XXX (só letras sem acento, até 10). */
create or replace function private.customer_ref_code(p_profile uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_base text;
  v_chars text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
begin
  select code into v_code from public.customer_referral_codes where profile_id = p_profile;
  if v_code is not null then return v_code; end if;
  select left(regexp_replace(upper(translate(split_part(coalesce(nullif(full_name, ''), 'Amigo'), ' ', 1),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')), '[^A-Z]', '', 'g'), 10)
    into v_base from public.profiles where id = p_profile;
  if length(coalesce(v_base, '')) < 2 then v_base := 'AMIGO'; end if;
  loop
    v_code := v_base || '-' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '')
                                 from generate_series(1, 3));
    exit when not exists (select 1 from public.customer_referral_codes where code = v_code);
  end loop;
  insert into public.customer_referral_codes (profile_id, code) values (p_profile, v_code)
  on conflict (profile_id) do nothing;
  return (select code from public.customer_referral_codes where profile_id = p_profile);
end $$;

/** Indique e ganhe: meu código, números e indicações. */
create or replace function public.my_customer_referral()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  v_code := private.customer_ref_code(auth.uid());
  return jsonb_build_object(
    'code', v_code,
    'points', coalesce((select (value #>> '{}')::int from private.settings where key = 'rewards_referral_points'), 500),
    'coupon_value', (select value from public.reward_coupons where code =
      coalesce((select value #>> '{}' from private.settings where key = 'rewards_referral_coupon'), 'INDICACAO10')),
    'invites', (select count(*) from public.customer_referrals where referrer_id = auth.uid()),
    'ordered', (select count(*) from public.customer_referrals where referrer_id = auth.uid() and status = 'recompensado'),
    'earned', (select coalesce(sum(amount), 0) from public.reward_ledger
               where profile_id = auth.uid() and source = 'indicacao' and amount > 0),
    'referrals', coalesce((select jsonb_agg(jsonb_build_object(
        'name', split_part(coalesce(nullif(p.full_name, ''), 'Amigo'), ' ', 1)
                || coalesce(' ' || left(nullif(split_part(p.full_name, ' ', 2), ''), 1) || '.', ''),
        'status', c.status, 'created_at', c.created_at, 'rewarded_at', c.rewarded_at) order by c.created_at desc)
      from public.customer_referrals c join public.profiles p on p.id = c.referee_id
      where c.referrer_id = auth.uid()), '[]'::jsonb));
end $$;

/** Página do convite (sem login): primeiro nome de quem indicou e o valor do cupom. */
create or replace function public.customer_referral_preview(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('name', split_part(coalesce(nullif(p.full_name, ''), 'Um amigo'), ' ', 1),
    'coupon_value', (select value from public.reward_coupons where code =
      coalesce((select value #>> '{}' from private.settings where key = 'rewards_referral_coupon'), 'INDICACAO10')))
  from public.customer_referral_codes c join public.profiles p on p.id = c.profile_id
  where c.code = upper(trim(p_code)) and c.active and p.deleted_at is null;
$$;

/**
 * O indicado registra o código depois de entrar. Bloqueia autoindicação e duplicidade
 * (mesmo CPF ou telefone do indicador, aparelho já usado em outra indicação, conta antiga ou que já pediu).
 * Válido: ganha o cupom de boas-vindas. O indicador ganha os pontos quando o 1º pedido for entregue.
 */
create or replace function public.customer_referral_claim(p_code text, p_device text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.customer_referral_codes;
  me public.profiles;
  ref public.profiles;
  v_reason text;
  v_coupon uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode = '42501'; end if;
  select * into c from public.customer_referral_codes where code = upper(trim(p_code)) and active;
  if c.profile_id is null then return jsonb_build_object('ok', false, 'reason', 'Código de indicação não encontrado.'); end if;
  select * into me from public.profiles where id = auth.uid();
  select * into ref from public.profiles where id = c.profile_id;
  if c.profile_id = me.id then
    return jsonb_build_object('ok', false, 'reason', 'Não dá para indicar a si mesmo.');
  end if;
  if exists (select 1 from public.customer_referrals where referee_id = me.id) then
    return jsonb_build_object('ok', false, 'reason', 'Esta conta já foi indicada.');
  end if;
  v_reason := case
    when me.cpf_index is not null and me.cpf_index = ref.cpf_index then 'mesmo CPF do indicador'
    when me.phone is not null and me.phone = ref.phone then 'mesmo telefone do indicador'
    when nullif(p_device, '') is not null and exists (select 1 from public.customer_referrals where device_hash = md5(p_device))
      then 'aparelho já usado em outra indicação'
    when me.created_at < now() - interval '7 days' then 'conta criada antes do convite'
    when exists (select 1 from public.food_orders where customer_id = me.id and status not in ('recusado', 'cancelado'))
      then 'conta já tinha pedido no Food'
  end;
  insert into public.customer_referrals (referrer_id, referee_id, code, status, invalid_reason, device_hash)
  values (c.profile_id, me.id, c.code, case when v_reason is null then 'cadastrado' else 'invalido' end, v_reason,
    case when nullif(p_device, '') is not null then md5(p_device) end);
  if v_reason is not null then
    return jsonb_build_object('ok', false, 'reason', 'Indicação não elegível.');
  end if;
  select id into v_coupon from public.reward_coupons where code =
    coalesce((select value #>> '{}' from private.settings where key = 'rewards_referral_coupon'), 'INDICACAO10');
  if v_coupon is not null then
    insert into public.reward_coupon_grants (coupon_id, profile_id, reason) values (v_coupon, me.id, 'indicacao')
    on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'coupon', (select code from public.reward_coupons where id = v_coupon),
    'referrer', split_part(coalesce(nullif(ref.full_name, ''), 'Seu amigo'), ' ', 1));
end $$;

/** Primeiro pedido do indicado entregue: pontos para quem indicou (uma vez). */
create or replace function private.customer_referral_reward(p_referee uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.customer_referrals;
  v_pts int := coalesce((select (value #>> '{}')::int from private.settings where key = 'rewards_referral_points'), 500);
  v_rule public.reward_rules;
  v_tier public.reward_tiers;
  v_name text;
begin
  select * into r from public.customer_referrals where referee_id = p_referee and status = 'cadastrado' for update;
  if r.id is null then return; end if;
  v_rule := private.reward_rule_current();
  v_tier := private.reward_tier_of(r.referrer_id);
  select split_part(coalesce(nullif(full_name, ''), 'amigo'), ' ', 1) into v_name from public.profiles where id = p_referee;
  update public.customer_referrals set status = 'recompensado', rewarded_at = now() where id = r.id;
  perform private.reward_post(r.referrer_id, 'recebido', v_pts, 'indicacao', r.id::text, 'indicacao:' || r.id,
    'Indicação de ' || v_name,
    case when v_tier.points_expire then now() + make_interval(months => v_rule.expiry_months) end);
  perform private.notify(r.referrer_id, 'food', jsonb_build_object('title', '+' || v_pts || ' pts pela indicação',
    'body', v_name || ' fez o primeiro pedido no Food.', 'url', '/rewards/indique'));
  perform private.mission_refresh(r.referrer_id);
end $$;

-- Na entrega do Food: missões do cliente e recompensa de quem indicou.
create or replace function private.food_rewards_on_delivered()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'entregue' and old.status is distinct from 'entregue' then
    perform private.mission_refresh(new.customer_id);
    perform private.customer_referral_reward(new.customer_id);
  end if;
  return new;
end $$;

drop trigger if exists food_orders_rewards_delivered on public.food_orders;
create trigger food_orders_rewards_delivered after update of status on public.food_orders
  for each row execute function private.food_rewards_on_delivered();

-- ─── Rotina diária: níveis, validade e aviso ────────────────────────────────

/** Lotes de pontos ainda abertos (FIFO pela validade mais próxima). */
create or replace function private.reward_open_lots(p_profile uuid)
returns table (expires_at timestamptz, amount int)
language sql
stable
security definer
set search_path = ''
as $$
  with credits as (
    select row_number() over (order by coalesce(l.expires_at, 'infinity'::timestamptz), l.id) n, l.amount, l.expires_at
    from public.reward_ledger l
    where l.profile_id = p_profile and l.kind <> 'pendente' and l.amount > 0
  ), debt as (
    select coalesce(-sum(l.amount), 0)::int d from public.reward_ledger l
    where l.profile_id = p_profile and l.kind <> 'pendente' and l.amount < 0
  )
  select c.expires_at, greatest(0, least(c.amount, sum(c.amount) over (order by c.n) - (select d from debt)))::int
  from credits c;
$$;

/**
 * Todo dia (03:10 em Brasília):
 * 1) vence os pontos com validade passada (lançamento "expirado", idempotente por dia);
 * 2) avisa quem tem pontos vencendo daqui a 15 dias;
 * 3) recalcula o nível pelos pontos dos últimos 12 meses (sobe e desce);
 * 4) marca como expirados os prêmios vencidos.
 */
create or replace function public.rewards_daily()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p uuid;
  v_exp int;
  v_soon int;
  v_today text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
  v_target date := (now() at time zone 'America/Sao_Paulo')::date + 15;
  n_exp int := 0;
  n_warn int := 0;
  n_tier int := 0;
  v_old uuid;
  v_new uuid;
begin
  for p in select distinct profile_id from public.reward_ledger loop
    select coalesce(sum(amount), 0) into v_exp from private.reward_open_lots(p) where expires_at <= now();
    if v_exp > 0 then
      if private.reward_post(p, 'expirado', -v_exp, 'expiracao', null, 'expira:' || p || ':' || v_today,
          'Pontos vencidos') then
        n_exp := n_exp + 1;
      end if;
    end if;
    select coalesce(sum(amount), 0) into v_soon from private.reward_open_lots(p)
    where (expires_at at time zone 'America/Sao_Paulo')::date = v_target;
    if v_soon > 0 then
      perform private.notify(p, 'food', jsonb_build_object('title', v_soon || ' pontos vencem em 15 dias',
        'body', 'Troque por um prêmio no catálogo ou use no próximo pedido do Food.', 'url', '/rewards/catalogo'));
      n_warn := n_warn + 1;
    end if;
    select tier_id into v_old from public.reward_accounts where profile_id = p;
    perform private.reward_refresh(p);
    select t.id into v_new from public.reward_tiers t
    where t.min_points_12m <= (select points_12m from public.reward_accounts where profile_id = p)
    order by t.min_points_12m desc limit 1;
    if v_new is distinct from v_old then
      update public.reward_accounts set tier_id = v_new, updated_at = now() where profile_id = p;
      n_tier := n_tier + 1;
    end if;
  end loop;
  -- Prêmios resgatados que passaram da validade.
  update public.reward_redemptions set status = 'expirado' where status = 'ativo' and expires_at < now();
  return jsonb_build_object('expirados', n_exp, 'avisos', n_warn, 'niveis', n_tier);
end $$;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'mf-rewards-daily') then
    perform cron.unschedule('mf-rewards-daily');
  end if;
  perform cron.schedule('mf-rewards-daily', '10 6 * * *', 'select public.rewards_daily()');
end $$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'public.my_missions()', 'public.rewards_claim_mission(uuid)', 'public.my_customer_referral()',
    'public.customer_referral_claim(text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;
revoke all on function public.customer_referral_preview(text) from public;
grant execute on function public.customer_referral_preview(text) to anon, authenticated;
revoke all on function public.rewards_daily() from public, anon, authenticated;
revoke all on function private.mission_refresh(uuid) from public, anon, authenticated;
revoke all on function private.customer_ref_code(uuid) from public, anon, authenticated;
revoke all on function private.customer_referral_reward(uuid) from public, anon, authenticated;
revoke all on function private.reward_open_lots(uuid) from public, anon, authenticated;
