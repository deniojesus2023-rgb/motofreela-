-- Corrige "Campo controlado pela MotoFreela" ao avaliar o motoboy: a nota média é recalculada pelo
-- sistema, mas a trava de couriers via a conta do cliente. Marca a atualização como confiável só
-- durante o recálculo.
create or replace function private.refresh_courier_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev text := coalesce(current_setting('mf.trusted', true), '');
begin
  perform set_config('mf.trusted', 'on', true);
  update public.couriers c set
    rating_avg = coalesce((select round(avg(stars)::numeric, 2) from public.ratings where to_profile = c.profile_id), 0),
    rating_count = (select count(*) from public.ratings where to_profile = c.profile_id)
  where c.profile_id = coalesce(new.to_profile, old.to_profile);
  perform set_config('mf.trusted', v_prev, true);
  return null;
end $$;
