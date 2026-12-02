-- Food · Etapa 4: o motoboy precisa saber quanto cobrar quando o cliente paga o pedido em dinheiro.
create or replace function public.food_for_delivery(p_order uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('food_order_id', f.id, 'code', f.code, 'status', f.status, 'ready_at', f.ready_at,
    'restaurant', r.name, 'payment_method', f.payment_method, 'total', f.total,
    'items', (select jsonb_agg(jsonb_build_object('qty', i ->> 'qty', 'name', i ->> 'name')) from jsonb_array_elements(f.items) i))
  from public.orders o
  join public.food_orders f on f.id = o.food_order_id
  join public.restaurants r on r.id = f.restaurant_id
  where o.id = p_order and (o.courier_id = auth.uid() or private.is_admin()
    or exists (select 1 from public.order_offers oo where oo.order_id = o.id and oo.courier_id = auth.uid()));
$$;
