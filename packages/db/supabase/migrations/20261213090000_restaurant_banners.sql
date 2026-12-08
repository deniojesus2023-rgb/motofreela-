-- Banners do cardápio do restaurante (Food): um carrossel no topo (até 5 imagens, 16:9) e uma faixa
-- no meio do cardápio (1 imagem, 3:1). O banner é só a imagem: ao tocar, o app abre o produto
-- escolhido pelo restaurante. Quem configura é o dono/gerente, no painel do restaurante.
-- Imagens: food/{restaurante}/banner-{aleatório}.jpg (as políticas do bucket food já cobrem a pasta).

create table public.restaurant_banners (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  slot text not null check (slot in ('topo', 'rodape')),
  image_path text not null check (char_length(image_path) between 5 and 200),
  -- Produto aberto no toque. Se o produto for apagado, o banner some junto.
  item_id uuid not null references public.menu_items (id) on delete cascade,
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index restaurant_banners_idx on public.restaurant_banners (restaurant_id, slot, sort);
-- A faixa de baixo tem uma única imagem por restaurante.
create unique index restaurant_banners_rodape_one on public.restaurant_banners (restaurant_id)
  where slot = 'rodape';

create trigger restaurant_banners_touch before update on public.restaurant_banners
  for each row execute function private.touch_updated_at();

-- Regras que o painel também confere: produto da mesma loja e no máximo 5 imagens no topo.
create or replace function private.restaurant_banners_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.menu_items i where i.id = new.item_id and i.restaurant_id = new.restaurant_id
  ) then
    raise exception 'O produto do banner precisa ser desta loja' using errcode = '23514';
  end if;
  if new.slot = 'topo' and tg_op = 'INSERT' and (
    select count(*) from public.restaurant_banners b
    where b.restaurant_id = new.restaurant_id and b.slot = 'topo'
  ) >= 5 then
    raise exception 'O carrossel do topo aceita até 5 imagens' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger restaurant_banners_rules before insert or update on public.restaurant_banners
  for each row execute function private.restaurant_banners_check();

alter table public.restaurant_banners enable row level security;

-- O cliente (até antes do login) lê os banners ligados de lojas visíveis; a equipe vê todos.
create policy restaurant_banners_read on public.restaurant_banners for select to anon, authenticated
  using (
    (active and private.restaurant_visible(restaurant_id))
    or private.is_restaurant_member(restaurant_id)
    or private.is_admin()
  );

create policy restaurant_banners_write on public.restaurant_banners for all to authenticated
  using (private.is_restaurant_member(restaurant_id, array['dono', 'gerente']))
  with check (private.is_restaurant_member(restaurant_id, array['dono', 'gerente']));

grant select on public.restaurant_banners to anon, authenticated;
grant insert, update, delete on public.restaurant_banners to authenticated;
