-- MotoFreela · Etapa 9 · funções do painel admin (todas exigem papel de admin; ações ficam em admin_audit).

create or replace function private.require_admin(variadic roles public.admin_role[])
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_admin_role(variadic roles) then
    raise exception 'Sem permissão para esta área do painel' using errcode = '42501';
  end if;
end $$;

-- ─── Visão geral ────────────────────────────────────────────────────────────
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform private.require_admin('operacao', 'financeiro', 'suporte');
  return jsonb_build_object(
    'entregas_hoje', (select count(*) from public.orders where recurrence_rule is null and status <> 'pendente'
      and (created_at at time zone 'America/Sao_Paulo')::date = v_today),
    'concluidas_hoje', (select count(*) from public.orders where status = 'entregue' and (delivered_at at time zone 'America/Sao_Paulo')::date = v_today),
    'em_andamento', (select count(*) from public.orders where status in ('buscando', 'aceita', 'a_caminho_retirada', 'coletado', 'em_transito')),
    'sem_profissionais', (select count(*) from public.orders where status = 'sem_profissionais'),
    'online', (select count(*) from public.couriers where online and status = 'aprovado'),
    'aprovados', (select count(*) from public.couriers where status = 'aprovado'),
    'fila_aprovacao', (select count(*) from public.couriers where status = 'em_analise'),
    'docs_pendentes', (select count(*) from public.couriers where status = 'aprovado' and docs_pending),
    'chamados_abertos', (select count(*) from public.support_tickets where status <> 'resolvido'),
    'denuncias_abertas', (select count(*) from public.reports where status in ('aberta', 'em_analise')),
    'gmv_mes', coalesce((select sum(price_total) from public.orders where status = 'entregue'
      and delivered_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'), 0)
      + coalesce((select sum(total) from public.shifts where status = 'concluido'
      and updated_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'), 0),
    'receita_mes', coalesce((select sum(platform_amount) from public.orders where status = 'entregue'
      and delivered_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'), 0)
      + coalesce((select sum(fees) from public.shifts where status = 'concluido'
      and updated_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'), 0),
    'serie', (select jsonb_agg(jsonb_build_object('dia', d, 'pedidos', coalesce(x.n, 0), 'gmv', coalesce(x.gmv, 0), 'receita', coalesce(x.rec, 0)) order by d)
      from generate_series(v_today - 13, v_today, interval '1 day') d
      left join (select (delivered_at at time zone 'America/Sao_Paulo')::date dia, count(*) n, sum(price_total) gmv, sum(platform_amount) rec
                 from public.orders where status = 'entregue' and delivered_at > now() - interval '15 days' group by 1) x on x.dia = d::date),
    'por_status', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.orders
      where created_at > now() - interval '30 days' and recurrence_rule is null group by status) s)
  );
end $$;

-- ─── Mapa ao vivo ───────────────────────────────────────────────────────────
create or replace function public.admin_live()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'suporte');
  return jsonb_build_object(
    'couriers', coalesce((select jsonb_agg(jsonb_build_object('id', c.profile_id, 'name', p.full_name, 'lat', c.last_lat, 'lng', c.last_lng,
        'seen', c.last_seen_at, 'busy', not private.courier_is_free(c.profile_id), 'rating', c.rating_avg))
      from public.couriers c join public.profiles p on p.id = c.profile_id
      where c.online and c.status = 'aprovado' and c.last_lat is not null), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'status', o.status, 'total', o.price_total,
        'created_at', o.created_at, 'courier', pc.full_name, 'customer', coalesce(co.trade_name, pu.full_name),
        'pickup', jsonb_build_object('lat', a.lat, 'lng', a.lng, 'label', a.street || ', ' || a.number),
        'dropoff', jsonb_build_object('lat', b.lat, 'lng', b.lng, 'label', b.street || ', ' || b.number)) order by o.created_at desc)
      from public.orders o
      join public.addresses a on a.id = o.pickup_address_id join public.addresses b on b.id = o.dropoff_address_id
      join public.profiles pu on pu.id = o.customer_id left join public.companies co on co.id = o.company_id
      left join public.profiles pc on pc.id = o.courier_id
      where o.status in ('buscando', 'aceita', 'a_caminho_retirada', 'coletado', 'em_transito', 'sem_profissionais')), '[]'::jsonb)
  );
end $$;

-- ─── Motoboys ───────────────────────────────────────────────────────────────
create or replace function public.admin_couriers(p_filter text default 'fila', p_q text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'suporte');
  return coalesce((select jsonb_agg(x order by x ->> 'ordem', x ->> 'nome') from (
    select jsonb_build_object('id', c.profile_id, 'nome', p.full_name, 'telefone', p.phone, 'status', c.status,
      'docs_pending', c.docs_pending, 'online', c.online, 'rating', c.rating_avg, 'entregas', c.deliveries_count,
      'desde', c.created_at, 'moto', (select v.model || ' · ' || v.plate from public.courier_vehicles v where v.courier_id = c.profile_id limit 1),
      'docs_em_analise', (select count(*) from public.courier_documents d where d.courier_id = c.profile_id and d.status in ('enviado', 'em_analise')),
      'ordem', case c.status when 'em_analise' then '0' when 'pendente' then '2' else '1' end) x
    from public.couriers c join public.profiles p on p.id = c.profile_id
    where p.deleted_at is null
      and (p_q is null or p.full_name ilike '%' || p_q || '%' or p.phone like '%' || regexp_replace(p_q, '\D', '', 'g') || '%')
      and case coalesce(p_filter, 'todos')
        when 'fila' then c.status = 'em_analise' or c.docs_pending
          or exists (select 1 from public.courier_documents d where d.courier_id = c.profile_id and d.status in ('enviado', 'em_analise'))
        when 'aprovados' then c.status = 'aprovado'
        when 'bloqueados' then c.status = 'bloqueado'
        else true end
    limit 200) t), '[]'::jsonb);
end $$;

create or replace function public.admin_courier_detail(p_courier uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'suporte');
  return (select jsonb_build_object(
    'id', c.profile_id, 'nome', p.full_name, 'telefone', p.phone, 'cpf', p.cpf_masked, 'email', p.contact_email,
    'status', c.status, 'docs_pending', c.docs_pending, 'online', c.online, 'rating', c.rating_avg, 'avaliacoes', c.rating_count,
    'entregas', c.deliveries_count, 'comparece', c.show_rate, 'bio', c.bio, 'desde', c.created_at,
    'moto', (select jsonb_build_object('modelo', v.model, 'placa', v.plate, 'cor', v.color, 'ano', v.year) from public.courier_vehicles v where v.courier_id = c.profile_id limit 1),
    'pix', (select jsonb_build_object('tipo', k.type, 'chave', k.key_masked, 'verificada', k.verified) from public.pix_keys k where k.courier_id = c.profile_id order by k.created_at desc limit 1),
    'saldo', coalesce((select sum(amount) from public.wallet_entries where courier_id = c.profile_id), 0),
    'docs', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'tipo', d.kind, 'status', d.status, 'path', d.storage_path,
        'motivo', d.reason, 'validade', d.expires_at, 'enviado', d.created_at) order by d.created_at desc)
      from public.courier_documents d where d.courier_id = c.profile_id), '[]'::jsonb),
    'denuncias', (select count(*) from public.reports r where r.target_profile_id = c.profile_id)
  ) from public.couriers c join public.profiles p on p.id = c.profile_id where c.profile_id = p_courier);
end $$;

create or replace function public.admin_review_document(p_doc uuid, p_approve boolean, p_reason text default null, p_expires date default null)
returns public.courier_documents
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.courier_documents;
begin
  perform private.require_admin('operacao');
  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Informe o motivo da recusa' using errcode = '22023';
  end if;
  update public.courier_documents set status = case when p_approve then 'aprovado' else 'recusado' end::public.document_status,
    reason = case when p_approve then null else trim(p_reason) end, reviewed_at = now(), reviewer_id = auth.uid(),
    expires_at = coalesce(p_expires, expires_at)
  where id = p_doc returning * into d;
  if d.id is null then
    raise exception 'Documento não encontrado' using errcode = 'P0002';
  end if;
  if not p_approve then
    insert into public.notifications (profile_id, channel, template, payload, status, sent_at)
    values (d.courier_id, 'whatsapp', 'documento_recusado', jsonb_build_object('title', 'Documento recusado',
      'body', 'Envie de novo pelo app: ' || trim(p_reason)), 'simulada', now());
  end if;
  return d;
end $$;

create or replace function public.admin_set_courier_status(p_courier uuid, p_status public.courier_status, p_reason text default null)
returns public.couriers
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.couriers;
begin
  perform private.require_admin('operacao');
  if p_status in ('bloqueado', 'pendente') and coalesce(trim(p_reason), '') = '' then
    raise exception 'Informe o motivo' using errcode = '22023';
  end if;
  if p_status = 'aprovado' and exists (
    select 1 from unnest(array['cnh_frente', 'cnh_verso', 'crlv', 'selfie']::public.document_kind[]) k
    where not exists (select 1 from public.courier_documents d where d.courier_id = p_courier and d.kind = k and d.status = 'aprovado')
  ) then
    raise exception 'Aprove os 4 documentos antes de aprovar o cadastro' using errcode = 'P0001';
  end if;
  update public.couriers set status = p_status, verified_at = case when p_status = 'aprovado' then coalesce(verified_at, now()) else verified_at end,
    online = case when p_status = 'aprovado' then online else false end
  where profile_id = p_courier returning * into c;
  if c.profile_id is null then
    raise exception 'Parceiro não encontrado' using errcode = 'P0002';
  end if;
  insert into public.notifications (profile_id, channel, template, payload, status, sent_at)
  values (p_courier, 'whatsapp', 'cadastro_' || p_status, jsonb_build_object('title',
    case p_status when 'aprovado' then 'Cadastro aprovado! Já pode ficar online.' when 'bloqueado' then 'Conta bloqueada'
      when 'pendente' then 'Precisamos de ajustes no cadastro' else 'Cadastro em análise' end, 'body', coalesce(trim(p_reason), '')), 'simulada', now());
  perform private.refresh_docs_pending(p_courier);
  return c;
end $$;

-- ─── Clientes e empresas ────────────────────────────────────────────────────
create or replace function public.admin_customers(p_q text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'suporte', 'financeiro');
  return jsonb_build_object(
    'clientes', coalesce((select jsonb_agg(x order by x ->> 'nome') from (
      select jsonb_build_object('id', p.id, 'nome', p.full_name, 'telefone', p.phone, 'email', p.contact_email, 'desde', p.created_at,
        'excluido', p.deleted_at is not null, 'pedidos', (select count(*) from public.orders o where o.customer_id = p.id and o.recurrence_rule is null),
        'gasto', coalesce((select sum(price_total) from public.orders o where o.customer_id = p.id and o.status = 'entregue'), 0),
        'empresas', (select string_agg(c.trade_name, ', ') from public.company_members m join public.companies c on c.id = m.company_id where m.profile_id = p.id)) x
      from public.profiles p where p.role in ('cliente', 'empresa_membro')
        and (p_q is null or p.full_name ilike '%' || p_q || '%' or p.phone like '%' || regexp_replace(p_q, '\D', '', 'g') || '%')
      limit 200) t), '[]'::jsonb),
    'empresas', coalesce((select jsonb_agg(x order by x ->> 'nome') from (
      select jsonb_build_object('id', c.id, 'nome', c.trade_name, 'razao', c.legal_name, 'cnpj', c.cnpj, 'desde', c.created_at,
        'membros', (select count(*) from public.company_members m where m.company_id = c.id and m.accepted_at is not null),
        'pedidos_mes', (select count(*) from public.orders o where o.company_id = c.id and o.recurrence_rule is null
          and o.created_at >= date_trunc('month', now())),
        'faturar_mes', coalesce((select sum(price_total) from public.orders o where o.company_id = c.id and o.payment_method::text = 'faturado'
          and o.status = 'entregue' and o.delivered_at >= date_trunc('month', now())), 0)
          + coalesce((select sum(total) from public.shifts s where s.company_id = c.id and s.status = 'concluido' and s.updated_at >= date_trunc('month', now())), 0)) x
      from public.companies c where p_q is null or c.trade_name ilike '%' || p_q || '%' or c.cnpj like '%' || regexp_replace(p_q, '\D', '', 'g') || '%'
      limit 200) t), '[]'::jsonb)
  );
end $$;

-- ─── Financeiro ─────────────────────────────────────────────────────────────
create or replace function public.admin_finance(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('financeiro');
  return jsonb_build_object(
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', d::date,
        'pedidos', (select count(*) from public.orders o where o.status = 'entregue' and (o.delivered_at at time zone 'America/Sao_Paulo')::date = d::date),
        'gmv', coalesce((select sum(price_total) from public.orders o where o.status = 'entregue' and (o.delivered_at at time zone 'America/Sao_Paulo')::date = d::date), 0),
        'receita', coalesce((select sum(platform_amount) from public.orders o where o.status = 'entregue' and (o.delivered_at at time zone 'America/Sao_Paulo')::date = d::date), 0)
          + coalesce((select sum(fees) from public.shifts s where s.status = 'concluido' and (s.updated_at at time zone 'America/Sao_Paulo')::date = d::date), 0),
        'ganhos', coalesce((select sum(amount) from public.wallet_entries w where w.kind in ('ganho', 'ajuste') and (w.created_at at time zone 'America/Sao_Paulo')::date = d::date), 0),
        'saques', coalesce((select sum(amount) from public.payouts p where p.status = 'pago' and (p.paid_at at time zone 'America/Sao_Paulo')::date = d::date), 0),
        'taxas_saque', coalesce((select sum(fee) from public.payouts p where p.status = 'pago' and (p.paid_at at time zone 'America/Sao_Paulo')::date = d::date), 0),
        'dinheiro', coalesce((select sum(price_total) from public.orders o where o.status = 'entregue' and o.payment_method = 'dinheiro'
          and (o.delivered_at at time zone 'America/Sao_Paulo')::date = d::date), 0)) order by d desc)
      from generate_series(p_from, p_to, interval '1 day') d), '[]'::jsonb),
    'saldo_parceiros', coalesce((select sum(amount) from public.wallet_entries), 0),
    'saques', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'parceiro', pr.full_name, 'valor', p.amount, 'taxa', p.fee, 'status', p.status,
        'chave', k.key_masked, 'ref', p.provider_ref, 'pedido_em', p.requested_at, 'pago_em', p.paid_at, 'falha', p.failure_reason) order by p.requested_at desc)
      from (select * from public.payouts where (requested_at at time zone 'America/Sao_Paulo')::date between p_from and p_to order by requested_at desc limit 200) p
      join public.profiles pr on pr.id = p.courier_id left join public.pix_keys k on k.id = p.pix_key_id), '[]'::jsonb)
  );
end $$;

-- Saque com falha: estorna para o saldo do parceiro.
create or replace function public.admin_fail_payout(p_payout uuid, p_reason text)
returns public.payouts
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts;
begin
  perform private.require_admin('financeiro');
  update public.payouts set status = 'falhou', failure_reason = coalesce(nullif(trim(p_reason), ''), 'Falha no banco')
  where id = p_payout and status in ('solicitado', 'processando', 'pago') returning * into p;
  if p.id is null then
    raise exception 'Saque não encontrado ou já com falha' using errcode = 'P0002';
  end if;
  insert into public.wallet_entries (courier_id, kind, amount, description, payout_id)
  values (p.courier_id, 'ajuste', p.amount + p.fee, 'Estorno de saque: ' || p.failure_reason, p.id);
  return p;
end $$;

-- ─── Suporte e denúncias ────────────────────────────────────────────────────
create or replace function public.admin_tickets(p_status text default 'abertos')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('suporte', 'operacao');
  return coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'assunto', k.subject, 'categoria', k.category, 'status', k.status,
      'prioridade', k.priority, 'criado', k.created_at, 'atualizado', k.updated_at, 'quem', p.full_name, 'papel', p.role,
      'telefone', p.phone, 'pedido', o.code, 'pedido_id', k.order_id, 'responsavel', a.full_name,
      'thread_id', (select t.id from public.threads t where t.ticket_id = k.id),
      'ultima', (select m.body from public.threads t join public.messages m on m.thread_id = t.id where t.ticket_id = k.id order by m.created_at desc limit 1))
    order by case k.priority when 'alta' then 0 when 'media' then 1 else 2 end, k.created_at desc)
    from public.support_tickets k join public.profiles p on p.id = k.opener_id
    left join public.orders o on o.id = k.order_id left join public.profiles a on a.id = k.assignee_id
    where case p_status when 'abertos' then k.status <> 'resolvido' when 'resolvidos' then k.status = 'resolvido' else true end), '[]'::jsonb);
end $$;

create or replace function public.admin_reports()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('suporte', 'operacao');
  return jsonb_build_object(
    'denuncias', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'motivo', r.reason, 'detalhes', r.details, 'status', r.status,
        'criado', r.created_at, 'quem', pr.full_name, 'contra', pt.full_name, 'contra_id', r.target_profile_id, 'contra_papel', pt.role,
        'pedido', o.code, 'pedido_id', r.order_id) order by (r.status in ('aberta', 'em_analise')) desc, r.created_at desc)
      from public.reports r join public.profiles pr on pr.id = r.reporter_id join public.profiles pt on pt.id = r.target_profile_id
      left join public.orders o on o.id = r.order_id), '[]'::jsonb),
    'avaliacoes', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'estrelas', g.stars, 'comentario', g.comment, 'tags', g.tags,
        'criado', g.created_at, 'de', pf.full_name, 'para', pt.full_name, 'pedido', o.code) order by g.stars, g.created_at desc)
      from (select * from public.ratings order by stars, created_at desc limit 100) g
      join public.profiles pf on pf.id = g.from_profile join public.profiles pt on pt.id = g.to_profile
      left join public.orders o on o.id = g.order_id), '[]'::jsonb)
  );
end $$;

-- ─── Equipe do painel e configurações ───────────────────────────────────────
create or replace function public.admin_team()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'financeiro', 'suporte');
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.full_name, 'email', coalesce(p.contact_email, u.email),
      'papel', p.admin_role, 'desde', p.created_at, 'ultimo_acesso', u.last_sign_in_at) order by p.full_name)
    from public.profiles p left join auth.users u on u.id = p.id where p.role = 'admin' and p.deleted_at is null), '[]'::jsonb);
end $$;

create or replace function public.admin_set_role(p_profile uuid, p_role public.admin_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('super_admin');
  if p_profile = auth.uid() then
    raise exception 'Você não pode mudar o próprio papel' using errcode = 'P0001';
  end if;
  update public.profiles set admin_role = p_role where id = p_profile and role = 'admin';
  if not found then
    raise exception 'Pessoa da equipe não encontrada' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.admin_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin('operacao', 'financeiro', 'suporte');
  return coalesce((select jsonb_object_agg(key, value) from private.settings), '{}'::jsonb);
end $$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
begin
  perform private.require_admin('super_admin');
  if p_key not in ('simulation', 'payout_fee', 'payout_min') then
    raise exception 'Configuração desconhecida' using errcode = '22023';
  end if;
  select value into v_old from private.settings where key = p_key;
  insert into private.settings (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), 'update', 'settings', p_key, jsonb_build_object(p_key, jsonb_build_object('de', v_old, 'para', p_value)));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_overview()', 'public.admin_live()', 'public.admin_couriers(text, text)', 'public.admin_courier_detail(uuid)',
    'public.admin_review_document(uuid, boolean, text, date)', 'public.admin_set_courier_status(uuid, public.courier_status, text)',
    'public.admin_customers(text)', 'public.admin_finance(date, date)', 'public.admin_fail_payout(uuid, text)',
    'public.admin_tickets(text)', 'public.admin_reports()', 'public.admin_team()', 'public.admin_set_role(uuid, public.admin_role)',
    'public.admin_settings()', 'public.admin_set_setting(text, jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
grant execute on function private.require_admin(public.admin_role[]) to authenticated;
