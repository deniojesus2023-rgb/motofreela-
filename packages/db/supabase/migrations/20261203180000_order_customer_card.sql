-- Foto e primeiro nome do cliente para o motoboy: só dos pedidos oferecidos a ele ou que ele está fazendo.
-- Nada além disso (sem sobrenome completo, telefone ou CPF).
create or replace function public.order_customers(p_orders uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'order_id', o.id,
    'name', split_part(coalesce(nullif(p.full_name, ''), 'Cliente'), ' ', 1)
            || coalesce(' ' || left(nullif(split_part(p.full_name, ' ', 2), ''), 1) || '.', ''),
    'avatar_url', p.avatar_url,
    'company', (select c.trade_name from public.companies c where c.id = o.company_id))), '[]'::jsonb)
  from public.orders o
  join public.profiles p on p.id = o.customer_id
  where o.id = any (p_orders)
    and p.deleted_at is null
    and (o.courier_id = auth.uid()
         or private.is_admin()
         or exists (select 1 from public.order_offers oo where oo.order_id = o.id and oo.courier_id = auth.uid()));
$$;

revoke all on function public.order_customers(uuid[]) from public, anon;
grant execute on function public.order_customers(uuid[]) to authenticated;
