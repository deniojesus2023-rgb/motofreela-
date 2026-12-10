-- Food (cliente): lojas favoritas (coração da lista) e selo de cupom de cada loja.

-- 1) Favoritas: cada conta vê e mexe só nas suas.
create table public.food_favorites (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, restaurant_id)
);
create index food_favorites_restaurant_idx on public.food_favorites (restaurant_id);
alter table public.food_favorites enable row level security;
create policy food_favorites_own on public.food_favorites for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
grant select, insert, delete on public.food_favorites to authenticated;

-- LGPD: conta excluída perde as favoritas.
create or replace function private.food_favorites_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.food_favorites where profile_id = new.id;
  return new;
end;
$$;
create trigger profiles_food_favorites_cleanup after update of deleted_at on public.profiles
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function private.food_favorites_on_delete();

-- "40" ou "12,50" (sem centavos quando o valor é redondo).
create or replace function private.food_brl_short(v numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when v = trunc(v) then to_char(v, 'FM99990') else replace(to_char(v, 'FM99990.00'), '.', ',') end;
$$;

-- 2) Selo de cupom: só o texto do cupom público de cada loja (nunca o código nem cupons pessoais).
create or replace function public.food_store_coupons()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('restaurant_id', restaurant_id, 'label', label)), '[]'::jsonb)
  from (
    select distinct on (c.restaurant_id) c.restaurant_id,
      case c.type
        when 'percentual' then trim(to_char(c.value, 'FM990')) || '% OFF'
        when 'valor' then 'R$ ' || private.food_brl_short(c.value) || ' OFF'
        else 'Frete grátis'
      end
      || case when c.min_order > 0
           then ' acima de R$ ' || private.food_brl_short(c.min_order)
           else '' end as label
    from public.reward_coupons c
    where c.active and not c.restricted and c.tier_id is null and not c.first_order_only
      and c.restaurant_id is not null and private.restaurant_visible(c.restaurant_id)
      and (c.starts_at is null or c.starts_at <= now())
      and (c.ends_at is null or c.ends_at > now())
    order by c.restaurant_id, c.min_order, c.value desc
  ) t;
$$;
revoke all on function public.food_store_coupons() from public;
grant execute on function public.food_store_coupons() to anon, authenticated;
