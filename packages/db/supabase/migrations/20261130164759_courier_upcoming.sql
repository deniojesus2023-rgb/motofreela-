-- MotoFreela · prévia das entregas agendadas na cidade (aba "Agendados" do parceiro).
create or replace function public.courier_upcoming_scheduled()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', o.scheduled_for, 'de', a.district, 'para', b.district,
      'km', o.distance_km, 'valor', o.courier_amount, 'recorrente', o.recurrence_rule is not null,
      'categoria', o.category, 'tamanho', o.size) order by o.scheduled_for), '[]'::jsonb)
  from public.orders o
  join public.addresses a on a.id = o.pickup_address_id
  join public.addresses b on b.id = o.dropoff_address_id
  where o.status = 'pendente' and o.scheduled_for between now() and now() + interval '3 days'
    and o.city_id = (select city_id from public.profiles where id = auth.uid())
    and exists (select 1 from public.couriers c where c.profile_id = auth.uid() and c.status = 'aprovado');
$$;
revoke all on function public.courier_upcoming_scheduled() from public, anon;
grant execute on function public.courier_upcoming_scheduled() to authenticated;
