-- MotoFreela · notificações no app (sininho) e push na web.
-- Avisos para cliente e parceiro nas etapas do pedido, respostas de turno e mensagens.
-- Cada linha nova em notifications aciona a Edge Function notify (push nativo e web).

-- Chaves do Web Push (VAPID) ficam no Vault; só a Edge Function (service role) lê.
create or replace function public.push_vapid_keys()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'mf_vapid' limit 1;
$$;
revoke all on function public.push_vapid_keys() from public, anon, authenticated;
grant execute on function public.push_vapid_keys() to service_role;

create or replace function private.notify(p_profile uuid, p_template text, p_payload jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, channel, template, payload, status)
  select p_profile, 'push', p_template, p_payload, 'pendente'
  where p_profile is not null;
$$;
revoke all on function private.notify(uuid, text, jsonb) from public, anon, authenticated;

-- ─── Etapas do pedido ───────────────────────────────────────────────────────
create or replace function private.on_order_event_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_courier text;
  v_url text;
  v_prev public.order_status;
begin
  select * into o from public.orders where id = new.order_id;
  if o.id is null or o.recurrence_rule is not null or coalesce(new.note, '') like 'Pagamento confirmado%' then return null; end if;
  select full_name into v_courier from public.profiles where id = o.courier_id;
  v_url := '/pedido/' || o.id;
  select status into v_prev from public.order_events where order_id = o.id and id <> new.id order by created_at desc limit 1;
  case new.status
    when 'aceita' then
      perform private.notify(o.customer_id, 'pedido_aceito', jsonb_build_object('code', o.code, 'motoboy', split_part(coalesce(v_courier, 'Um motoboy'), ' ', 1), 'url', v_url));
    when 'coletado' then
      perform private.notify(o.customer_id, 'pedido_coletado', jsonb_build_object('code', o.code, 'url', v_url));
    when 'em_transito' then
      perform private.notify(o.customer_id, 'pedido_a_caminho', jsonb_build_object('code', o.code, 'url', v_url));
    when 'entregue' then
      perform private.notify(o.customer_id, 'pedido_entregue', jsonb_build_object('code', o.code, 'url', '/pedido/comprovante?id=' || o.id));
    when 'sem_profissionais' then
      perform private.notify(o.customer_id, 'pedido_sem_profissionais', jsonb_build_object('code', o.code, 'url', v_url));
    when 'buscando' then
      if v_prev = 'pendente' and o.scheduled_for is not null then
        perform private.notify(o.customer_id, 'agendada_buscando', jsonb_build_object('code', o.code, 'url', v_url));
      end if;
    when 'cancelada' then
      if coalesce(new.actor_kind, '') <> 'cliente' then
        perform private.notify(o.customer_id, 'pedido_cancelado', jsonb_build_object('code', o.code, 'motivo', new.note, 'url', v_url));
      end if;
      if coalesce(new.actor_kind, '') <> 'motoboy' and o.courier_id is not null then
        perform private.notify(o.courier_id, 'pedido_cancelado_parceiro', jsonb_build_object('code', o.code, 'motivo', new.note, 'url', '/entrega/' || o.id));
      end if;
    else null;
  end case;
  return null;
end $$;
drop trigger if exists order_events_notify on public.order_events;
create trigger order_events_notify after insert on public.order_events
  for each row execute function private.on_order_event_notify();

-- ─── Resposta do profissional ao turno ──────────────────────────────────────
create or replace function private.on_shift_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_courier text;
begin
  if old.status = 'aguardando' and new.status in ('confirmado', 'recusado') then
    select full_name into v_courier from public.profiles where id = new.courier_id;
    perform private.notify(new.customer_id, case when new.status = 'confirmado' then 'turno_confirmado' else 'turno_recusado' end,
      jsonb_build_object('quem', split_part(coalesce(v_courier, 'O profissional'), ' ', 1), 'data', to_char(new.date, 'DD/MM'),
        'horario', to_char(new.start_time, 'HH24"h"') || '–' || to_char(new.end_time, 'HH24"h"'), 'url', '/turno/' || new.id));
  end if;
  return null;
end $$;
drop trigger if exists shifts_notify on public.shifts;
create trigger shifts_notify after update of status on public.shifts
  for each row execute function private.on_shift_notify();

-- ─── Mensagens (chat do pedido, do turno e do suporte) ──────────────────────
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
  v_from text;
  v_text text := left(new.body, 90);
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
drop trigger if exists messages_notify on public.messages;
create trigger messages_notify after insert on public.messages
  for each row execute function private.on_message_notify();

-- Ler todas de uma vez (sininho).
create or replace function public.mark_notifications_read()
returns int
language sql
security definer
set search_path = ''
as $$
  with u as (update public.notifications set read_at = now() where profile_id = auth.uid() and read_at is null returning 1)
  select count(*)::int from u;
$$;
revoke all on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

-- Chaves VAPID: crie no Vault (não versionar a chave privada):
--   select vault.create_secret('{"public":"…","private":"…","subject":"mailto:…"}', 'mf_vapid');
--   Gere com: npx web-push generate-vapid-keys
