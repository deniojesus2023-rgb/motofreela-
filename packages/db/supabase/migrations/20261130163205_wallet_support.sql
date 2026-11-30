-- MotoFreela · Etapa 7 · saque via Pix, chamados de suporte com conversa e denúncias.

-- ─── Saque (PaymentProvider mock) ───────────────────────────────────────────
create or replace function private.brl(v numeric)
returns text language sql immutable set search_path = '' as $$
  select 'R$ ' || replace(replace(replace(to_char(v, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.')
$$;
grant execute on function private.brl(numeric) to authenticated;

insert into private.settings (key, value) values ('payout_fee', '1.50'::jsonb), ('payout_min', '10'::jsonb)
on conflict (key) do nothing;

create or replace function public.request_payout(p_amount numeric, p_pix_key uuid default null)
returns public.payouts
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.pix_keys;
  p public.payouts;
  v_balance numeric;
  v_fee numeric := 0;
  v_min numeric := coalesce((select (value #>> '{}')::numeric from private.settings where key = 'payout_min'), 10);
begin
  if not exists (select 1 from public.couriers where profile_id = auth.uid() and status = 'aprovado') then
    raise exception 'Saque disponível só para parceiros aprovados' using errcode = '42501';
  end if;
  p_amount := round(p_amount, 2);
  if p_amount is null or p_amount < v_min then
    raise exception 'O saque mínimo é de %', private.brl(v_min) using errcode = '22023';
  end if;
  select * into k from public.pix_keys
    where courier_id = auth.uid() and (p_pix_key is null or id = p_pix_key)
    order by verified desc, created_at desc limit 1;
  if k.id is null then
    raise exception 'Cadastre uma chave Pix para sacar' using errcode = 'P0001';
  end if;
  -- Saques do parceiro em sequência: um de cada vez.
  perform pg_advisory_xact_lock(hashtext('payout:' || auth.uid()::text));
  if exists (select 1 from public.payouts where courier_id = auth.uid() and status <> 'falhou'
             and (requested_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date) then
    v_fee := coalesce((select (value #>> '{}')::numeric from private.settings where key = 'payout_fee'), 1.50);
  end if;
  select coalesce(sum(amount), 0) into v_balance from public.wallet_entries where courier_id = auth.uid();
  if p_amount + v_fee > v_balance then
    raise exception 'Saldo insuficiente: disponível %', private.brl(greatest(v_balance - v_fee, 0)) using errcode = 'P0001';
  end if;

  -- Mock: confere a chave no DICT e paga na hora. Com PAYMENTS_LIVE, a Edge Function do gateway assume.
  update public.pix_keys set verified = true where id = k.id and not verified;
  insert into public.payouts (courier_id, pix_key_id, amount, fee, status, provider_ref, paid_at)
  values (auth.uid(), k.id, p_amount, v_fee, 'pago', 'mock-' || replace(gen_random_uuid()::text, '-', ''), now())
  returning * into p;
  insert into public.wallet_entries (courier_id, kind, amount, description, payout_id)
  values (auth.uid(), 'saque', -p_amount, 'Saque Pix · ' || k.key_masked, p.id);
  if v_fee > 0 then
    insert into public.wallet_entries (courier_id, kind, amount, description, payout_id)
    values (auth.uid(), 'taxa', -v_fee, 'Taxa de saque (2º saque do dia)', p.id);
  end if;
  insert into public.notifications (profile_id, channel, template, payload, status, sent_at)
  values (auth.uid(), 'whatsapp', 'pagamento', jsonb_build_object('title', 'Pix enviado',
    'body', private.brl(p_amount) || ' para ' || k.key_masked || '. Costuma cair em segundos.'), 'simulada', now());
  return p;
end $$;
revoke all on function public.request_payout(numeric, uuid) from public, anon;
grant execute on function public.request_payout(numeric, uuid) to authenticated;

-- ─── Conversa do chamado ────────────────────────────────────────────────────
alter table public.threads add column ticket_id uuid unique references public.support_tickets (id) on delete cascade;
alter table public.threads drop constraint thread_single_target;
alter table public.threads add constraint thread_single_target check (num_nonnulls(order_id, shift_id, ticket_id) = 1);

create or replace function private.is_thread_participant(p_thread uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.threads t
    left join public.orders o on o.id = t.order_id
    left join public.shifts s on s.id = t.shift_id
    left join public.support_tickets k on k.id = t.ticket_id
    where t.id = p_thread and (
      o.customer_id = auth.uid() or o.courier_id = auth.uid()
      or s.customer_id = auth.uid() or s.courier_id = auth.uid()
      or k.opener_id = auth.uid()
      or coalesce(o.company_id, s.company_id) in (select private.my_company_ids())
    )
  );
$$;

create or replace function public.open_ticket(
  p_category text,
  p_subject text,
  p_message text,
  p_order uuid default null,
  p_shift uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.support_tickets;
  v_thread uuid;
  v_agent uuid;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta' using errcode = '42501';
  end if;
  if coalesce(trim(p_subject), '') = '' or coalesce(trim(p_message), '') = '' then
    raise exception 'Conte o que aconteceu' using errcode = '22023';
  end if;
  if p_order is not null and not private.can_see_order(p_order) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  if p_shift is not null and not private.can_see_shift(p_shift) then
    raise exception 'Turno não encontrado' using errcode = 'P0002';
  end if;
  insert into public.support_tickets (opener_id, order_id, shift_id, category, subject, priority)
  values (auth.uid(), p_order, p_shift, coalesce(nullif(trim(p_category), ''), 'outros'), left(trim(p_subject), 120),
    case when p_category in ('acidente', 'seguranca', 'pagamento') then 'alta'::public.ticket_priority else 'media' end)
  returning * into k;
  insert into public.threads (ticket_id) values (k.id) returning id into v_thread;
  insert into public.messages (thread_id, sender_id, body) values (v_thread, auth.uid(), left(trim(p_message), 2000));
  -- Resposta automática de quem está de plantão no suporte.
  select id into v_agent from public.profiles where admin_role in ('suporte', 'super_admin') and deleted_at is null
    order by admin_role = 'suporte' desc, created_at limit 1;
  if v_agent is not null then
    insert into public.messages (thread_id, sender_id, body)
    values (v_thread, v_agent, 'Olá! Recebemos seu chamado e já vamos responder por aqui. Tempo médio de resposta: 10 minutos.');
  end if;
  return jsonb_build_object('ticket_id', k.id, 'thread_id', v_thread);
end $$;
revoke all on function public.open_ticket(text, text, text, uuid, uuid) from public, anon;
grant execute on function public.open_ticket(text, text, text, uuid, uuid) to authenticated;

-- Quem está do outro lado do chamado (nome do atendente).
create or replace function public.ticket_thread(p_ticket uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('thread_id', t.id, 'subject', k.subject, 'status', k.status, 'created_at', k.created_at)
  from public.support_tickets k join public.threads t on t.ticket_id = k.id
  where k.id = p_ticket and (k.opener_id = auth.uid() or private.is_admin());
$$;
revoke all on function public.ticket_thread(uuid) from public, anon;
grant execute on function public.ticket_thread(uuid) to authenticated;

-- ─── Denúncia: só de quem participou do pedido/turno ────────────────────────
create or replace function private.guard_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_admin() then return new; end if;
  if new.order_id is null or not exists (
    select 1 from public.orders o where o.id = new.order_id
      and ((o.customer_id = auth.uid() and o.courier_id = new.target_profile_id)
        or (o.courier_id = auth.uid() and o.customer_id = new.target_profile_id))
  ) then
    raise exception 'Denúncia precisa estar ligada a um pedido seu com essa pessoa' using errcode = '42501';
  end if;
  new.status := 'aberta';
  return new;
end $$;
drop trigger if exists reports_guard on public.reports;
create trigger reports_guard before insert on public.reports for each row execute function private.guard_report();

alter publication supabase_realtime add table public.support_tickets;
