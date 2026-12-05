-- Campanhas (etapa 2): prêmios e pagamentos automáticos, indicação de motoboy para motoboy.
-- Regras: só contam entregas concluídas com o código do cliente, sem o motoboy ser o cliente;
-- prêmio fica 7 dias em espera (antifraude) e depois cai na carteira (ou vai para entrega, se for brinde);
-- o teto da campanha é o gasto máximo: atingido, a campanha pausa e o admin é avisado.

-- ─── Data de aprovação do motoboy (boas-vindas depende dela) ────────────────
create or replace function private.on_courier_approved()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'aprovado' and old.status is distinct from 'aprovado' and new.verified_at is null then
    new.verified_at := now();
  end if;
  return new;
end $$;
drop trigger if exists couriers_verified_at on public.couriers;
create trigger couriers_verified_at before update of status on public.couriers
  for each row execute function private.on_courier_approved();

-- Já aprovados: data do cadastro (contam como motoboys antigos).
do $$
begin
  perform set_config('mf.trusted', 'on', true);
  update public.couriers c set verified_at = p.created_at
  from public.profiles p where p.id = c.profile_id and c.status = 'aprovado' and c.verified_at is null;
end $$;

-- ─── Indicação de motoboy para motoboy ──────────────────────────────────────
create table public.courier_referrals (
  referred_id uuid primary key references public.couriers (profile_id) on delete cascade,
  referrer_id uuid not null references public.couriers (profile_id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  constraint courier_referrals_not_self check (referred_id <> referrer_id)
);
create index courier_referrals_referrer_idx on public.courier_referrals (referrer_id, created_at desc);
alter table public.courier_referrals enable row level security;
create policy courier_referrals_read on public.courier_referrals for select to authenticated
  using (referred_id = (select auth.uid()) or referrer_id = (select auth.uid()) or private.has_admin_role('operacao'));

/** O motoboy novo informa o código de quem o indicou (antes da 1ª entrega, até 30 dias do cadastro). */
create or replace function public.courier_claim_referral(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  rc public.referral_codes;
  ref public.profiles;
begin
  select p.* into me from public.profiles p join public.couriers c on c.profile_id = p.id where p.id = auth.uid();
  if me.id is null then raise exception 'Só motoboys podem informar indicação' using errcode = '42501'; end if;
  if exists (select 1 from public.courier_referrals where referred_id = me.id) then
    raise exception 'Você já informou quem te indicou' using errcode = 'P0001';
  end if;
  if me.created_at < now() - interval '30 days' then
    raise exception 'A indicação vale só nos primeiros 30 dias do cadastro' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.orders where courier_id = me.id and status = 'entregue') then
    raise exception 'A indicação precisa ser informada antes da primeira entrega' using errcode = 'P0001';
  end if;
  select * into rc from public.referral_codes where code = upper(trim(p_code)) and active;
  if rc.courier_id is null then raise exception 'Código não encontrado' using errcode = 'P0002'; end if;
  if rc.courier_id = me.id then raise exception 'Você não pode usar o próprio código' using errcode = 'P0001'; end if;
  select * into ref from public.profiles where id = rc.courier_id;
  if not exists (select 1 from public.couriers where profile_id = ref.id and status = 'aprovado') then
    raise exception 'Este código não está ativo' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.courier_referrals where referred_id = ref.id and referrer_id = me.id) then
    raise exception 'Indicação cruzada não vale' using errcode = 'P0001';
  end if;
  if me.cpf_index is not null and me.cpf_index = ref.cpf_index then
    raise exception 'Indicação inválida' using errcode = 'P0001';
  end if;
  insert into public.courier_referrals (referred_id, referrer_id, code) values (me.id, ref.id, rc.code);
  perform private.notify(ref.id, 'campanha', jsonb_build_object(
    'title', split_part(coalesce(nullif(me.full_name, ''), 'Um motoboy'), ' ', 1) || ' usou seu código',
    'body', 'Quando ele bater as metas de entregas, vocês dois ganham.', 'url', '/campanhas'));
  return jsonb_build_object('referrer', split_part(coalesce(nullif(ref.full_name, ''), 'Motoboy'), ' ', 1));
end $$;
revoke all on function public.courier_claim_referral(text) from public, anon;
grant execute on function public.courier_claim_referral(text) to authenticated;

-- ─── Prêmios ────────────────────────────────────────────────────────────────
create table public.campaign_rewards (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  tier smallint not null,
  -- Indicação: o outro lado (indicado para o indicador e vice-versa).
  related_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('pix', 'brinde')),
  amount numeric(10, 2) not null check (amount >= 0),
  prize text,
  status text not null default 'aguardando' check (status in
    ('aguardando', 'em_analise', 'pago', 'a_entregar', 'entregue', 'cancelado')),
  release_at timestamptz not null default now() + interval '7 days',
  wallet_entry_id uuid references public.wallet_entries (id) on delete set null,
  note text,
  decided_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index campaign_rewards_once on public.campaign_rewards
  (campaign_id, courier_id, tier, coalesce(related_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index campaign_rewards_courier_idx on public.campaign_rewards (courier_id, created_at desc);
alter table public.campaign_rewards enable row level security;
create policy campaign_rewards_read on public.campaign_rewards for select to authenticated
  using (courier_id = (select auth.uid()) or private.has_admin_role('operacao'));

alter table public.campaigns add column if not exists budget_alerted_at timestamptz;

-- Aumentou o teto: o aviso volta a valer.
create or replace function private.on_campaign_budget()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.budget > old.budget then new.budget_alerted_at := null; end if;
  return new;
end $$;
drop trigger if exists campaigns_budget on public.campaigns;
create trigger campaigns_budget before update of budget on public.campaigns
  for each row execute function private.on_campaign_budget();

/**
 * Entregas que contam para campanha: concluídas com o código do cliente, sem o motoboy ser o
 * cliente (mesma conta ou mesmo telefone). Devolve também a maior fatia de um só cliente.
 */
create or replace function private.campaign_deliveries(p_courier uuid, p_from timestamptz, p_to timestamptz)
returns table (n int, top_share numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with d as (
    select o.customer_id from public.orders o
    join public.order_secrets s on s.order_id = o.id and s.verified_at is not null
    join public.profiles cu on cu.id = o.customer_id
    join public.profiles me on me.id = p_courier
    where o.courier_id = p_courier and o.status = 'entregue'
      and o.delivered_at >= p_from and (p_to is null or o.delivered_at < p_to)
      and o.customer_id <> p_courier
      and (cu.phone is null or me.phone is null or cu.phone <> me.phone)
  )
  select count(*)::int,
    coalesce((select max(g.c)::numeric / nullif(sum(g.c), 0) from (select count(*) c from d group by customer_id) g), 0)
  from d;
$$;

create or replace function private.campaign_spent(p_campaign uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0) from public.campaign_rewards where campaign_id = p_campaign and status <> 'cancelado';
$$;

/** Cria o prêmio respeitando o teto; muitos pedidos de um só cliente ficam "em análise". */
create or replace function private.campaign_award(c public.campaigns, p_courier uuid, p_tier int, p_related uuid,
  p_kind text, p_amount numeric, p_prize text, p_suspicious boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if exists (select 1 from public.campaign_rewards where campaign_id = c.id and courier_id = p_courier and tier = p_tier
      and coalesce(related_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_related, '00000000-0000-0000-0000-000000000000'::uuid)) then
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
  insert into public.campaign_rewards (campaign_id, courier_id, tier, related_id, kind, amount, prize, status)
  values (c.id, p_courier, p_tier, p_related, p_kind, p_amount, p_prize,
    case when p_suspicious then 'em_analise' else 'aguardando' end)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then return false; end if;
  perform private.notify(p_courier, 'campanha', jsonb_build_object('campaign_id', c.id,
    'title', case when p_kind = 'brinde' then 'Meta batida: ' || p_prize
                  else 'Meta batida: R$ ' || replace(to_char(p_amount, 'FM999990.00'), '.', ',') end,
    'body', case when p_suspicious then 'Seu prêmio está em análise. Avisamos quando for liberado.'
                 when p_kind = 'brinde' then 'Em até 7 dias combinamos a entrega do seu prêmio.'
                 else 'O valor cai na sua carteira em 7 dias.' end,
    'url', '/campanhas/' || c.id));
  return true;
end $$;

/** Confere as metas (todas as campanhas ou só as que envolvem este motoboy). */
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
    elsif c.kind = 'desafio' then
      for r in select co.profile_id from public.couriers co join public.profiles p on p.id = co.profile_id
          where co.status = 'aprovado' and (c.city_id is null or p.city_id = c.city_id)
            and (p_courier is null or co.profile_id = p_courier) loop
        select * into d from private.campaign_deliveries(r.profile_id, c.starts_at, c.ends_at);
        if d.n >= (c.config ->> 'deliveries')::int then
          if private.campaign_award(c, r.profile_id, 0, null,
              case when coalesce((c.config ->> 'amount')::numeric, 0) > 0 then 'pix' else 'brinde' end,
              coalesce((c.config ->> 'amount')::numeric, 0), c.config ->> 'prize', d.n >= 10 and d.top_share > 0.5) then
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
        -- Limite de indicações pagas por pessoa (as já premiadas continuam).
        continue when not exists (select 1 from public.campaign_rewards where campaign_id = c.id
            and courier_id = r.referrer_id and related_id = r.referred_id)
          and (select count(distinct related_id) from public.campaign_rewards where campaign_id = c.id
            and courier_id = r.referrer_id and status <> 'cancelado') >= v_max;
        select * into d from private.campaign_deliveries(r.referred_id, r.created_at, r.created_at + v_win);
        i := 0;
        for t in select * from jsonb_array_elements(c.config -> 'tiers') loop
          if d.n >= (t ->> 'deliveries')::int then
            -- Os dois lados juntos: só paga se couber no teto para os dois.
            if private.campaign_spent(c.id) + 2 * (t ->> 'amount')::numeric <= c.budget then
              if private.campaign_award(c, r.referrer_id, i, r.referred_id, 'pix', (t ->> 'amount')::numeric, null,
                  d.n >= 10 and d.top_share > 0.5) then n := n + 1; end if;
              if private.campaign_award(c, r.referred_id, i, r.referrer_id, 'pix', (t ->> 'amount')::numeric, null,
                  d.n >= 10 and d.top_share > 0.5) then n := n + 1; end if;
            else
              -- Não cabe para os dois: dispara o aviso de teto (o valor nunca é gravado).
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

/** Prêmios em espera há 7 dias: Pix cai na carteira; brinde vai para "a entregar". */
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
  for w in select r.*, c.name from public.campaign_rewards r join public.campaigns c on c.id = r.campaign_id
      where r.status = 'aguardando' and r.release_at <= now() for update of r skip locked loop
    if w.kind = 'pix' then
      insert into public.wallet_entries (courier_id, kind, amount, description)
      values (w.courier_id, 'ajuste', w.amount, 'Campanha · ' || w.name) returning id into v_wallet;
      update public.campaign_rewards set status = 'pago', wallet_entry_id = v_wallet, updated_at = now() where id = w.id;
      perform private.notify(w.courier_id, 'pagamento', jsonb_build_object(
        'title', 'Bônus de campanha · R$ ' || replace(to_char(w.amount, 'FM999990.00'), '.', ','),
        'body', w.name || ': já está na sua carteira.', 'url', '/(tabs)/ganhos'));
    else
      update public.campaign_rewards set status = 'a_entregar', updated_at = now() where id = w.id;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.campaign_rewards_release() from public, anon, authenticated;

create or replace function public.campaigns_tick()
returns int
language sql
security definer
set search_path = ''
as $$ select private.campaigns_evaluate(null) + private.campaign_rewards_release(); $$;
revoke all on function public.campaigns_tick() from public, anon, authenticated;
select cron.schedule('mf-campaigns-tick', '*/15 * * * *', 'select public.campaigns_tick()');

-- Entrega concluída: confere na hora as metas do motoboy (e de quem o indicou).
create or replace function private.on_delivery_campaigns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'entregue' and old.status is distinct from 'entregue' and new.courier_id is not null
     and exists (select 1 from public.campaigns where status = 'ativa' and kind in ('boas_vindas', 'desafio', 'indicacao')) then
    perform private.campaigns_evaluate(new.courier_id);
  end if;
  return null;
end $$;
drop trigger if exists orders_campaigns on public.orders;
create trigger orders_campaigns after update of status on public.orders
  for each row execute function private.on_delivery_campaigns();

-- ─── Admin: prêmios da campanha ─────────────────────────────────────────────
create or replace function public.admin_campaign_rewards(p_campaign uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not private.has_admin_role('operacao') then '[]'::jsonb else
    coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'courier', p.full_name, 'phone', p.phone,
        'related', rp.full_name, 'tier', r.tier, 'kind', r.kind, 'amount', r.amount, 'prize', r.prize,
        'status', r.status, 'release_at', r.release_at, 'note', r.note, 'created_at', r.created_at)
      order by r.created_at desc)
    from public.campaign_rewards r join public.profiles p on p.id = r.courier_id
    left join public.profiles rp on rp.id = r.related_id
    where r.campaign_id = p_campaign), '[]'::jsonb) end;
$$;
revoke all on function public.admin_campaign_rewards(uuid) from public, anon;
grant execute on function public.admin_campaign_rewards(uuid) to authenticated;

/** liberar (análise ok), cancelar, entregue (brinde) ou pagar_pix (brinde convertido em Pix). */
create or replace function public.admin_campaign_reward_action(p_id uuid, p_action text, p_note text default null)
returns public.campaign_rewards
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.campaign_rewards;
  v_name text;
  v_wallet uuid;
begin
  if not private.has_admin_role('operacao') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into r from public.campaign_rewards where id = p_id for update;
  if r.id is null then raise exception 'Prêmio não encontrado' using errcode = 'P0002'; end if;
  select name into v_name from public.campaigns where id = r.campaign_id;
  if p_action = 'liberar' and r.status = 'em_analise' then
    update public.campaign_rewards set status = 'aguardando', release_at = least(release_at, now()), note = p_note,
      decided_by = auth.uid(), updated_at = now() where id = r.id returning * into r;
  elsif p_action = 'cancelar' and r.status in ('aguardando', 'em_analise', 'a_entregar') then
    if coalesce(trim(p_note), '') = '' then raise exception 'Informe o motivo' using errcode = '22023'; end if;
    update public.campaign_rewards set status = 'cancelado', note = p_note, decided_by = auth.uid(), updated_at = now()
    where id = r.id returning * into r;
    perform private.notify(r.courier_id, 'campanha', jsonb_build_object('title', 'Prêmio não liberado',
      'body', v_name || ': ' || p_note, 'url', '/campanhas'));
  elsif p_action = 'entregue' and r.kind = 'brinde' and r.status = 'a_entregar' then
    update public.campaign_rewards set status = 'entregue', note = p_note, decided_by = auth.uid(), updated_at = now()
    where id = r.id returning * into r;
  elsif p_action = 'pagar_pix' and r.kind = 'brinde' and r.status = 'a_entregar' then
    insert into public.wallet_entries (courier_id, kind, amount, description)
    values (r.courier_id, 'ajuste', r.amount, 'Campanha · ' || v_name) returning id into v_wallet;
    update public.campaign_rewards set status = 'pago', wallet_entry_id = v_wallet, note = p_note, decided_by = auth.uid(),
      updated_at = now() where id = r.id returning * into r;
    perform private.notify(r.courier_id, 'pagamento', jsonb_build_object(
      'title', 'Prêmio no Pix · R$ ' || replace(to_char(r.amount, 'FM999990.00'), '.', ','),
      'body', v_name || ': já está na sua carteira.', 'url', '/(tabs)/ganhos'));
  else
    raise exception 'Esta ação não vale para este prêmio agora' using errcode = 'P0001';
  end if;
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'premio_' || p_action, 'campanha', r.campaign_id::text, to_jsonb(r));
  return r;
end $$;
revoke all on function public.admin_campaign_reward_action(uuid, text, text) from public, anon;
grant execute on function public.admin_campaign_reward_action(uuid, text, text) to authenticated;

-- Lista do admin com gasto e pendências.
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
        'winners', (select count(distinct courier_id) from public.campaign_rewards where campaign_id = c.id and status <> 'cancelado'),
        'to_deliver', (select count(*) from public.campaign_rewards where campaign_id = c.id and status = 'a_entregar'),
        'in_review', (select count(*) from public.campaign_rewards where campaign_id = c.id and status = 'em_analise'))
      order by (c.status = 'ativa') desc, c.created_at desc)
    from public.campaigns c left join public.cities ci on ci.id = c.city_id), '[]'::jsonb) end;
$$;

-- ─── Parceiro: progresso + prêmios + indicados ──────────────────────────────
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
        when l.kind in ('desafio', 'bonus_entrega') then (select n from private.campaign_deliveries(me.profile_id, l.starts_at, l.ends_at))
        else 0 end,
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
    ) order by l.starts_at desc), '[]'::jsonb)
  from live l, me;
$$;

-- Pode informar indicação? (cadastro recente e sem entrega concluída)
create or replace function public.courier_referral_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'claimed', exists (select 1 from public.courier_referrals where referred_id = auth.uid()),
    'referrer', (select split_part(p.full_name, ' ', 1) from public.courier_referrals cr join public.profiles p on p.id = cr.referrer_id
                 where cr.referred_id = auth.uid()),
    'can_claim', not exists (select 1 from public.courier_referrals where referred_id = auth.uid())
      and exists (select 1 from public.profiles where id = auth.uid() and created_at >= now() - interval '30 days')
      and not exists (select 1 from public.orders where courier_id = auth.uid() and status = 'entregue'));
$$;
revoke all on function public.courier_referral_status() from public, anon;
grant execute on function public.courier_referral_status() to authenticated;
