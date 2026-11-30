-- MotoFreela · 0004 · Row Level Security
-- Regra geral: cada um vê só o que é seu; membro de empresa vê o da empresa; motoboy vê ofertas
-- e pedidos atribuídos; admin por papel (claim JWT). Mutações sensíveis só por RPC.
-- `(select auth.uid())` evita reavaliar a função linha a linha.

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Participante de verdade (sem quem só recebeu oferta) — usado no chat.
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
    where t.id = p_thread and (
      o.customer_id = auth.uid() or o.courier_id = auth.uid()
      or s.customer_id = auth.uid() or s.courier_id = auth.uid()
      or coalesce(o.company_id, s.company_id) in (select private.my_company_ids())
    )
  );
$$;
revoke all on function private.is_thread_participant(uuid) from public, anon;
grant execute on function private.is_thread_participant(uuid) to authenticated;

/** O motoboy está em um pedido ativo/turno com o usuário atual (para ver nome, moto e localização). */
create or replace function private.works_with_me(p_courier uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.courier_id = p_courier and o.status in ('aceita', 'a_caminho_retirada', 'coletado', 'em_transito', 'entregue')
      and (o.customer_id = auth.uid() or o.company_id in (select private.my_company_ids()))
  ) or exists (
    select 1 from public.shifts s
    where s.courier_id = p_courier and s.status in ('aguardando', 'confirmado', 'concluido')
      and (s.customer_id = auth.uid() or s.company_id in (select private.my_company_ids()))
  );
$$;

/** O usuário atual é motoboy atribuído/convidado em algo deste cliente (para ver nome e telefone). */
create or replace function private.serves_me(p_customer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.customer_id = p_customer and o.courier_id = auth.uid()
      and o.status in ('aceita', 'a_caminho_retirada', 'coletado', 'em_transito', 'entregue')
  ) or exists (
    select 1 from public.shifts s where s.customer_id = p_customer and s.courier_id = auth.uid()
  ) or exists (
    select 1 from public.order_offers f join public.orders o on o.id = f.order_id
    where o.customer_id = p_customer and f.courier_id = auth.uid() and f.response is null
  );
$$;

/** Colegas de empresa se enxergam (lista de colaboradores). */
create or replace function private.is_coworker(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.company_members m
    where m.profile_id = p_profile and m.company_id in (select private.my_company_ids())
  );
$$;

do $$
declare f text;
begin
  foreach f in array array['private.works_with_me(uuid)', 'private.serves_me(uuid)', 'private.is_coworker(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ─── Cidades e preços ───────────────────────────────────────────────────────
create policy cities_read on public.cities for select to anon, authenticated
  using (active or (select private.is_admin()));
create policy cities_admin on public.cities for all to authenticated
  using ((select private.has_admin_role('operacao'))) with check ((select private.has_admin_role('operacao')));

create policy pricing_read on public.pricing_rules for select to authenticated using (true);
create policy pricing_admin on public.pricing_rules for all to authenticated
  using ((select private.has_admin_role('operacao', 'financeiro')))
  with check ((select private.has_admin_role('operacao', 'financeiro')));

-- ─── Perfis ─────────────────────────────────────────────────────────────────
create policy profiles_read on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select private.is_admin())
  or private.works_with_me(id)
  or private.serves_me(id)
  or private.is_coworker(id)
);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_admin on public.profiles for update to authenticated
  using ((select private.has_admin_role('operacao', 'suporte'))) with check ((select private.has_admin_role('operacao', 'suporte')));

create policy legal_own on public.legal_acceptances for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.is_admin()));
create policy legal_insert on public.legal_acceptances for insert to authenticated
  with check (profile_id = (select auth.uid()));

create policy push_tokens_own on public.push_tokens for all to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

-- ─── Empresas ───────────────────────────────────────────────────────────────
create policy companies_read on public.companies for select to authenticated
  using (id in (select private.my_company_ids()) or created_by = (select auth.uid()) or (select private.is_admin()));
create policy companies_insert on public.companies for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy companies_update on public.companies for update to authenticated
  using ((select private.is_company_admin(id)) or (select private.has_admin_role('operacao')))
  with check ((select private.is_company_admin(id)) or (select private.has_admin_role('operacao')));

create policy members_read on public.company_members for select to authenticated using (
  profile_id = (select auth.uid()) or company_id in (select private.my_company_ids()) or (select private.is_admin())
);
create policy members_manage on public.company_members for all to authenticated
  using ((select private.is_company_admin(company_id)) or (select private.has_admin_role('operacao')))
  with check ((select private.is_company_admin(company_id)) or (select private.has_admin_role('operacao')));

-- Quem cria a empresa vira admin dela.
create or replace function private.company_creator_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.company_members (company_id, profile_id, role, accepted_at)
    values (new.id, new.created_by, 'admin', now())
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger companies_creator after insert on public.companies
  for each row execute function private.company_creator_membership();

-- ─── Endereços e destinatários ──────────────────────────────────────────────
create policy addresses_read on public.addresses for select to authenticated using (private.can_see_address(id));
create policy addresses_write on public.addresses for all to authenticated
  using (owner_profile_id = (select auth.uid()) or company_id in (select private.my_company_ids()))
  with check (owner_profile_id = (select auth.uid()) or company_id in (select private.my_company_ids()));

create policy recipients_rw on public.recipients for all to authenticated
  using (owner_profile_id = (select auth.uid()) or company_id in (select private.my_company_ids()) or (select private.is_admin()))
  with check (owner_profile_id = (select auth.uid()) or company_id in (select private.my_company_ids()));

-- ─── Motoboys ───────────────────────────────────────────────────────────────
create policy couriers_read on public.couriers for select to authenticated using (
  profile_id = (select auth.uid()) or (select private.is_admin()) or private.works_with_me(profile_id)
);
create policy couriers_update_own on public.couriers for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy couriers_admin on public.couriers for update to authenticated
  using ((select private.has_admin_role('operacao'))) with check ((select private.has_admin_role('operacao')));

create policy documents_own on public.courier_documents for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.has_admin_role('operacao', 'suporte')));
create policy documents_insert on public.courier_documents for insert to authenticated
  with check (courier_id = (select auth.uid()));
create policy documents_admin on public.courier_documents for update to authenticated
  using ((select private.has_admin_role('operacao'))) with check ((select private.has_admin_role('operacao')));

create policy vehicles_read on public.courier_vehicles for select to authenticated using (
  courier_id = (select auth.uid()) or (select private.is_admin()) or private.works_with_me(courier_id)
);
create policy vehicles_write on public.courier_vehicles for all to authenticated
  using (courier_id = (select auth.uid())) with check (courier_id = (select auth.uid()));

-- Equipamento, preços e disponibilidade aparecem no catálogo / perfil profissional.
create policy equipment_read on public.courier_equipment for select to authenticated using (true);
create policy equipment_write on public.courier_equipment for all to authenticated
  using (courier_id = (select auth.uid())) with check (courier_id = (select auth.uid()));

create policy courier_pricing_read on public.courier_pricing for select to authenticated using (true);
create policy courier_pricing_write on public.courier_pricing for all to authenticated
  using (courier_id = (select auth.uid())) with check (courier_id = (select auth.uid()));

create policy availability_read on public.courier_availability for select to authenticated using (true);
create policy availability_write on public.courier_availability for all to authenticated
  using (courier_id = (select auth.uid()) and shift_id is null)
  with check (courier_id = (select auth.uid()) and shift_id is null);

create policy pix_read on public.pix_keys for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.has_admin_role('financeiro')));
create policy pix_delete on public.pix_keys for delete to authenticated
  using (courier_id = (select auth.uid()));
create policy pix_admin on public.pix_keys for update to authenticated
  using ((select private.has_admin_role('financeiro'))) with check ((select private.has_admin_role('financeiro')));

-- ─── Pedidos ────────────────────────────────────────────────────────────────
-- Sem insert/update direto para cliente e motoboy: criação e status via RPC.
create policy orders_read on public.orders for select to authenticated using (
  customer_id = (select auth.uid())
  or courier_id = (select auth.uid())
  or company_id in (select private.my_company_ids())
  or (select private.is_admin())
  or exists (select 1 from public.order_offers f where f.order_id = orders.id and f.courier_id = (select auth.uid()))
);
create policy orders_admin on public.orders for update to authenticated
  using ((select private.has_admin_role('operacao', 'suporte'))) with check ((select private.has_admin_role('operacao', 'suporte')));

-- order_secrets: RLS ligada e nenhuma policy → inacessível pela API.

create policy order_events_read on public.order_events for select to authenticated using (private.can_see_order(order_id));

create policy offers_read on public.order_offers for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.is_admin()));

create policy shifts_read on public.shifts for select to authenticated using (
  customer_id = (select auth.uid()) or courier_id = (select auth.uid())
  or company_id in (select private.my_company_ids()) or (select private.is_admin())
);
create policy shifts_admin on public.shifts for update to authenticated
  using ((select private.has_admin_role('operacao', 'suporte'))) with check ((select private.has_admin_role('operacao', 'suporte')));

create policy pod_read on public.proof_of_delivery for select to authenticated using (private.can_see_order(order_id));
create policy pod_insert on public.proof_of_delivery for insert to authenticated with check (
  exists (select 1 from public.orders o where o.id = order_id and o.courier_id = (select auth.uid()) and o.status = 'em_transito')
);

-- ─── Avaliações e denúncias ─────────────────────────────────────────────────
create policy ratings_read on public.ratings for select to authenticated using (
  from_profile = (select auth.uid()) or to_profile = (select auth.uid()) or (select private.is_admin())
  or exists (select 1 from public.couriers c where c.profile_id = ratings.to_profile and c.status = 'aprovado')
);
create policy ratings_insert on public.ratings for insert to authenticated with check (from_profile = (select auth.uid()));
create policy ratings_admin on public.ratings for delete to authenticated using ((select private.has_admin_role('suporte')));

create policy reports_own on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.has_admin_role('suporte', 'operacao')));
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy reports_admin on public.reports for update to authenticated
  using ((select private.has_admin_role('suporte', 'operacao'))) with check ((select private.has_admin_role('suporte', 'operacao')));

-- ─── Mensagens ──────────────────────────────────────────────────────────────
create policy threads_read on public.threads for select to authenticated using (private.is_thread_participant(id));
create policy messages_read on public.messages for select to authenticated using (private.is_thread_participant(thread_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.is_thread_participant(thread_id));
create policy messages_mark_read on public.messages for update to authenticated
  using (private.is_thread_participant(thread_id) and sender_id <> (select auth.uid()))
  with check (private.is_thread_participant(thread_id));

-- ─── Carteira e repasses ────────────────────────────────────────────────────
create policy wallet_read on public.wallet_entries for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.has_admin_role('financeiro')));
create policy wallet_admin on public.wallet_entries for insert to authenticated
  with check ((select private.has_admin_role('financeiro')) and kind = 'ajuste');

create policy payouts_read on public.payouts for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.has_admin_role('financeiro')));
create policy payouts_admin on public.payouts for update to authenticated
  using ((select private.has_admin_role('financeiro'))) with check ((select private.has_admin_role('financeiro')));

-- ─── Notificações, suporte e auditoria ──────────────────────────────────────
create policy notifications_own on public.notifications for select to authenticated
  using (profile_id = (select auth.uid()) or (select private.has_admin_role('suporte')));
create policy notifications_mark_read on public.notifications for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

create policy tickets_own on public.support_tickets for select to authenticated
  using (opener_id = (select auth.uid()) or (select private.has_admin_role('suporte', 'operacao')));
create policy tickets_insert on public.support_tickets for insert to authenticated
  with check (opener_id = (select auth.uid()) and assignee_id is null and status = 'aberto');
create policy tickets_admin on public.support_tickets for update to authenticated
  using ((select private.has_admin_role('suporte', 'operacao'))) with check ((select private.has_admin_role('suporte', 'operacao')));

create policy audit_read on public.admin_audit for select to authenticated using ((select private.has_admin_role('super_admin')));

-- ─── Catálogo público de motoboys (só campos públicos) ──────────────────────
create or replace function public.courier_catalog(p_city uuid, p_lat double precision default null, p_lng double precision default null)
returns table (
  courier_id uuid,
  full_name text,
  avatar_url text,
  bio text,
  years_exp smallint,
  rating_avg numeric,
  rating_count integer,
  deliveries_count integer,
  show_rate smallint,
  online boolean,
  distance_km double precision,
  shift_price numeric,
  shift_hours smallint,
  extra_hour numeric,
  fuel_rule public.fuel_rule,
  vehicle_model text,
  equipment text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.profile_id, p.full_name, p.avatar_url, c.bio, c.years_exp, c.rating_avg, c.rating_count,
    c.deliveries_count, c.show_rate, c.online,
    case when p_lat is null or c.last_lat is null then null
      else round(public.haversine_km(p_lat, p_lng, c.last_lat, c.last_lng)::numeric, 1)::double precision end,
    cp.shift_price, cp.shift_hours, cp.extra_hour, cp.fuel_rule,
    (select v.model from public.courier_vehicles v where v.courier_id = c.profile_id order by v.created_at limit 1),
    coalesce((select array_agg(e.item order by e.item) from public.courier_equipment e where e.courier_id = c.profile_id), '{}')
  from public.couriers c
  join public.profiles p on p.id = c.profile_id
  left join public.courier_pricing cp on cp.courier_id = c.profile_id
  where c.status = 'aprovado' and p.city_id = p_city and p.deleted_at is null and auth.uid() is not null
  order by c.online desc, c.rating_avg desc;
$$;
revoke all on function public.courier_catalog(uuid, double precision, double precision) from public, anon;
grant execute on function public.courier_catalog(uuid, double precision, double precision) to authenticated;
