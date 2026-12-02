-- Mensagens 28a–28d: conversa com o restaurante, foto anexada, só leitura 24 h após a entrega,
-- lista de conversas do cliente e tempo médio de resposta.

-- ─── Conversa do pedido do Food (cliente ↔ equipe da loja) ──────────────────
alter table public.threads add column food_order_id uuid unique references public.food_orders (id) on delete cascade;
alter table public.threads drop constraint thread_single_target;
alter table public.threads add constraint thread_single_target
  check (num_nonnulls(order_id, shift_id, ticket_id, food_order_id) = 1);

create or replace function private.on_food_order_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.threads (food_order_id) values (new.id) on conflict do nothing;
  return null;
end $$;
drop trigger if exists food_orders_thread on public.food_orders;
create trigger food_orders_thread after insert on public.food_orders
  for each row execute function private.on_food_order_thread();

insert into public.threads (food_order_id)
select f.id from public.food_orders f
where not exists (select 1 from public.threads t where t.food_order_id = f.id);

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
    left join public.food_orders f on f.id = t.food_order_id
    where t.id = p_thread and (
      o.customer_id = auth.uid() or o.courier_id = auth.uid()
      or s.customer_id = auth.uid() or s.courier_id = auth.uid()
      or k.opener_id = auth.uid()
      or f.customer_id = auth.uid()
      or (f.id is not null and private.is_restaurant_member(f.restaurant_id))
      or coalesce(o.company_id, s.company_id) in (select private.my_company_ids())
    )
  );
$$;

-- ─── Só leitura 24 h depois de encerrada (entregue ou cancelada) ────────────
create or replace function private.thread_closed_at(p_thread uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when t.order_id is not null then
      case when o.status = 'entregue' then coalesce(o.delivered_at, o.updated_at)
           when o.status in ('cancelada', 'sem_profissionais') then o.updated_at end
    when t.food_order_id is not null then
      case when f.status = 'entregue' then coalesce(f.delivered_at, f.updated_at)
           when f.status in ('recusado', 'cancelado') then f.updated_at end
  end
  from public.threads t
  left join public.orders o on o.id = t.order_id
  left join public.food_orders f on f.id = t.food_order_id
  where t.id = p_thread;
$$;
revoke all on function private.thread_closed_at(uuid) from public, anon;
grant execute on function private.thread_closed_at(uuid) to authenticated;

create or replace function private.thread_open(p_thread uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
    or coalesce(private.thread_closed_at(p_thread) > now() - interval '24 hours', true);
$$;
revoke all on function private.thread_open(uuid) from public, anon;
grant execute on function private.thread_open(uuid) to authenticated;

-- ─── Foto anexada ───────────────────────────────────────────────────────────
alter table public.messages add column attachment_path text
  check (attachment_path is null or split_part(attachment_path, '/', 1) = thread_id::text);

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.is_thread_participant(thread_id)
    and private.thread_open(thread_id));

alter table public.messages replica identity full;

-- chat: fotos das conversas. Privado: chat/{thread_id}/{arquivo}, só quem participa.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function private.chat_object_thread(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;
grant execute on function private.chat_object_thread(text) to authenticated;

create policy chat_read on storage.objects for select to authenticated
  using (bucket_id = 'chat' and private.is_thread_participant(private.chat_object_thread(name)));
create policy chat_write on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and private.is_thread_participant(private.chat_object_thread(name))
    and private.thread_open(private.chat_object_thread(name)));

-- ─── Ler a conversa ─────────────────────────────────────────────────────────
create or replace function public.mark_thread_read(p_thread uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if not private.is_thread_participant(p_thread) then
    raise exception 'Conversa não encontrada' using errcode = 'P0002';
  end if;
  update public.messages set read_at = now()
  where thread_id = p_thread and sender_id <> auth.uid() and read_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.mark_thread_read(uuid) from public, anon;
grant execute on function public.mark_thread_read(uuid) to authenticated;

-- ─── Tempo médio de resposta (últimos 30 dias) ──────────────────────────────
create or replace function private.reply_minutes(p_restaurant uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select least(60, greatest(1, coalesce(round(avg(extract(epoch from (r.created_at - c.created_at)) / 60)),
    case when p_restaurant is null then 10 else 5 end)))::int
  from public.threads t
  left join public.food_orders f on f.id = t.food_order_id
  left join public.support_tickets k on k.id = t.ticket_id
  cross join lateral (
    select m.created_at from public.messages m
    where m.thread_id = t.id and m.sender_id = coalesce(f.customer_id, k.opener_id)
    order by m.created_at limit 1
  ) c
  cross join lateral (
    select m.created_at from public.messages m
    where m.thread_id = t.id and m.sender_id <> coalesce(f.customer_id, k.opener_id) and m.created_at > c.created_at + interval '2 seconds'
    order by m.created_at limit 1
  ) r
  where t.created_at > now() - interval '30 days'
    and case when p_restaurant is null then t.ticket_id is not null else f.restaurant_id = p_restaurant end;
$$;
revoke all on function private.reply_minutes(uuid) from public, anon;
grant execute on function private.reply_minutes(uuid) to authenticated;

create or replace function public.chat_reply_minutes(p_restaurant uuid default null)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select private.reply_minutes(p_restaurant);
$$;
revoke all on function public.chat_reply_minutes(uuid) from public, anon;
grant execute on function public.chat_reply_minutes(uuid) to authenticated;

-- ─── Lista de conversas do cliente (28a) ────────────────────────────────────
create or replace function public.my_conversations()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with th as (
    select t.id, t.created_at,
      case when t.food_order_id is not null then 'food'
           when t.ticket_id is not null then 'suporte'
           when t.shift_id is not null then 'turno'
           else 'entrega' end as kind,
      coalesce(t.order_id, t.food_order_id, t.ticket_id, t.shift_id) as ref_id,
      o.id as order_id, o.code as order_code, o.status::text as order_status, o.courier_id, o.food_order_id as order_food_id,
      f.id as food_id, f.code as food_code, f.status as food_status, f.restaurant_id, f.items as food_items,
      s.id as shift_id, s.status::text as shift_status, s.courier_id as shift_courier,
      k.id as ticket_id, k.subject, k.status::text as ticket_status, k.order_id as ticket_order
    from public.threads t
    left join public.orders o on o.id = t.order_id
    left join public.food_orders f on f.id = t.food_order_id
    left join public.shifts s on s.id = t.shift_id
    left join public.support_tickets k on k.id = t.ticket_id
    where o.customer_id = auth.uid() or f.customer_id = auth.uid() or s.customer_id = auth.uid()
      or k.opener_id = auth.uid()
  ), rows as (
    select th.*, lm.body as last_body, lm.created_at as last_at, lm.sender_id = auth.uid() as last_mine,
      lm.read_at is not null as last_read, lm.attachment_path is not null as last_photo,
      coalesce(un.n, 0) as unread, private.thread_closed_at(th.id) as closed_at,
      case
        when th.kind = 'food' then th.food_status not in ('entregue', 'recusado', 'cancelado')
        when th.kind = 'entrega' then th.order_status not in ('entregue', 'cancelada', 'sem_profissionais')
        when th.kind = 'turno' then th.shift_status not in ('concluido', 'cancelado', 'recusado')
        else th.ticket_status <> 'resolvido'
      end as active
    from th
    left join lateral (
      select m.body, m.created_at, m.sender_id, m.read_at, m.attachment_path from public.messages m
      where m.thread_id = th.id order by m.created_at desc limit 1
    ) lm on true
    left join lateral (
      select count(*)::int as n from public.messages m
      where m.thread_id = th.id and m.sender_id <> auth.uid() and m.read_at is null
    ) un on true
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'thread_id', r.id,
      'kind', r.kind,
      'ref_id', r.ref_id,
      'title', case r.kind
        when 'food' then rs.name
        when 'suporte' then 'Suporte MotoFreela'
        else coalesce(split_part(cp.full_name, ' ', 1) || coalesce(' ' || left(split_part(cp.full_name, ' ', 2), 1) || '.', ''), 'Motoboy') end,
      'avatar_url', case when r.kind in ('entrega', 'turno') then cp.avatar_url end,
      'logo_path', rs.logo_path,
      'code', coalesce(r.order_code, r.food_code),
      'status', coalesce(r.order_status, r.food_status, r.shift_status, r.ticket_status),
      'subject', r.subject,
      'is_food_delivery', r.order_food_id is not null,
      'items', case when r.kind = 'food' then (
        select string_agg((i ->> 'qty') || '× ' || (i ->> 'name'), ', ') from jsonb_array_elements(r.food_items) i) end,
      'last_body', r.last_body,
      'last_at', r.last_at,
      'last_mine', coalesce(r.last_mine, false),
      'last_read', coalesce(r.last_read, false),
      'last_photo', coalesce(r.last_photo, false),
      'unread', r.unread,
      'active', r.active,
      'read_only', r.closed_at is not null and r.closed_at <= now() - interval '24 hours',
      'sort_at', coalesce(r.last_at, r.created_at)
    ) order by r.active desc, coalesce(r.last_at, r.created_at) desc), '[]'::jsonb)
  from rows r
  left join public.restaurants rs on rs.id = r.restaurant_id
  left join public.profiles cp on cp.id = coalesce(r.courier_id, r.shift_courier)
  -- Mostra conversas com mensagens e as de pedidos ativos com alguém do outro lado.
  where r.last_at is not null
    or (r.active and (r.kind in ('food', 'suporte') or coalesce(r.courier_id, r.shift_courier) is not null));
$$;
revoke all on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- Não lidas do cliente (ponto vermelho da barra).
create or replace function public.my_unread_messages()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.messages m
  join public.threads t on t.id = m.thread_id
  left join public.orders o on o.id = t.order_id
  left join public.food_orders f on f.id = t.food_order_id
  left join public.shifts s on s.id = t.shift_id
  left join public.support_tickets k on k.id = t.ticket_id
  where m.sender_id <> auth.uid() and m.read_at is null
    and (o.customer_id = auth.uid() or f.customer_id = auth.uid() or s.customer_id = auth.uid() or k.opener_id = auth.uid());
$$;
revoke all on function public.my_unread_messages() from public, anon;
grant execute on function public.my_unread_messages() to authenticated;

-- ─── Lado da loja: conversa de um pedido (painel do restaurante) ────────────
create or replace function public.restaurant_chat(p_food_order uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('thread_id', t.id, 'code', f.code, 'status', f.status,
    'customer', split_part(p.full_name, ' ', 1) || coalesce(' ' || left(split_part(p.full_name, ' ', 2), 1) || '.', ''),
    'customer_id', f.customer_id,
    'read_only', not private.thread_open(t.id))
  from public.food_orders f
  join public.threads t on t.food_order_id = f.id
  join public.profiles p on p.id = f.customer_id
  where f.id = p_food_order and (private.is_restaurant_member(f.restaurant_id) or private.is_admin());
$$;
revoke all on function public.restaurant_chat(uuid) from public, anon;
grant execute on function public.restaurant_chat(uuid) to authenticated;

-- Não lidas por pedido, para o painel do restaurante.
create or replace function public.restaurant_unread(p_restaurant uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(f.id, n.c), '{}'::jsonb)
  from public.food_orders f
  join public.threads t on t.food_order_id = f.id
  cross join lateral (
    select count(*)::int as c from public.messages m
    where m.thread_id = t.id and m.sender_id = f.customer_id and m.read_at is null
  ) n
  where f.restaurant_id = p_restaurant and n.c > 0
    and (private.is_restaurant_member(p_restaurant) or private.is_admin());
$$;
revoke all on function public.restaurant_unread(uuid) from public, anon;
grant execute on function public.restaurant_unread(uuid) to authenticated;

-- ─── Aviso no celular abrindo a conversa certa ──────────────────────────────
create or replace function private.on_message_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.threads;
  o public.orders;
  s public.shifts;
  k public.support_tickets;
  f public.food_orders;
  v_from text;
  v_member uuid;
  v_text text := case when new.attachment_path is not null then '📷 Foto' else left(new.body, 90) end;
begin
  select * into t from public.threads where id = new.thread_id;
  select split_part(full_name, ' ', 1) into v_from from public.profiles where id = new.sender_id;
  if t.order_id is not null then
    select * into o from public.orders where id = t.order_id;
    if new.sender_id <> o.customer_id then
      perform private.notify(o.customer_id, 'mensagem', jsonb_build_object('de', v_from, 'texto', v_text, 'url', '/pedido/chat/' || o.id));
    end if;
    if o.courier_id is not null and new.sender_id <> o.courier_id then
      perform private.notify(o.courier_id, 'mensagem', jsonb_build_object('de', v_from, 'texto', v_text, 'url', '/chat/' || o.id));
    end if;
  elsif t.food_order_id is not null then
    select * into f from public.food_orders where id = t.food_order_id;
    if new.sender_id <> f.customer_id then
      select name into v_from from public.restaurants where id = f.restaurant_id;
      perform private.notify(f.customer_id, 'mensagem', jsonb_build_object('de', v_from, 'texto', v_text, 'url', '/food/chat/' || f.id));
    else
      for v_member in select profile_id from public.restaurant_members where restaurant_id = f.restaurant_id loop
        perform private.notify(v_member, 'mensagem', jsonb_build_object('de', v_from, 'texto', v_text, 'url', '/pedidos?chat=' || f.id));
      end loop;
    end if;
  elsif t.shift_id is not null then
    select * into s from public.shifts where id = t.shift_id;
    if new.sender_id <> s.customer_id then
      perform private.notify(s.customer_id, 'mensagem', jsonb_build_object('de', v_from, 'texto', v_text, 'url', '/turno/chat/' || s.id));
    end if;
    if new.sender_id <> s.courier_id then
      perform private.notify(s.courier_id, 'mensagem', jsonb_build_object('de', v_from, 'texto', v_text, 'url', '/turno/chat/' || s.id));
    end if;
  elsif t.ticket_id is not null then
    select * into k from public.support_tickets where id = t.ticket_id;
    if new.sender_id <> k.opener_id then
      perform private.notify(k.opener_id, 'suporte_resposta', jsonb_build_object('assunto', k.subject, 'texto', v_text, 'url', '/suporte/' || k.id));
    end if;
  end if;
  return null;
end $$;
