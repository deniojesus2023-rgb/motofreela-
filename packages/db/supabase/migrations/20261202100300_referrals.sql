-- MotoFreela Indica: códigos, regras versionadas, indicações, comissões e rotina diária.
-- Regras (espelhadas em packages/core/src/referral.ts):
--   comissão = pct × receita elegível (orders.platform_amount − processing_fee, entregue e paga);
--   período de N meses a partir da 1ª receita elegível; período gratuito não conta;
--   lançamento do mês liberado release_days dias depois do fim do mês; estorno = ajuste no mês seguinte.

alter table public.companies add column free_until timestamptz;

create table public.referral_codes (
  courier_id uuid primary key references public.couriers (profile_id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z]{2,10}-[2-9A-HJKMNP-Z]{3}$'),
  active boolean not null default true,
  blocked_reason text,
  created_at timestamptz not null default now()
);

create table public.referral_rule_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  pct numeric(5, 4) not null check (pct > 0 and pct <= 1),
  months smallint not null check (months between 1 and 60),
  release_days smallint not null check (release_days between 0 and 90),
  starts_on text not null default 'first_revenue' check (starts_on = 'first_revenue'),
  published_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz not null default now()
);
insert into public.referral_rule_versions (version, pct, months, release_days, published_at)
values ('1.0', 0.20, 12, 7, '2026-12-01T00:00:00-03:00');

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies (id) on delete cascade,
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  code text not null,
  rule_version_id uuid not null references public.referral_rule_versions (id),
  status text not null default 'ativa' check (status in
    ('aguardando_cadastro', 'em_analise', 'periodo_gratuito', 'ativa', 'encerrada', 'recusada')),
  flagged_reason text,
  first_revenue_at timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index referrals_courier_idx on public.referrals (courier_id, created_at desc);
create trigger referrals_touch before update on public.referrals
  for each row execute function private.touch_updated_at();

create table public.referral_commissions (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.referrals (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  kind text not null default 'comissao' check (kind in ('comissao', 'ajuste')),
  eligible_revenue numeric(12, 2) not null default 0,
  amount numeric(12, 2) not null default 0,
  status text not null default 'pendente' check (status in ('pendente', 'liberada', 'cancelada')),
  release_at timestamptz not null,
  released_at timestamptz,
  order_ids uuid[] not null default '{}',
  wallet_entry_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (referral_id, month, kind)
);
create index referral_commissions_release_idx on public.referral_commissions (release_at) where status = 'pendente';
create trigger referral_commissions_touch before update on public.referral_commissions
  for each row execute function private.touch_updated_at();

alter table public.wallet_entries
  add column referral_commission_id uuid references public.referral_commissions (id) on delete set null;
create index wallet_entries_referral_idx on public.wallet_entries (referral_commission_id) where referral_commission_id is not null;
alter table public.referral_commissions
  add constraint referral_commissions_wallet_fk foreign key (wallet_entry_id) references public.wallet_entries (id) on delete set null;
-- Comissão liberada é positiva; ajuste de estorno é negativo.
alter table public.wallet_entries drop constraint wallet_sign;
alter table public.wallet_entries add constraint wallet_sign check (
  (kind = 'ganho' and amount > 0) or (kind in ('taxa', 'saque') and amount < 0) or kind in ('ajuste', 'indicacao')
);

-- ─── RLS: o parceiro vê só as próprias indicações; a empresa não vê nada do indicador ──
alter table public.referral_codes enable row level security;
alter table public.referral_rule_versions enable row level security;
alter table public.referrals enable row level security;
alter table public.referral_commissions enable row level security;

create policy referral_codes_read on public.referral_codes for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.is_admin()));
create policy referral_rules_read on public.referral_rule_versions for select to authenticated using (true);
create policy referrals_read on public.referrals for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.is_admin()));
create policy referral_commissions_read on public.referral_commissions for select to authenticated
  using ((select private.is_admin()) or exists (
    select 1 from public.referrals r where r.id = referral_id and r.courier_id = (select auth.uid())));
-- Os pedidos de cada lançamento ficam só para o admin (o parceiro vê a receita agregada do mês).
revoke select on public.referral_commissions from authenticated, anon;
grant select (id, referral_id, month, kind, eligible_revenue, amount, status, release_at, released_at, created_at)
  on public.referral_commissions to authenticated;

-- ─── Código do parceiro ─────────────────────────────────────────────────────
/** Código NOME-XXX do parceiro logado (cria no primeiro acesso). Só para aprovados. */
create or replace function public.my_referral_code()
returns public.referral_codes
language plpgsql
security definer
set search_path = ''
as $$
declare
  rc public.referral_codes;
  v_first text;
  v_alpha text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text;
begin
  select * into rc from public.referral_codes where courier_id = auth.uid();
  if rc.courier_id is not null then return rc; end if;
  if not exists (select 1 from public.couriers where profile_id = auth.uid() and status = 'aprovado') then
    raise exception 'O MotoFreela Indica é para parceiros aprovados' using errcode = '42501';
  end if;
  select left(coalesce(nullif(upper(regexp_replace(translate(split_part(trim(full_name), ' ', 1),
           'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'),
           '[^A-Za-z]', '', 'g')), ''), 'PARCEIRO'), 10)
  into v_first from public.profiles where id = auth.uid();
  if char_length(v_first) < 2 then v_first := 'PARCEIRO'; end if;
  loop
    v_code := v_first || '-' || (select string_agg(substr(v_alpha, 1 + floor(random() * 31)::int, 1), '')
                                 from generate_series(1, 3));
    begin
      insert into public.referral_codes (courier_id, code) values (auth.uid(), v_code) returning * into rc;
      return rc;
    exception when unique_violation then
      if exists (select 1 from public.referral_codes where courier_id = auth.uid()) then
        select * into rc from public.referral_codes where courier_id = auth.uid();
        return rc;
      end if;
    end;
  end loop;
end $$;

/** Quem indicou (para a tela de cadastro da empresa): primeiro nome + inicial. Nada mais. */
create or replace function public.referral_code_owner(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('code', rc.code,
    'name', split_part(p.full_name, ' ', 1) || coalesce(' ' || left(nullif(split_part(p.full_name, ' ', 2), ''), 1) || '.', ''))
  from public.referral_codes rc join public.profiles p on p.id = rc.courier_id
  where rc.code = upper(trim(p_code)) and rc.active;
$$;

-- ─── Cadastro da empresa com código de indicação ────────────────────────────
drop function if exists public.create_company(text, text, text, text, text, text, double precision, double precision, numeric);

create or replace function public.create_company(
  p_cnpj text,
  p_legal_name text,
  p_trade_name text,
  p_street text,
  p_number text,
  p_district text,
  p_lat double precision default null,
  p_lng double precision default null,
  p_monthly_limit numeric default null,
  p_referral_code text default null
)
returns public.companies
language plpgsql
security definer
set search_path = ''
as $$
declare
  d text := regexp_replace(p_cnpj, '\D', '', 'g');
  c public.companies;
  v_city uuid;
  v_addr uuid;
  rc public.referral_codes;
  v_status text;
  v_flag text;
  me public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if not public.is_valid_cnpj(d) then
    raise exception 'CNPJ inválido' using errcode = '22023';
  end if;
  if exists (select 1 from public.companies where cnpj = d) then
    raise exception 'Esta empresa já está cadastrada. Peça um convite ao administrador dela.' using errcode = '23505';
  end if;
  select * into me from public.profiles where id = auth.uid();

  -- Indicação: valida antes de criar a empresa (o código pode ser removido e o cadastro refeito).
  if nullif(trim(p_referral_code), '') is not null then
    select * into rc from public.referral_codes where code = upper(trim(p_referral_code));
    if rc.courier_id is null or not rc.active then
      raise exception 'Código de indicação inválido. Confira ou remova o código.' using errcode = '22023';
    end if;
    -- O parceiro não indica a própria empresa nem uma em que é sócio ou colaborador.
    if rc.courier_id = auth.uid()
       or exists (select 1 from public.profiles pc where pc.id = rc.courier_id
                  and ((pc.phone is not null and pc.phone = me.phone) or (pc.cpf_index is not null and pc.cpf_index = me.cpf_index))) then
      raise exception 'Este código não pode ser usado para esta empresa. Remova o código para continuar.' using errcode = '22023';
    end if;
  end if;

  select coalesce(me.city_id, (select id from public.cities where active order by created_at limit 1)) into v_city;
  insert into public.companies (cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by)
  values (d, trim(p_legal_name), trim(p_trade_name), v_city, p_monthly_limit, auth.uid())
  returning * into c;
  insert into public.addresses (company_id, label, street, number, district, city_id, lat, lng, is_favorite)
  values (c.id, trim(p_trade_name), trim(p_street), coalesce(nullif(trim(p_number), ''), 's/n'), trim(p_district), v_city,
    coalesce(p_lat, (select center_lat from public.cities where id = v_city)),
    coalesce(p_lng, (select center_lng from public.cities where id = v_city)), true)
  returning id into v_addr;
  update public.companies set main_address_id = v_addr where id = c.id returning * into c;

  if rc.courier_id is not null then
    -- Responsável já ligado a outra empresa ou endereço repetido: indicação vai para análise.
    if exists (select 1 from public.company_members m where m.profile_id = auth.uid() and m.company_id <> c.id)
       or exists (select 1 from public.companies o join public.addresses a on a.id = o.main_address_id
                  where o.id <> c.id and lower(trim(a.street)) = lower(trim(p_street))
                    and lower(coalesce(nullif(trim(a.number), ''), 's/n')) = lower(coalesce(nullif(trim(p_number), ''), 's/n'))
                    and lower(trim(a.district)) = lower(trim(p_district))) then
      v_status := 'em_analise';
      v_flag := 'contato_ou_endereco_repetido';
    else
      v_status := case when c.free_until > now() then 'periodo_gratuito' else 'ativa' end;
    end if;
    insert into public.referrals (company_id, courier_id, code, rule_version_id, status, flagged_reason)
    values (c.id, rc.courier_id, rc.code,
      (select id from public.referral_rule_versions where published_at <= now() order by published_at desc limit 1),
      v_status, v_flag);
  end if;

  perform set_config('mf.trusted', 'on', true);
  update public.profiles set role = 'empresa_membro' where id = auth.uid() and role = 'cliente';
  return c;
end $$;

-- ─── Rotina diária ──────────────────────────────────────────────────────────
/**
 * Recalcula receita elegível, cria/atualiza os lançamentos pendentes (comissão do mês e ajustes de estorno),
 * atualiza o período e o status, e libera para a carteira o que venceu. Idempotente.
 */
create or replace function private.referral_recalc()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  m record;
  v_first timestamptz;
  v_end timestamptz;
  n int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('referral_recalc'));
  for r in
    select rf.*, rv.pct, rv.months, rv.release_days, co.free_until, co.trade_name
    from public.referrals rf
    join public.referral_rule_versions rv on rv.id = rf.rule_version_id
    join public.companies co on co.id = rf.company_id
    where rf.status in ('em_analise', 'periodo_gratuito', 'ativa', 'encerrada')
  loop
    select min(o.paid_at) into v_first from public.orders o
    where o.company_id = r.company_id and o.status = 'entregue' and o.recurrence_rule is null
      and o.paid_at is not null and o.paid_at >= r.created_at
      and (r.free_until is null or o.paid_at >= r.free_until)
      and o.platform_amount - o.processing_fee > 0;

    if v_first is null then
      update public.referrals set status = case
          when status = 'em_analise' then 'em_analise'
          when r.free_until > now() then 'periodo_gratuito' else 'ativa' end
      where id = r.id and status is distinct from (case
          when status = 'em_analise' then 'em_analise'
          when r.free_until > now() then 'periodo_gratuito' else 'ativa' end);
      continue;
    end if;
    v_end := v_first + make_interval(months => r.months);
    update public.referrals set first_revenue_at = v_first, period_end = v_end,
      status = case when status = 'em_analise' then 'em_analise'
                    when now() >= v_end then 'encerrada' else 'ativa' end
    where id = r.id;

    -- Comissão de cada mês do período.
    for m in
      select date_trunc('month', o.paid_at at time zone 'America/Sao_Paulo')::date as month,
             sum(o.platform_amount - o.processing_fee) as revenue, array_agg(o.id) as ids
      from public.orders o
      where o.company_id = r.company_id and o.status = 'entregue' and o.recurrence_rule is null
        and o.paid_at >= v_first and o.paid_at < v_end and o.platform_amount - o.processing_fee > 0
      group by 1
    loop
      insert into public.referral_commissions (referral_id, month, kind, eligible_revenue, amount, release_at, order_ids)
      values (r.id, m.month, 'comissao', m.revenue, round(m.revenue * r.pct, 2),
              ((m.month + interval '1 month')::timestamp at time zone 'America/Sao_Paulo') + make_interval(days => r.release_days),
              m.ids)
      on conflict (referral_id, month, kind) do update set
        eligible_revenue = excluded.eligible_revenue, amount = excluded.amount, order_ids = excluded.order_ids
      where public.referral_commissions.status = 'pendente';
    end loop;

    -- Estornos de pedidos já contados: ajuste negativo no mês seguinte ao estorno.
    for m in
      select (date_trunc('month', o.refunded_at at time zone 'America/Sao_Paulo') + interval '1 month')::date as month,
             -sum(o.platform_amount - o.processing_fee) as revenue,
             -sum(round((o.platform_amount - o.processing_fee) * r.pct, 2)) as amount, array_agg(o.id) as ids
      from public.orders o
      where o.company_id = r.company_id and o.recurrence_rule is null and o.refunded_at is not null
        and o.paid_at >= v_first and o.paid_at < v_end and o.platform_amount - o.processing_fee > 0
      group by 1
    loop
      insert into public.referral_commissions (referral_id, month, kind, eligible_revenue, amount, release_at, order_ids)
      values (r.id, m.month, 'ajuste', m.revenue, m.amount,
              ((m.month + interval '1 month')::timestamp at time zone 'America/Sao_Paulo') + make_interval(days => r.release_days),
              m.ids)
      on conflict (referral_id, month, kind) do update set
        eligible_revenue = excluded.eligible_revenue, amount = excluded.amount, order_ids = excluded.order_ids
      where public.referral_commissions.status = 'pendente';
    end loop;
    n := n + 1;
  end loop;

  -- Liberação: só de indicações aprovadas (em análise e recusadas ficam retidas).
  with due as (
    select k.id, k.amount, k.kind, rf.courier_id, co.trade_name
    from public.referral_commissions k
    join public.referrals rf on rf.id = k.referral_id
    join public.companies co on co.id = rf.company_id
    where k.status = 'pendente' and k.release_at <= now() and rf.status in ('ativa', 'encerrada')
    for update of k
  ), w as (
    insert into public.wallet_entries (courier_id, kind, amount, description, referral_commission_id)
    select courier_id, 'indicacao', amount,
      case when kind = 'ajuste' then 'Ajuste de indicação — ' else 'Comissão de indicação — ' end || trade_name, id
    from due where amount <> 0
    returning id, referral_commission_id
  )
  update public.referral_commissions k set status = 'liberada', released_at = now(),
    wallet_entry_id = (select w.id from w where w.referral_commission_id = k.id)
  from due where due.id = k.id;
  return n;
end $$;

revoke all on function private.referral_recalc() from public, anon, authenticated;
revoke all on function public.my_referral_code() from public, anon;
revoke all on function public.referral_code_owner(text) from public;
revoke all on function public.create_company(text, text, text, text, text, text, double precision, double precision, numeric, text) from public, anon;
grant execute on function public.my_referral_code() to authenticated;
grant execute on function public.referral_code_owner(text) to anon, authenticated;
grant execute on function public.create_company(text, text, text, text, text, text, double precision, double precision, numeric, text) to authenticated;

-- Todo dia às 03:15 (Brasília).
select cron.schedule('mf-referral-recalc', '15 6 * * *', 'select private.referral_recalc()');
