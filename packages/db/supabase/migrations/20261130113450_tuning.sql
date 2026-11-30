-- MotoFreela · 0007 · índices de FKs e políticas sem sobreposição (recomendações do linter)

create index addresses_city_idx on public.addresses (city_id);
create index companies_city_idx on public.companies (city_id);
create index companies_created_by_idx on public.companies (created_by);
create index companies_main_address_idx on public.companies (main_address_id);
create index courier_documents_reviewer_idx on public.courier_documents (reviewer_id);
create index courier_vehicles_crlv_idx on public.courier_vehicles (crlv_doc_id);
create index order_events_actor_idx on public.order_events (actor_id);
create index orders_cancelled_by_idx on public.orders (cancelled_by);
create index orders_city_idx on public.orders (city_id);
create index orders_parent_idx on public.orders (parent_order_id);
create index orders_pricing_rule_idx on public.orders (pricing_rule_id);
create index orders_recipient_idx on public.orders (recipient_id);
create index pricing_rules_created_by_idx on public.pricing_rules (created_by);
create index recipients_address_idx on public.recipients (address_id);
create index reports_resolved_by_idx on public.reports (resolved_by);
create index shifts_city_idx on public.shifts (city_id);

-- Políticas "for all" viram insert/update/delete para não sobrepor o select.
do $$
declare
  r record;
begin
  for r in select * from (values
    ('addresses', 'addresses_write', '(owner_profile_id = (select auth.uid()) or company_id in (select private.my_company_ids()))'),
    ('cities', 'cities_admin', '(select private.has_admin_role(''operacao''))'),
    ('pricing_rules', 'pricing_admin', '(select private.has_admin_role(''operacao'', ''financeiro''))'),
    ('company_members', 'members_manage', '((select private.is_company_admin(company_id)) or (select private.has_admin_role(''operacao'')))'),
    ('courier_availability', 'availability_write', '(courier_id = (select auth.uid()) and shift_id is null)'),
    ('courier_equipment', 'equipment_write', '(courier_id = (select auth.uid()))'),
    ('courier_pricing', 'courier_pricing_write', '(courier_id = (select auth.uid()))'),
    ('courier_vehicles', 'vehicles_write', '(courier_id = (select auth.uid()))')
  ) as t(tbl, pol, expr) loop
    execute format('drop policy %I on public.%I', r.pol, r.tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', r.pol || '_ins', r.tbl, r.expr);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', r.pol || '_upd', r.tbl, r.expr, r.expr);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', r.pol || '_del', r.tbl, r.expr);
  end loop;
end $$;

-- Update de perfil e de motoboy: uma política só (próprio ou admin com papel).
drop policy profiles_update_own on public.profiles;
drop policy profiles_admin on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.has_admin_role('operacao', 'suporte')))
  with check (id = (select auth.uid()) or (select private.has_admin_role('operacao', 'suporte')));

drop policy couriers_update_own on public.couriers;
drop policy couriers_admin on public.couriers;
create policy couriers_update on public.couriers for update to authenticated
  using (profile_id = (select auth.uid()) or (select private.has_admin_role('operacao')))
  with check (profile_id = (select auth.uid()) or (select private.has_admin_role('operacao')));
