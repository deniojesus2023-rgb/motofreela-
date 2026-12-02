-- Central de notificações 29a–29e: preferências por tipo, avisos que faltavam (Rewards, cupom, Pix,
-- loja, empresa), aprovação de entrega acima do limite e as ações pendentes de cada perfil.
-- Todo aviso novo leva 'title' e 'body' no payload, para o push (Edge Function notify) mostrar o texto.

-- ─── Preferências ───────────────────────────────────────────────────────────
alter table public.profiles add column if not exists notification_prefs jsonb not null default '{}'::jsonb;

create or replace function private.notif_category(p_template text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_template in ('mensagem', 'suporte_resposta') then 'mensagens'
    when p_template in ('rewards_pontos', 'cupom') then 'rewards'
    when p_template in ('pagamento', 'fatura', 'repasse') then 'ganhos'
    when p_template in ('nova_entrega', 'nova_oportunidade_turno') then 'ofertas'
    when p_template in ('avaliacao_loja') then 'avaliacoes'
    when p_template in ('cadastro_aprovado', 'documento_recusado') then 'conta'
    else 'pedidos'
  end;
$$;
grant execute on function private.notif_category(text) to authenticated;

-- O aviso sempre fica no sininho; o push só sai se o tipo estiver ligado (conta nunca desliga).
create or replace function private.on_notification_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value #>> '{}' from private.settings where key = 'functions_url');
  v_cat text := private.notif_category(new.template);
  v_on boolean;
begin
  select coalesce((notification_prefs ->> v_cat)::boolean, true) into v_on
  from public.profiles where id = new.profile_id;
  if v_cat <> 'conta' and v_on is false then
    return null;
  end if;
  if v_url is not null then
    perform net.http_post(url := v_url || '/notify', body := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000);
  end if;
  return null;
end $$;

-- ─── Aprovação de entrega acima do limite (empresa) ─────────────────────────
alter table public.orders add column if not exists approval_status text
  check (approval_status in ('aguardando', 'aprovado', 'recusado', 'expirado'));
alter table public.orders add column if not exists approval_deadline timestamptz;
create index if not exists orders_approval_idx on public.orders (company_id, approval_status)
  where approval_status = 'aguardando';

-- Turno continua bloqueado no limite; entrega passa a pedir aprovação ao administrador.
create or replace function private.check_company_limit(p_company uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.company_members;
  v_spent numeric;
begin
  select * into m from public.company_members where company_id = p_company and profile_id = auth.uid();
  if m.company_id is null then
    raise exception 'Você não faz parte desta empresa' using errcode = '42501';
  end if;
  if m.role = 'admin' or m.monthly_limit is null then return; end if;
  v_spent := private.company_month_spend(p_company, auth.uid());
  if v_spent + p_amount > m.monthly_limit then
    if coalesce(current_setting('mf.limit_ctx', true), '') = 'shift' then
      raise exception 'Limite mensal da empresa atingido: usado % de %', private.brl(v_spent), private.brl(m.monthly_limit) using errcode = 'P0001';
    end if;
    perform set_config('mf.approval', greatest(m.monthly_limit - v_spent, 0)::text, true);
  end if;
end $$;

create or replace function private.on_company_shift()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.company_id is not null and auth.uid() is not null then
    perform set_config('mf.limit_ctx', 'shift', true);
    perform private.check_company_limit(new.company_id, new.total);
    perform set_config('mf.limit_ctx', '', true);
  end if;
  return new;
end $$;

create or replace function private.on_order_approval_mark()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.company_id is not null and coalesce(current_setting('mf.approval', true), '') <> '' then
    new.approval_status := 'aguardando';
    new.approval_deadline := now() + interval '30 minutes';
  end if;
  return new;
end $$;
drop trigger if exists orders_approval_mark on public.orders;
create trigger orders_approval_mark before insert on public.orders
  for each row execute function private.on_order_approval_mark();

create or replace function private.on_order_approval_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_who text;
  v_left numeric := nullif(current_setting('mf.approval', true), '')::numeric;
begin
  if new.approval_status is distinct from 'aguardando' then return null; end if;
  perform set_config('mf.approval', '', true);
  select split_part(full_name, ' ', 1) into v_who from public.profiles where id = new.customer_id;
  perform private.notify(m.profile_id, 'aprovacao_empresa', jsonb_build_object(
    'order_id', new.id, 'code', new.code, 'quem', coalesce(v_who, 'Um colaborador'), 'valor', new.price_total,
    'restante', coalesce(v_left, 0), 'prazo', new.approval_deadline,
    'title', coalesce(v_who, 'Um colaborador') || ' pediu uma entrega acima do limite',
    'body', new.code || ' · ' || private.brl(new.price_total) || ' · limite restante ' || private.brl(coalesce(v_left, 0)),
    'url', '/pedido/' || new.id))
  from public.company_members m
  where m.company_id = new.company_id and m.role = 'admin' and m.profile_id <> new.customer_id;
  return null;
end $$;
drop trigger if exists orders_approval_notify on public.orders;
create trigger orders_approval_notify after insert on public.orders
  for each row execute function private.on_order_approval_notify();

-- Pedido aguardando aprovação não vai para os motoboys.
create or replace function private.apply_transition(p_order public.orders, p_to public.order_status, p_actor text,
  p_reason text, p_lat double precision, p_lng double precision)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.order_transitions;
  o public.orders := p_order;
begin
  if p_to = 'buscando' and o.status = 'pendente'
     and (select approval_status from public.orders where id = o.id) = 'aguardando' then
    return o;
  end if;
  select * into t from private.order_transitions where from_status = o.status and to_status = p_to;
  if t.from_status is null then
    raise exception 'Transição inválida: % → %', o.status, p_to using errcode = 'P0001';
  end if;
  if not (p_actor = any (t.actors)) then
    raise exception 'Sem permissão para % → %', o.status, p_to using errcode = '42501';
  end if;
  if t.requires_reason and coalesce(trim(p_reason), '') = '' then
    raise exception 'Motivo obrigatório' using errcode = 'P0001';
  end if;
  if p_to = 'entregue' and p_actor = 'motoboy'
     and not exists (select 1 from public.order_secrets where order_id = o.id and verified_at is not null) then
    raise exception 'Código de segurança não validado' using errcode = 'P0001';
  end if;

  update public.orders set
    status = p_to,
    picked_up_at = case when p_to = 'coletado' then now() else picked_up_at end,
    delivered_at = case when p_to = 'entregue' then now() else delivered_at end,
    cancel_reason = case when p_to = 'cancelada' then p_reason else cancel_reason end,
    cancelled_by = case when p_to = 'cancelada' then auth.uid() else cancelled_by end,
    expired_offers = case when p_to = 'buscando' and o.status = 'sem_profissionais' then 0 else expired_offers end
  where id = o.id
  returning * into o;

  if p_to = 'entregue' and o.payment_method = 'dinheiro' then
    update public.orders set payment_status = 'pago' where id = o.id returning * into o;
  elsif p_to = 'cancelada' and o.payment_status in ('pago', 'autorizado') then
    update public.orders set payment_status = 'estornado' where id = o.id returning * into o;
  end if;

  insert into public.order_events (order_id, status, actor_id, actor_kind, note, lat, lng)
  values (o.id, p_to, auth.uid(), p_actor, p_reason, p_lat, p_lng);

  if p_to = 'entregue' and o.courier_id is not null then
    insert into public.wallet_entries (courier_id, kind, amount, description, order_id)
    values (o.courier_id, 'ganho', o.courier_amount, 'Entrega ' || o.code, o.id);
    perform set_config('mf.trusted', 'on', true);
    update public.couriers set deliveries_count = deliveries_count + 1 where profile_id = o.courier_id;
  end if;
  return o;
end $$;

update private.order_transitions set actors = array_append(actors, 'sistema')
where from_status = 'pendente' and to_status = 'cancelada' and not ('sistema' = any (actors));

/** Administrador da empresa aprova ou recusa a entrega acima do limite. */
create or replace function public.company_decide_order(p_order uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or not exists (select 1 from public.company_members
      where company_id = o.company_id and profile_id = auth.uid() and role = 'admin') then
    raise exception 'Só o administrador da empresa pode decidir' using errcode = '42501';
  end if;
  if o.approval_status is distinct from 'aguardando' or o.status <> 'pendente' then
    raise exception 'Este pedido já foi decidido' using errcode = 'P0001';
  end if;
  if o.approval_deadline < now() then
    raise exception 'O prazo para decidir acabou' using errcode = 'P0001';
  end if;
  perform set_config('mf.trusted', 'on', true);
  if p_approve then
    update public.orders set approval_status = 'aprovado' where id = o.id returning * into o;
    if o.scheduled_for is null or o.scheduled_for <= now() + interval '10 minutes' then
      o := private.apply_transition(o, 'buscando', 'sistema', null, null, null);
    end if;
  else
    update public.orders set approval_status = 'recusado' where id = o.id returning * into o;
    o := private.apply_transition(o, 'cancelada', 'sistema', 'Recusado pela empresa', null, null);
  end if;
  perform private.notify(o.customer_id, 'aprovacao_resultado', jsonb_build_object(
    'code', o.code, 'aprovado', p_approve,
    'title', case when p_approve then 'Entrega aprovada pela empresa' else 'A empresa recusou a entrega' end,
    'body', o.code || case when p_approve then ' · já estamos chamando um motoboy.' else ' · fale com o administrador da empresa.' end,
    'url', '/pedido/' || o.id));
  return jsonb_build_object('status', o.status, 'approval_status', o.approval_status);
end $$;
revoke all on function public.company_decide_order(uuid, boolean) from public, anon;
grant execute on function public.company_decide_order(uuid, boolean) to authenticated;

/** Prazo de aprovação vencido: o pedido é cancelado (pg_cron, a cada minuto). */
create or replace function public.expire_company_approvals()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  n int := 0;
begin
  perform set_config('mf.trusted', 'on', true);
  for o in select * from public.orders where approval_status = 'aguardando' and status = 'pendente'
      and approval_deadline < now() for update skip locked loop
    update public.orders set approval_status = 'expirado' where id = o.id returning * into o;
    perform private.apply_transition(o, 'cancelada', 'sistema', 'Aprovação da empresa não respondida', null, null);
    perform private.notify(o.customer_id, 'aprovacao_resultado', jsonb_build_object('code', o.code, 'aprovado', false,
      'title', 'A aprovação não foi respondida', 'body', o.code || ' · o pedido foi cancelado sem cobrança.', 'url', '/pedido/' || o.id));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.expire_company_approvals() from public, anon, authenticated;
select cron.schedule('mf-expire-approvals', '* * * * *', 'select public.expire_company_approvals()');

-- ─── Turno da empresa aguardando o profissional ─────────────────────────────
create or replace function private.on_company_shift_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pro text;
  v_when text;
begin
  if new.company_id is null or new.status <> 'aguardando' then return null; end if;
  select full_name into v_pro from public.profiles where id = new.courier_id;
  v_when := to_char(new.date, 'DD/MM') || ', ' || to_char(new.start_time, 'HH24"h"') || '–' || to_char(new.end_time, 'HH24"h"');
  perform private.notify(m.profile_id, 'turno_aguardando', jsonb_build_object(
    'shift_id', new.id, 'quem', coalesce(v_pro, 'o profissional'), 'quando', v_when, 'prazo', new.respond_by,
    'title', 'Turno aguardando ' || coalesce(v_pro, 'o profissional'),
    'body', v_when || ' · responde em até ' || greatest(1, round(extract(epoch from (new.respond_by - now())) / 60)) || ' min',
    'url', '/turno/' || new.id))
  from public.company_members m where m.company_id = new.company_id and m.role = 'admin';
  return null;
end $$;
drop trigger if exists shifts_company_notify on public.shifts;
create trigger shifts_company_notify after insert on public.shifts
  for each row execute function private.on_company_shift_notify();

-- ─── Resumo do dia, recorrente de amanhã e fatura do mês (18h de Brasília) ──
create or replace function public.company_daily_notices()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_prev timestamp := date_trunc('month', (now() at time zone 'America/Sao_Paulo') - interval '1 month');
  v_month text;
begin
  for r in select o.company_id, count(*) as qtd from public.orders o
      where o.company_id is not null and o.status = 'entregue'
        and (o.delivered_at at time zone 'America/Sao_Paulo')::date = v_today group by o.company_id loop
    perform private.notify(m.profile_id, 'entregas_resumo', jsonb_build_object('qtd', r.qtd,
      'title', r.qtd || case when r.qtd = 1 then ' entrega concluída' else ' entregas concluídas' end,
      'body', 'Todas com comprovante. Ver resumo do dia.', 'url', '/(tabs)/atividade'))
    from public.company_members m where m.company_id = r.company_id and m.role = 'admin';
    n := n + 1;
  end loop;

  for r in select o.id, o.code, o.customer_id, o.scheduled_for, b.street, o.notes from public.orders o
      join public.addresses b on b.id = o.dropoff_address_id
      where o.parent_order_id is not null and o.status = 'pendente'
        and (o.scheduled_for at time zone 'America/Sao_Paulo')::date = v_today + 1 loop
    perform private.notify(r.customer_id, 'recorrente_amanha', jsonb_build_object('code', r.code,
      'title', 'Recorrente amanhã às ' || to_char(r.scheduled_for at time zone 'America/Sao_Paulo', 'HH24"h"MI'),
      'body', r.street || coalesce(' · ' || left(r.notes, 60), ''), 'url', '/pedido/' || r.id));
    n := n + 1;
  end loop;

  if extract(day from v_today) = 1 then
    v_month := (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from v_prev)::int];
    for r in select c.id, coalesce((select sum(o.price_total) from public.orders o where o.company_id = c.id
          and o.status = 'entregue' and (o.delivered_at at time zone 'America/Sao_Paulo') >= v_prev
          and (o.delivered_at at time zone 'America/Sao_Paulo') < v_prev + interval '1 month'), 0)
        + coalesce((select sum(s.total) from public.shifts s where s.company_id = c.id and s.status = 'concluido'
          and s.date >= v_prev::date and s.date < (v_prev + interval '1 month')::date), 0) as total
        from public.companies c loop
      continue when r.total <= 0;
      perform private.notify(m.profile_id, 'fatura', jsonb_build_object('valor', r.total, 'mes', v_month,
        'title', 'Fatura de ' || v_month || ' · ' || private.brl(r.total),
        'body', 'Vence em 10/' || to_char(v_today, 'MM') || '. Pix ou boleto.', 'url', '/(tabs)/perfil'))
      from public.company_members m where m.company_id = r.id and m.role = 'admin';
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;
revoke all on function public.company_daily_notices() from public, anon, authenticated;
select cron.schedule('mf-company-daily', '0 21 * * *', 'select public.company_daily_notices()');

-- ─── Rewards: pontos recebidos e cupom liberado ─────────────────────────────
create or replace function private.on_reward_points_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'recebido' and new.amount > 0 then
    perform private.notify(new.profile_id, 'rewards_pontos', jsonb_build_object('pontos', new.amount,
      'descricao', new.description, 'title', '+' || new.amount || ' pts no Rewards', 'body', new.description,
      'url', '/rewards'));
  end if;
  return null;
end $$;
drop trigger if exists reward_ledger_notify on public.reward_ledger;
create trigger reward_ledger_notify after insert on public.reward_ledger
  for each row execute function private.on_reward_points_notify();

create or replace function private.on_coupon_grant_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.reward_coupons;
begin
  select * into c from public.reward_coupons where id = new.coupon_id;
  perform private.notify(new.profile_id, 'cupom', jsonb_build_object('code', c.code,
    'title', 'Cupom liberado',
    'body', coalesce(c.description, 'Cupom ' || c.code) || coalesce('. Válido até ' || to_char(c.ends_at at time zone 'America/Sao_Paulo', 'DD/MM'), '') || '.',
    'url', '/rewards/beneficios'));
  return null;
end $$;
drop trigger if exists reward_coupon_grants_notify on public.reward_coupon_grants;
create trigger reward_coupon_grants_notify after insert on public.reward_coupon_grants
  for each row execute function private.on_coupon_grant_notify();

-- ─── Parceiro: Pix do saque caiu ────────────────────────────────────────────
create or replace function private.on_payout_paid_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pago' and old.status is distinct from 'pago' then
    perform private.notify(new.courier_id, 'pagamento', jsonb_build_object('valor', new.amount - new.fee,
      'title', 'Pix recebido · ' || private.brl(new.amount - new.fee), 'body', 'Seu saque já está na sua conta.',
      'url', '/(tabs)/ganhos'));
  end if;
  return null;
end $$;
drop trigger if exists payouts_paid_notify on public.payouts;
create trigger payouts_paid_notify after update of status on public.payouts
  for each row execute function private.on_payout_paid_notify();

-- ─── Loja: pedido novo (com dados para aceitar da lista), retirada, avaliação, esgotado ──
create or replace function private.food_new_order_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_items text;
  v_who text;
begin
  select string_agg((i ->> 'qty') || '× ' || (i ->> 'name'), ' · ') into v_items from jsonb_array_elements(new.items) i;
  select split_part(full_name, ' ', 1) || coalesce(' ' || left(split_part(full_name, ' ', 2), 1) || '.', '') into v_who
  from public.profiles where id = new.customer_id;
  perform private.notify(m.profile_id, 'food_novo_pedido', jsonb_build_object(
    'order_id', new.id, 'code', new.code, 'itens', v_items, 'cliente', coalesce(v_who, 'Cliente'),
    'pagamento', new.payment_method, 'pago', new.payment_status = 'pago', 'total', new.total, 'prazo', new.accept_deadline,
    'title', 'Novo pedido ' || new.code,
    'body', 'Aceite em até ' || greatest(1, round(extract(epoch from new.accept_deadline - now()) / 60)) || ' min.',
    'url', '/pedidos/'))
  from public.restaurant_members m where m.restaurant_id = new.restaurant_id;
  return null;
end $$;

create or replace function private.on_food_pickup_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.food_orders;
  v_courier text;
begin
  if new.status <> 'a_caminho_retirada' then return null; end if;
  select f2.* into f from public.food_orders f2 join public.orders o on o.food_order_id = f2.id where o.id = new.order_id;
  if f.id is null then return null; end if;
  select full_name into v_courier from public.profiles p join public.orders o on o.courier_id = p.id where o.id = new.order_id;
  perform private.notify(m.profile_id, 'motoboy_retirada', jsonb_build_object('code', f.code, 'motoboy', coalesce(v_courier, 'O motoboy'),
    'title', 'Motoboy a caminho para retirar',
    'body', coalesce(v_courier, 'O motoboy') || ' · pedido ' || f.code || case when f.status = 'pronto' then ' está pronto.' else ' está pronto?' end,
    'url', '/pedidos/'))
  from public.restaurant_members m where m.restaurant_id = f.restaurant_id;
  return null;
end $$;
drop trigger if exists order_events_food_pickup on public.order_events;
create trigger order_events_food_pickup after insert on public.order_events
  for each row execute function private.on_food_pickup_notify();

create or replace function private.on_review_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify(m.profile_id, 'avaliacao_loja', jsonb_build_object('estrelas', new.stars, 'comentario', new.comment,
    'title', 'Nova avaliação ' || repeat('★', new.stars),
    'body', coalesce('“' || nullif(trim(new.comment), '') || '”', 'Sem comentário.'), 'url', '/avaliacoes/'))
  from public.restaurant_members m where m.restaurant_id = new.restaurant_id;
  return null;
end $$;
drop trigger if exists restaurant_reviews_notify on public.restaurant_reviews;
create trigger restaurant_reviews_notify after insert on public.restaurant_reviews
  for each row execute function private.on_review_notify();

create or replace function private.on_item_soldout_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_available and not new.is_available then
    perform private.notify(m.profile_id, 'produto_esgotado', jsonb_build_object('item_id', new.id, 'item', new.name,
      'title', 'Produto esgotado', 'body', new.name || ' ficou indisponível no cardápio. Reativar?', 'url', '/cardapio/'))
    from public.restaurant_members m where m.restaurant_id = new.restaurant_id;
  end if;
  return null;
end $$;
drop trigger if exists menu_items_soldout_notify on public.menu_items;
create trigger menu_items_soldout_notify after update of is_available on public.menu_items
  for each row execute function private.on_item_soldout_notify();

-- ─── O que precisa de resposta agora (topo da central) ──────────────────────
create or replace function public.my_pending_actions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by x ->> 'deadline'), '[]'::jsonb) from (
    -- Parceiro: ofertas abertas.
    select jsonb_build_object('kind', 'oferta', 'id', f.id, 'ref_id', o.id, 'code', o.code, 'deadline', f.expires_at,
      'started', f.created_at, 'valor', f.amount, 'km', o.distance_km,
      'retirada', coalesce(rs.name, a.street || ', ' || a.number), 'destino', b.street || ', ' || b.number) x
    from public.order_offers f
    join public.orders o on o.id = f.order_id
    join public.addresses a on a.id = o.pickup_address_id
    join public.addresses b on b.id = o.dropoff_address_id
    left join public.food_orders fo on fo.id = o.food_order_id
    left join public.restaurants rs on rs.id = fo.restaurant_id
    where f.courier_id = auth.uid() and f.response is null and f.expires_at > now() and o.status = 'buscando'
    union all
    -- Loja: pedidos novos esperando aceite.
    select jsonb_build_object('kind', 'pedido_loja', 'id', f.id, 'ref_id', f.id, 'code', f.code, 'deadline', f.accept_deadline,
      'started', f.created_at, 'valor', f.total, 'pagamento', f.payment_method, 'pago', f.payment_status = 'pago',
      'itens', (select string_agg((i ->> 'qty') || '× ' || (i ->> 'name'), ' · ') from jsonb_array_elements(f.items) i),
      'cliente', (select split_part(full_name, ' ', 1) || coalesce(' ' || left(split_part(full_name, ' ', 2), 1) || '.', '')
                  from public.profiles where id = f.customer_id),
      'restaurant_id', f.restaurant_id)
    from public.food_orders f
    where f.status = 'novo' and f.accept_deadline > now() and private.is_restaurant_member(f.restaurant_id)
    union all
    -- Empresa: entregas acima do limite.
    select jsonb_build_object('kind', 'aprovacao', 'id', o.id, 'ref_id', o.id, 'code', o.code, 'deadline', o.approval_deadline,
      'started', o.created_at, 'valor', o.price_total,
      'quem', (select split_part(full_name, ' ', 1) from public.profiles where id = o.customer_id),
      -- O gasto do mês já inclui este pedido; o restante é o que havia antes dele.
      'restante', greatest(0, coalesce(cm.monthly_limit, 0) - (private.company_month_spend(o.company_id, o.customer_id) - o.price_total)))
    from public.orders o
    join public.company_members me on me.company_id = o.company_id and me.profile_id = auth.uid() and me.role = 'admin'
    left join public.company_members cm on cm.company_id = o.company_id and cm.profile_id = o.customer_id
    where o.approval_status = 'aguardando' and o.status = 'pendente' and o.approval_deadline > now()
  ) q;
$$;
revoke all on function public.my_pending_actions() from public, anon;
grant execute on function public.my_pending_actions() to authenticated;

-- Situação atual dos pedidos citados nas notificações (anel da etapa, "Acompanhar").
create or replace function public.notification_refs(p_orders uuid[], p_shifts uuid[] default '{}')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'orders', coalesce((select jsonb_object_agg(o.id, jsonb_build_object('status', o.status, 'code', o.code,
        'courier', (select split_part(full_name, ' ', 1) from public.profiles where id = o.courier_id),
        'approval_status', o.approval_status, 'duration_min', o.duration_min))
      from public.orders o where o.id = any (p_orders) and private.can_see_order(o.id)), '{}'::jsonb),
    'shifts', coalesce((select jsonb_object_agg(s.id, jsonb_build_object('status', s.status, 'respond_by', s.respond_by,
        'created_at', s.created_at))
      from public.shifts s where s.id = any (p_shifts) and private.can_see_shift(s.id)), '{}'::jsonb));
$$;
revoke all on function public.notification_refs(uuid[], uuid[]) from public, anon;
grant execute on function public.notification_refs(uuid[], uuid[]) to authenticated;

-- Marcar várias de uma vez (grupo de mensagens).
create or replace function public.mark_notifications_read_ids(p_ids uuid[])
returns int
language sql
security definer
set search_path = ''
as $$
  with u as (update public.notifications set read_at = now()
    where profile_id = auth.uid() and id = any (p_ids) and read_at is null returning 1)
  select count(*)::int from u;
$$;
revoke all on function public.mark_notifications_read_ids(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read_ids(uuid[]) to authenticated;
