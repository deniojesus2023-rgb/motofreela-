-- Food (cliente): a lista de lojas passa a trazer o horário de hoje, para mostrar "Abre às 18h"
-- nas lojas fechadas. Só acrescenta campos ao JSON; nada muda para quem já consome a função.
create or replace function public.food_restaurants(p_lat double precision default null, p_lng double precision default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by (x ->> 'open_now')::boolean desc, (x ->> 'rating_avg')::numeric desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', r.id, 'slug', r.slug, 'name', r.name, 'category', r.category, 'description', r.description,
      'logo_path', r.logo_path, 'cover_path', r.cover_path, 'rating_avg', r.rating_avg, 'rating_count', r.rating_count,
      'min_order', r.min_order, 'prep_time_min', r.prep_time_min, 'is_demo', r.is_demo,
      'opening_hours', r.opening_hours, 'is_open', r.is_open,
      'open_now', private.restaurant_open_now(r),
      'free_above', nullif(r.delivery_fee_rule ->> 'free_above', '')::numeric,
      'delivery', private.food_delivery(r, p_lat, p_lng, 0)
    ) x
    from public.restaurants r
    where private.restaurant_visible(r.id)
  ) t;
$$;
revoke all on function public.food_restaurants(double precision, double precision) from public;
grant execute on function public.food_restaurants(double precision, double precision) to anon, authenticated;
