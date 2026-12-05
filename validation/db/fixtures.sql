-- Dados FICTÍCIOS para a validação do piloto. Telefones +5531900xxxxxx não existem;
-- notificações ficam só na tabela (net.http_post é simulado e não sai da máquina).
-- Loja A: Pizzaria Piloto (a pizzaria do piloto). Loja B: Lanchonete Controle (para separação entre lojas).
begin;

-- Pessoas (o gatilho do auth cria profiles e couriers).
insert into auth.users (id, phone, raw_user_meta_data)
select ('aaaaaaaa-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid, '5531900' || lpad(n::text, 6, '0'),
  jsonb_build_object('role', 'cliente', 'full_name', case n when 1 then 'Dono Pizzaria' when 2 then 'Atendente Um'
    when 3 then 'Atendente Dois' else 'Dono Lanchonete' end)
from generate_series(1, 4) n;
insert into auth.users (id, phone, raw_user_meta_data)
select ('cccccccc-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid, '5531901' || lpad(n::text, 6, '0'),
  jsonb_build_object('role', 'cliente', 'full_name', 'Cliente Teste ' || n)
from generate_series(1, 120) n;
insert into auth.users (id, phone, raw_user_meta_data)
select ('dddddddd-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid, '5531902' || lpad(n::text, 6, '0'),
  jsonb_build_object('role', 'motoboy', 'full_name', 'Motoboy Teste ' || n)
from generate_series(1, 12) n;

update public.profiles set city_id = '00000000-0000-4000-c000-000000000001';
-- Motoboys 1–10 aprovados e online perto da pizzaria; 11–12 online mas longe (outra região).
update public.couriers c set status = 'aprovado', online = true,
  last_lat = case when n.k <= 10 then -19.9860 + n.k * 0.0004 else -19.80 end,
  last_lng = case when n.k <= 10 then -44.4280 - n.k * 0.0003 else -44.60 end,
  last_seen_at = now()
from (select profile_id, right(profile_id::text, 2)::int as k from public.couriers) n
where n.profile_id = c.profile_id;

-- Lojas
insert into public.addresses (id, label, street, number, district, city_id, lat, lng) values
  ('a0000000-0000-4000-b000-00000000000a', 'Pizzaria Piloto', 'Av. Brasil', '455', 'Centro', '00000000-0000-4000-c000-000000000001', -19.9878, -44.4250),
  ('a0000000-0000-4000-b000-00000000000b', 'Lanchonete Controle', 'R. Juatuba', '37', 'Centro', '00000000-0000-4000-c000-000000000001', -19.9828, -44.4300);
insert into public.restaurants (id, slug, name, category, address_id, is_open, opening_hours, prep_time_min, min_order, status, is_demo, city_id) values
  ('b0000000-0000-4000-b000-00000000000a', 'pizzaria-piloto', 'Pizzaria Piloto', 'Pizza', 'a0000000-0000-4000-b000-00000000000a', true, '[]', 25, 0, 'ativo', false, '00000000-0000-4000-c000-000000000001'),
  ('b0000000-0000-4000-b000-00000000000b', 'lanchonete-controle', 'Lanchonete Controle', 'Lanches', 'a0000000-0000-4000-b000-00000000000b', true, '[]', 15, 0, 'ativo', false, '00000000-0000-4000-c000-000000000001');
insert into public.restaurant_members (restaurant_id, profile_id, role) values
  ('b0000000-0000-4000-b000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000001', 'dono'),
  ('b0000000-0000-4000-b000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000002', 'atendente'),
  ('b0000000-0000-4000-b000-00000000000a', 'aaaaaaaa-0000-4000-a000-000000000003', 'atendente'),
  ('b0000000-0000-4000-b000-00000000000b', 'aaaaaaaa-0000-4000-a000-000000000004', 'dono');

insert into public.menu_categories (id, restaurant_id, name) values
  ('c0000000-0000-4000-b000-00000000000a', 'b0000000-0000-4000-b000-00000000000a', 'Pizzas'),
  ('c0000000-0000-4000-b000-00000000000b', 'b0000000-0000-4000-b000-00000000000b', 'Lanches');
insert into public.menu_items (id, restaurant_id, category_id, name, price, is_available) values
  ('e0000000-0000-4000-b000-000000000001', 'b0000000-0000-4000-b000-00000000000a', 'c0000000-0000-4000-b000-00000000000a', 'Pizza grande Calabresa', 59.90, true),
  ('e0000000-0000-4000-b000-000000000002', 'b0000000-0000-4000-b000-00000000000a', 'c0000000-0000-4000-b000-00000000000a', 'Refrigerante 2 L', 12.00, true),
  ('e0000000-0000-4000-b000-000000000003', 'b0000000-0000-4000-b000-00000000000b', 'c0000000-0000-4000-b000-00000000000b', 'X-burger', 25.00, true);

-- Endereço de entrega de cada cliente (1 a 3 km da pizzaria).
insert into public.addresses (id, owner_profile_id, label, street, number, district, city_id, lat, lng)
select ('f0000000-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid, ('cccccccc-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid,
  'Casa', 'Rua Teste ' || n, (100 + n)::text, 'Bairro Teste', '00000000-0000-4000-c000-000000000001',
  -19.9878 + ((n % 7) - 3) * 0.004, -44.4250 + ((n % 5) - 2) * 0.005
from generate_series(1, 120) n;

-- Admin de operação (recebe o alerta de pedido não aceito).
insert into auth.users (id, phone, raw_user_meta_data) values
  ('aaaaaaaa-0000-4000-a000-000000000099', '5531903000099', '{"role": "cliente", "full_name": "Admin Operação"}');
update public.profiles set role = 'admin', admin_role = 'operacao' where id = 'aaaaaaaa-0000-4000-a000-000000000099';

-- Simulação automática do motoboy desligada: quem move a entrega é o teste.
update private.settings set value = 'false'::jsonb where key = 'simulation';
commit;
