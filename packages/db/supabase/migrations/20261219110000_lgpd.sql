-- LGPD: exclusão mais completa, cópia dos dados para o titular e prazos de guarda (dez/2026).

-- 1) Excluir conta: além do que já era apagado, some o que não precisa ficar guardado.
--    Fica só o necessário por obrigação legal/fiscal (pedidos, pagamentos, documentos do motoboy),
--    ligado a um perfil sem nome, telefone, CPF ou e-mail.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if exists (select 1 from public.orders where (customer_id = me or courier_id = me)
             and status not in ('entregue', 'cancelada', 'sem_profissionais')) then
    raise exception 'Você tem uma entrega em andamento. Conclua ou cancele antes de excluir a conta.' using errcode = 'P0001';
  end if;
  perform set_config('mf.trusted', 'on', true);
  update public.profiles set full_name = 'Conta excluída', phone = null, cpf_encrypted = null, cpf_index = null,
    cpf_masked = null, avatar_url = null, contact_email = null, notification_prefs = '{}'::jsonb, deleted_at = now()
  where id = me;
  update public.couriers set online = false, bio = null, last_lat = null, last_lng = null where profile_id = me;
  delete from public.push_tokens where profile_id = me;
  delete from public.pix_keys where courier_id = me and not exists (select 1 from public.payouts where pix_key_id = pix_keys.id);
  delete from public.recipients where owner_profile_id = me;
  delete from public.company_members where profile_id = me;
  -- Novos:
  delete from public.notifications where profile_id = me;
  delete from public.courier_vehicles where courier_id = me;
  delete from public.courier_equipment where courier_id = me;
  delete from public.courier_availability where courier_id = me and shift_id is null;
  update public.courier_public_pages set status = 'pausada', display_name = 'Conta excluída' where courier_id = me;
  update public.referral_codes set active = false where courier_id = me;
  update public.customer_referral_codes set active = false where profile_id = me;
  -- Endereços salvos que nunca foram usados em pedido/turno saem; os usados ficam no histórico do pedido.
  delete from public.addresses a where a.owner_profile_id = me
    and not exists (select 1 from public.orders o where o.pickup_address_id = a.id or o.dropoff_address_id = a.id)
    and not exists (select 1 from public.food_orders f where f.dropoff_address_id = a.id)
    and not exists (select 1 from public.shifts s where s.address_id = a.id)
    and not exists (select 1 from public.companies c where c.main_address_id = a.id)
    and not exists (select 1 from public.recipients r where r.address_id = a.id)
    and not exists (select 1 from public.restaurants r where r.address_id = a.id);
  update public.addresses set label = null, notes = null where owner_profile_id = me;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 2) Direito de acesso e portabilidade (art. 18): cópia dos dados da própria pessoa, em JSON.
create or replace function public.my_data_export()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'gerado_em', now(),
    'perfil', (select jsonb_build_object('nome', p.full_name, 'telefone', p.phone, 'cpf', p.cpf_masked,
        'email', p.contact_email, 'papel', p.role, 'criado_em', p.created_at) from public.profiles p where p.id = me),
    'enderecos', coalesce((select jsonb_agg(jsonb_build_object('nome', a.label, 'rua', a.street, 'numero', a.number,
        'bairro', a.district, 'complemento', a.complement)) from public.addresses a where a.owner_profile_id = me), '[]'),
    'entregas', coalesce((select jsonb_agg(jsonb_build_object('codigo', o.code, 'status', o.status, 'valor', o.price_total,
        'pagamento', o.payment_method, 'destinatario', o.recipient_name, 'criado_em', o.created_at) order by o.created_at)
      from public.orders o where o.customer_id = me or o.courier_id = me), '[]'),
    'pedidos_food', coalesce((select jsonb_agg(jsonb_build_object('codigo', f.code, 'status', f.status, 'total', f.total,
        'itens', f.items, 'criado_em', f.created_at) order by f.created_at)
      from public.food_orders f where f.customer_id = me), '[]'),
    'mensagens_enviadas', coalesce((select jsonb_agg(jsonb_build_object('texto', m.body, 'em', m.created_at) order by m.created_at)
      from public.messages m where m.sender_id = me), '[]'),
    'avaliacoes_feitas', coalesce((select jsonb_agg(jsonb_build_object('estrelas', r.stars, 'comentario', r.comment, 'em', r.created_at))
      from public.ratings r where r.from_profile = me), '[]'),
    'carteira', coalesce((select jsonb_agg(jsonb_build_object('tipo', w.kind, 'valor', w.amount, 'descricao', w.description,
        'em', w.created_at) order by w.created_at) from public.wallet_entries w where w.courier_id = me), '[]'),
    'saques', coalesce((select jsonb_agg(jsonb_build_object('valor', s.amount, 'status', s.status, 'em', s.requested_at))
      from public.payouts s where s.courier_id = me), '[]'),
    'documentos_enviados', coalesce((select jsonb_agg(jsonb_build_object('tipo', d.kind, 'status', d.status, 'em', d.created_at))
      from public.courier_documents d where d.courier_id = me), '[]'),
    'termos_aceitos', coalesce((select jsonb_agg(jsonb_build_object('documento', l.document, 'versao', l.version, 'em', l.accepted_at))
      from public.legal_acceptances l where l.profile_id = me), '[]')
  );
end $$;
revoke all on function public.my_data_export() from public, anon;
grant execute on function public.my_data_export() to authenticated;

-- 3) Prazos de guarda: o que não precisa mais é apagado ou desidentificado todo dia.
--    · Avisos com mais de 180 dias · códigos de login vencidos
--    · Posição GPS registrada nas etapas da entrega: some depois de 90 dias
--    · Telefone do destinatário (terceiro) some 180 dias depois da entrega encerrada
--    · Última posição de motoboy parado há 30 dias · visitas da página pública com mais de 13 meses
create or replace function private.lgpd_retention()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n_notif int; n_otp int; n_gps int; n_phone int; n_pos int; n_visits int;
begin
  perform set_config('mf.trusted', 'on', true);
  delete from public.notifications where created_at < now() - interval '180 days';
  get diagnostics n_notif = row_count;
  delete from private.otp_codes where expires_at < now() - interval '1 day';
  get diagnostics n_otp = row_count;
  update public.order_events set lat = null, lng = null
  where created_at < now() - interval '90 days' and (lat is not null or lng is not null);
  get diagnostics n_gps = row_count;
  update public.orders set recipient_phone = null
  where recipient_phone is not null and status in ('entregue', 'cancelada', 'sem_profissionais')
    and coalesce(delivered_at, updated_at, created_at) < now() - interval '180 days';
  get diagnostics n_phone = row_count;
  update public.couriers set last_lat = null, last_lng = null
  where not online and last_lat is not null and coalesce(last_seen_at, updated_at) < now() - interval '30 days';
  get diagnostics n_pos = row_count;
  delete from public.public_page_events where created_at < now() - interval '13 months';
  get diagnostics n_visits = row_count;
  return jsonb_build_object('avisos', n_notif, 'otp', n_otp, 'gps_etapas', n_gps, 'telefones', n_phone,
    'posicoes', n_pos, 'visitas', n_visits);
end $$;
revoke all on function private.lgpd_retention() from public, anon, authenticated;
select cron.schedule('mf-lgpd-retention', '40 3 * * *', 'select private.lgpd_retention()');
