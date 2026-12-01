-- MotoFreela Indica · Etapa F: cadastro da empresa (CNPJ novo) e painel Admin · Indicações (tela 17).
-- Toda ação do admin vai para admin_audit.

/** Cadastro da empresa: confirma que o CNPJ é novo na MotoFreela (o resto dos dados vem da BrasilAPI). */
create or replace function public.cnpj_available(p_cnpj text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_valid_cnpj(regexp_replace(p_cnpj, '\D', '', 'g'))
     and not exists (select 1 from public.companies where cnpj = regexp_replace(p_cnpj, '\D', '', 'g'));
$$;

/** Tela 17: KPIs do mês, contagens, tabela, regra vigente e auditoria. */
create or replace function public.admin_referrals(p_month date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := coalesce(date_trunc('month', p_month)::date,
                           date_trunc('month', now() at time zone 'America/Sao_Paulo')::date);
  v_prev date := (v_month - interval '1 month')::date;
  rv public.referral_rule_versions;
begin
  perform private.require_admin('super_admin', 'financeiro', 'operacao');
  select * into rv from public.referral_rule_versions where published_at <= now() order by published_at desc limit 1;
  return jsonb_build_object(
    'month', v_month,
    'eligible', coalesce((select sum(eligible_revenue) from public.referral_commissions where month = v_month and kind = 'comissao' and status <> 'cancelada'), 0),
    'eligible_prev', coalesce((select sum(eligible_revenue) from public.referral_commissions where month = v_prev and kind = 'comissao' and status <> 'cancelada'), 0),
    'pending', coalesce((select sum(amount) from public.referral_commissions where status = 'pendente'), 0),
    'pending_count', (select count(*) from public.referral_commissions where status = 'pendente' and amount <> 0),
    'released', coalesce((select sum(amount) from public.referral_commissions where status = 'liberada'
                          and released_at >= (v_month::timestamp at time zone 'America/Sao_Paulo')
                          and released_at < ((v_month + interval '1 month')::timestamp at time zone 'America/Sao_Paulo')), 0),
    'refunds', coalesce((select -sum(amount) from public.referral_commissions where kind = 'ajuste' and month = v_month and status <> 'cancelada'), 0),
    'refunds_count', (select count(*) from public.referral_commissions where kind = 'ajuste' and month = v_month and status <> 'cancelada'),
    'companies', (select count(*) from public.referrals),
    'referrers', (select count(distinct courier_id) from public.referrals),
    'in_review', (select count(*) from public.referrals where status = 'em_analise'),
    'rule', to_jsonb(rv),
    'rows', coalesce((select jsonb_agg(x order by (x ->> 'created_at') desc) from (
      select jsonb_build_object(
        'id', r.id,
        'company_id', c.id,
        'company', c.trade_name,
        'cnpj', c.cnpj,
        'courier_id', r.courier_id,
        'courier', p.full_name,
        'code', r.code,
        'code_active', rc.active,
        'status', private.referral_display_status(r, c.free_until),
        'flagged_reason', r.flagged_reason,
        'free_until', c.free_until,
        'created_at', r.created_at,
        'rule_version', rv2.version,
        'months', rv2.months,
        'month_index', least(rv2.months, private.referral_month_index(r.first_revenue_at)),
        'eligible', coalesce((select sum(k.eligible_revenue) from public.referral_commissions k
                              where k.referral_id = r.id and k.month = v_month and k.kind = 'comissao' and k.status <> 'cancelada'), 0),
        'commission', coalesce((select sum(k.amount) from public.referral_commissions k
                                where k.referral_id = r.id and k.month = v_month and k.status <> 'cancelada'), 0)
      ) x
      from public.referrals r
      join public.companies c on c.id = r.company_id
      join public.profiles p on p.id = r.courier_id
      join public.referral_rule_versions rv2 on rv2.id = r.rule_version_id
      left join public.referral_codes rc on rc.courier_id = r.courier_id
    ) t), '[]'::jsonb),
    'audit', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'admin', pa.full_name, 'action', a.action,
        'entity', a.entity, 'entity_id', a.entity_id, 'diff', a.diff, 'created_at', a.created_at) order by a.created_at desc)
      from (select * from public.admin_audit where entity in ('referral', 'referral_rules', 'referral_code', 'invoice')
            order by created_at desc limit 20) a
      left join public.profiles pa on pa.id = a.admin_id), '[]'::jsonb)
  );
end $$;

/**
 * Ações sobre uma indicação:
 *   aprovar   → em análise passa a valer (as comissões retidas seguem a regra normal);
 *   duplicado → recusada e comissões pendentes canceladas;
 *   fraude    → recusada, pendentes canceladas e código do parceiro bloqueado.
 */
create or replace function public.admin_referral_action(p_referral uuid, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.referrals;
  v_free timestamptz;
  v_cancelled int := 0;
begin
  perform private.require_admin('super_admin', 'operacao');
  select * into r from public.referrals where id = p_referral for update;
  if r.id is null then
    raise exception 'Indicação não encontrada' using errcode = 'P0002';
  end if;
  select free_until into v_free from public.companies where id = r.company_id;

  if p_action = 'aprovar' then
    if r.status <> 'em_analise' then
      raise exception 'Só indicações em análise podem ser aprovadas' using errcode = '22023';
    end if;
    update public.referrals set flagged_reason = null,
      status = case when r.period_end is not null and now() >= r.period_end then 'encerrada'
                    when r.first_revenue_at is null and v_free > now() then 'periodo_gratuito' else 'ativa' end
    where id = r.id;
  elsif p_action in ('duplicado', 'fraude') then
    update public.referrals set status = 'recusada',
      flagged_reason = case when p_action = 'duplicado' then 'cnpj_duplicado' else 'fraude' end
    where id = r.id;
    update public.referral_commissions set status = 'cancelada' where referral_id = r.id and status = 'pendente';
    get diagnostics v_cancelled = row_count;
    if p_action = 'fraude' then
      update public.referral_codes set active = false, blocked_reason = coalesce(nullif(trim(p_note), ''), 'fraude')
      where courier_id = r.courier_id;
    end if;
  else
    raise exception 'Ação desconhecida' using errcode = '22023';
  end if;

  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), p_action, 'referral', r.id::text,
    jsonb_build_object('status_de', r.status, 'comissoes_canceladas', v_cancelled, 'nota', nullif(trim(p_note), '')));
end $$;

/** Reativa o código de um parceiro bloqueado. */
create or replace function public.admin_unblock_referral_code(p_courier uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('super_admin', 'operacao');
  update public.referral_codes set active = true, blocked_reason = null where courier_id = p_courier;
  insert into public.admin_audit (admin_id, action, entity, entity_id) values (auth.uid(), 'desbloquear', 'referral_code', p_courier::text);
end $$;

/** Período gratuito/promocional da empresa: não conta para o período nem gera comissão. */
create or replace function public.admin_set_company_free_until(p_company uuid, p_until date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old timestamptz;
  v_new timestamptz := case when p_until is null then null
                            else ((p_until + 1)::timestamp at time zone 'America/Sao_Paulo') end;
begin
  perform private.require_admin('super_admin', 'operacao', 'financeiro');
  select free_until into v_old from public.companies where id = p_company;
  update public.companies set free_until = v_new where id = p_company;
  if not found then
    raise exception 'Empresa não encontrada' using errcode = 'P0002';
  end if;
  update public.referrals set status = case when v_new > now() then 'periodo_gratuito' else 'ativa' end
  where company_id = p_company and status in ('periodo_gratuito', 'ativa') and first_revenue_at is null;
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'periodo_gratuito', 'referral', p_company::text, jsonb_build_object('de', v_old, 'para', v_new));
end $$;

/** Nova versão das regras. Vale só para indicações registradas depois da publicação. */
create or replace function public.admin_publish_referral_rules(p_pct numeric, p_months int, p_release_days int)
returns public.referral_rule_versions
language plpgsql
security definer
set search_path = ''
as $$
declare
  cur public.referral_rule_versions;
  nv public.referral_rule_versions;
  v_version text;
begin
  perform private.require_admin('super_admin');
  if p_pct is null or p_pct <= 0 or p_pct > 0.5 then
    raise exception 'Percentual entre 0,1%% e 50%%' using errcode = '22023';
  end if;
  if p_months is null or p_months not between 1 and 60 then
    raise exception 'Duração entre 1 e 60 meses' using errcode = '22023';
  end if;
  if p_release_days is null or p_release_days not between 0 and 90 then
    raise exception 'Prazo de liberação entre 0 e 90 dias' using errcode = '22023';
  end if;
  select * into cur from public.referral_rule_versions order by published_at desc limit 1;
  if cur.pct = p_pct and cur.months = p_months and cur.release_days = p_release_days then
    raise exception 'Nada mudou em relação à versão %', cur.version using errcode = '22023';
  end if;
  v_version := split_part(cur.version, '.', 1) || '.' || (coalesce(nullif(split_part(cur.version, '.', 2), ''), '0')::int + 1);
  insert into public.referral_rule_versions (version, pct, months, release_days, published_by, published_at)
  values (v_version, p_pct, p_months, p_release_days, auth.uid(), now())
  returning * into nv;
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'publicar', 'referral_rules', nv.version, jsonb_build_object(
    'de', jsonb_build_object('versao', cur.version, 'pct', cur.pct, 'meses', cur.months, 'liberacao_dias', cur.release_days),
    'para', jsonb_build_object('versao', nv.version, 'pct', nv.pct, 'meses', nv.months, 'liberacao_dias', nv.release_days)));
  return nv;
end $$;

/**
 * Financeiro: confirma o recebimento da fatura de uma empresa num mês.
 * Os pedidos entregues "faturado" daquele mês passam a pagos (marca paid_at → contam como receita elegível).
 */
create or replace function public.admin_confirm_invoice(p_company uuid, p_month date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  n int;
  v_total numeric;
begin
  perform private.require_admin('super_admin', 'financeiro');
  with upd as (
    update public.orders set payment_status = 'pago'
    where company_id = p_company and payment_method::text = 'faturado' and status = 'entregue'
      and payment_status = 'autorizado'
      and created_at >= (v_month::timestamp at time zone 'America/Sao_Paulo')
      and created_at < ((v_month + interval '1 month')::timestamp at time zone 'America/Sao_Paulo')
    returning price_total
  )
  select count(*), coalesce(sum(price_total), 0) into n, v_total from upd;
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'confirmar_recebimento', 'invoice', p_company::text,
    jsonb_build_object('mes', v_month, 'pedidos', n, 'total', v_total));
  return n;
end $$;

revoke all on function public.cnpj_available(text) from public, anon;
grant execute on function public.cnpj_available(text) to authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_referrals(date)', 'public.admin_referral_action(uuid, text, text)',
    'public.admin_unblock_referral_code(uuid)', 'public.admin_set_company_free_until(uuid, date)',
    'public.admin_publish_referral_rules(numeric, int, int)', 'public.admin_confirm_invoice(uuid, date)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
