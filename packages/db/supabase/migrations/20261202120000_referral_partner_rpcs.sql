-- MotoFreela Indica · consultas do app Parceiro (só as próprias indicações; nada de dado bruto da empresa
-- além da receita elegível agregada por mês).

/** Status mostrado ao parceiro (espelha displayStatus de packages/core/src/referral.ts). */
create or replace function private.referral_display_status(r public.referrals, p_free_until timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when r.status in ('recusada', 'em_analise', 'aguardando_cadastro') then r.status
    when r.period_end is not null and now() >= r.period_end then 'encerrada'
    when r.first_revenue_at is null and p_free_until > now() then 'periodo_gratuito'
    else 'ativa' end;
$$;

/** Mês atual do período (1 = primeiro). */
create or replace function private.referral_month_index(p_first timestamptz)
returns int
language sql
stable
set search_path = ''
as $$
  select case when p_first is null then null else
    ((extract(year from now() at time zone 'America/Sao_Paulo') - extract(year from p_first at time zone 'America/Sao_Paulo')) * 12
     + extract(month from now() at time zone 'America/Sao_Paulo') - extract(month from p_first at time zone 'America/Sao_Paulo') + 1)::int end;
$$;

/** Cartão do MotoFreela Indica (tela 09). */
create or replace function public.my_referral_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  rv public.referral_rule_versions;
begin
  select * into rv from public.referral_rule_versions where published_at <= now() order by published_at desc limit 1;
  return jsonb_build_object(
    'code', (select jsonb_build_object('code', code, 'active', active) from public.referral_codes where courier_id = auth.uid()),
    'month', v_month,
    'month_amount', coalesce((select sum(k.amount) from public.referral_commissions k join public.referrals r on r.id = k.referral_id
                              where r.courier_id = auth.uid() and k.month = v_month and k.status <> 'cancelada'), 0),
    'accumulated', coalesce((select sum(k.amount) from public.referral_commissions k join public.referrals r on r.id = k.referral_id
                             where r.courier_id = auth.uid() and k.status = 'liberada'), 0),
    'pending', coalesce((select sum(k.amount) from public.referral_commissions k join public.referrals r on r.id = k.referral_id
                         where r.courier_id = auth.uid() and k.status = 'pendente'), 0),
    'total', (select count(*) from public.referrals where courier_id = auth.uid()),
    'active', (select count(*) from public.referrals r join public.companies c on c.id = r.company_id
               where r.courier_id = auth.uid() and private.referral_display_status(r, c.free_until) = 'ativa'),
    'rule', jsonb_build_object('version', rv.version, 'pct', rv.pct, 'months', rv.months, 'release_days', rv.release_days,
                               'published_at', rv.published_at)
  );
end $$;

/** Minhas indicações (tela 10). */
create or replace function public.my_referrals()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', r.id,
      'company', c.trade_name,
      'created_at', r.created_at,
      'status', private.referral_display_status(r, c.free_until),
      'first_revenue_at', r.first_revenue_at,
      'period_end', r.period_end,
      'months', rv.months,
      'month_index', least(rv.months, private.referral_month_index(r.first_revenue_at)),
      'month_amount', coalesce((select sum(k.amount) from public.referral_commissions k where k.referral_id = r.id
        and k.month = date_trunc('month', now() at time zone 'America/Sao_Paulo')::date and k.status <> 'cancelada'), 0),
      'total', coalesce((select sum(k.amount) from public.referral_commissions k where k.referral_id = r.id and k.status <> 'cancelada'), 0)
    ) x
    from public.referrals r
    join public.companies c on c.id = r.company_id
    join public.referral_rule_versions rv on rv.id = r.rule_version_id
    where r.courier_id = auth.uid()
  ) t;
$$;

/** Detalhe da empresa indicada (tela 11): período, barras dos 12 meses e histórico com ajustes. */
create or replace function public.referral_detail(p_referral uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.referrals;
  c public.companies;
  rv public.referral_rule_versions;
begin
  select * into r from public.referrals where id = p_referral and courier_id = auth.uid();
  if r.id is null then
    raise exception 'Indicação não encontrada' using errcode = 'P0002';
  end if;
  select * into c from public.companies where id = r.company_id;
  select * into rv from public.referral_rule_versions where id = r.rule_version_id;
  return jsonb_build_object(
    'id', r.id,
    'company', c.trade_name,
    'created_at', r.created_at,
    'status', private.referral_display_status(r, c.free_until),
    'first_revenue_at', r.first_revenue_at,
    'period_end', r.period_end,
    'months', rv.months,
    'pct', rv.pct,
    'month_index', least(rv.months, private.referral_month_index(r.first_revenue_at)),
    'month_amount', coalesce((select sum(k.amount) from public.referral_commissions k where k.referral_id = r.id
      and k.month = date_trunc('month', now() at time zone 'America/Sao_Paulo')::date and k.status <> 'cancelada'), 0),
    'total', coalesce((select sum(k.amount) from public.referral_commissions k where k.referral_id = r.id and k.status <> 'cancelada'), 0),
    'history', coalesce((select jsonb_agg(jsonb_build_object('month', k.month, 'kind', k.kind, 'eligible_revenue', k.eligible_revenue,
        'amount', k.amount, 'status', k.status, 'release_at', k.release_at) order by k.month desc, k.kind)
      from public.referral_commissions k where k.referral_id = r.id), '[]'::jsonb)
  );
end $$;

/** Lançamentos de indicação para a aba Ganhos (liberados vêm da carteira; aqui os pendentes). */
create or replace function public.my_pending_referral_commissions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'company', c.trade_name, 'month', k.month, 'kind', k.kind,
      'amount', k.amount, 'release_at', k.release_at, 'created_at', k.created_at) order by k.release_at), '[]'::jsonb)
  from public.referral_commissions k
  join public.referrals r on r.id = k.referral_id
  join public.companies c on c.id = r.company_id
  where r.courier_id = auth.uid() and k.status = 'pendente' and k.amount <> 0;
$$;

revoke all on function public.my_referral_summary() from public, anon;
revoke all on function public.my_referrals() from public, anon;
revoke all on function public.referral_detail(uuid) from public, anon;
revoke all on function public.my_pending_referral_commissions() from public, anon;
grant execute on function public.my_referral_summary() to authenticated;
grant execute on function public.my_referrals() to authenticated;
grant execute on function public.referral_detail(uuid) to authenticated;
grant execute on function public.my_pending_referral_commissions() to authenticated;
