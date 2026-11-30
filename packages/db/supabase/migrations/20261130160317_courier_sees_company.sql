-- MotoFreela · 0016 · o parceiro vê o nome da empresa dos turnos e pedidos que atende ou recebeu como oferta
create or replace function private.courier_serves_company(p_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.shifts s where s.company_id = p_company and s.courier_id = auth.uid())
      or exists (select 1 from public.orders o where o.company_id = p_company and (o.courier_id = auth.uid()
                 or exists (select 1 from public.order_offers f where f.order_id = o.id and f.courier_id = auth.uid())));
$$;
revoke all on function private.courier_serves_company(uuid) from public, anon;
grant execute on function private.courier_serves_company(uuid) to authenticated;

drop policy companies_read on public.companies;
create policy companies_read on public.companies for select to authenticated using (
  id in (select private.my_company_ids()) or created_by = (select auth.uid()) or (select private.is_admin())
  or private.courier_serves_company(id)
);
