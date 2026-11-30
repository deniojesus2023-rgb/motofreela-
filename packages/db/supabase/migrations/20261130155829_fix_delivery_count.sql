-- MotoFreela · 0015 · correção: concluir entrega pelo parceiro atualizava deliveries_count e era
-- barrado pela proteção de colunas (guard_courier). Encontrado pelo teste de despacho.
-- Também: status de pagamento na entrega (dinheiro) e no cancelamento (estorno).

create or replace function private.apply_transition(
  p_order public.orders,
  p_to public.order_status,
  p_actor text,
  p_reason text,
  p_lat double precision,
  p_lng double precision
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.order_transitions;
  o public.orders := p_order;
begin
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

  -- PaymentProvider (mock): dinheiro é pago na entrega; pagamento já feito é estornado no cancelamento.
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
    -- Contador controlado pelo sistema: a proteção de colunas do parceiro libera esta atualização.
    perform set_config('mf.trusted', 'on', true);
    update public.couriers set deliveries_count = deliveries_count + 1 where profile_id = o.courier_id;
  end if;
  return o;
end $$;
