-- MotoFreela · seed de desenvolvimento (Mateus Leme, MG). GERADO por scripts/gen-seed.py — não edite à mão.
-- Dados fictícios. Executar como postgres em um banco recém-migrado (`supabase db reset` roda automaticamente).
begin;

insert into public.cities (id, name, uf, active, timezone, center_lat, center_lng) values ('00000000-0000-4000-c000-000000000001', 'Mateus Leme', 'MG', true, 'America/Sao_Paulo', -19.9858, -44.429);
insert into public.cities (name, uf, active, center_lat, center_lng) values ('Juatuba', 'MG', false, -19.9447, -44.3428), ('Pará de Minas', 'MG', false, -19.8603, -44.6082);
insert into public.pricing_rules (id, city_id, base, per_km, small_fee, medium_fee, large_fee, service_fee, night_mult, night_start, night_end, platform_fee_pct, min_fare, valid_from)
values ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-c000-000000000001', 6.00, 1.80, 0, 2.00, 4.50, 1.50, 1.20, 22, 6, 0.08, 9.00, '2026-01-01T00:00:00-03:00');

insert into auth.users (instance_id, id, aud, role, email, phone, encrypted_password, email_confirmed_at, phone_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new,
  email_change, phone_change, phone_change_token, email_change_token_current, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email, u.phone, '',
  case when u.email is not null then now() end, case when u.phone is not null then now() end,
  jsonb_build_object('provider', case when u.email is null then 'phone' else 'email' end, 'providers', jsonb_build_array(case when u.email is null then 'phone' else 'email' end)),
  jsonb_build_object('full_name', u.name, 'role', u.role), now() - interval '120 days', now(), '', '', '', '', '', '', '', ''
from (values
  ('00000000-0000-4000-a001-000000000001', 'Rafael Souza', 'motoboy', '5531990001001', null),
  ('00000000-0000-4000-a001-000000000002', 'Paulo Mendes', 'motoboy', '5531990001002', null),
  ('00000000-0000-4000-a001-000000000003', 'Bruna Faria', 'motoboy', '5531990001003', null),
  ('00000000-0000-4000-a001-000000000004', 'Aline Lopes', 'motoboy', '5531990001004', null),
  ('00000000-0000-4000-a001-000000000005', 'Júlio Costa', 'motoboy', '5531990001005', null),
  ('00000000-0000-4000-a001-000000000006', 'Diego Santos', 'motoboy', '5531990001006', null),
  ('00000000-0000-4000-a001-000000000007', 'Thiago Gomes', 'motoboy', '5531990001007', null),
  ('00000000-0000-4000-a001-000000000008', 'Marcelo Rocha', 'motoboy', '5531990001008', null),
  ('00000000-0000-4000-a001-000000000009', 'Renato Oliveira', 'motoboy', '5531990001009', null),
  ('00000000-0000-4000-a001-000000000010', 'Fábio Teixeira', 'motoboy', '5531990001010', null),
  ('00000000-0000-4000-a001-000000000011', 'Bruno Reis', 'motoboy', '5531990001011', null),
  ('00000000-0000-4000-a001-000000000012', 'João Ribeiro', 'motoboy', '5531990001012', null),
  ('00000000-0000-4000-a002-000000000001', 'Juliana Silva', 'cliente', '5531990002001', null),
  ('00000000-0000-4000-a002-000000000002', 'Marcos Lima', 'cliente', '5531990002002', null),
  ('00000000-0000-4000-a002-000000000003', 'Fernanda Reis', 'cliente', '5531990002003', null),
  ('00000000-0000-4000-a002-000000000004', 'Carlos Pereira', 'empresa_membro', '5531990002004', null),
  ('00000000-0000-4000-a002-000000000005', 'Larissa Alves', 'empresa_membro', '5531990002005', null),
  ('00000000-0000-4000-a002-000000000006', 'Mariana Freitas', 'empresa_membro', '5531990002006', null),
  ('00000000-0000-4000-a002-000000000007', 'Sérgio Lima', 'empresa_membro', '5531990002007', null),
  ('00000000-0000-4000-a002-000000000008', 'Carla Mendes', 'empresa_membro', '5531990002008', null),
  ('00000000-0000-4000-a003-000000000001', 'Lucas Carvalho', 'cliente', null, 'lucas@equipe.motofreela.dev'),
  ('00000000-0000-4000-a003-000000000002', 'Ana Prado', 'cliente', null, 'ana@equipe.motofreela.dev'),
  ('00000000-0000-4000-a003-000000000003', 'Marta Dias', 'cliente', null, 'marta@equipe.motofreela.dev'),
  ('00000000-0000-4000-a003-000000000004', 'Paula Simões', 'cliente', null, 'paula@equipe.motofreela.dev')
) as u(id, name, role, phone, email);

update public.profiles set city_id = '00000000-0000-4000-c000-000000000001';
update public.profiles p set role = 'admin', admin_role = v.r::public.admin_role from (values ('00000000-0000-4000-a003-000000000001', 'super_admin'), ('00000000-0000-4000-a003-000000000002', 'operacao'), ('00000000-0000-4000-a003-000000000003', 'financeiro'), ('00000000-0000-4000-a003-000000000004', 'suporte')) v(id, r) where p.id = v.id::uuid;
update public.profiles p set cpf_encrypted = private.encrypt_text(v.d), cpf_index = private.blind_index(v.d),
  cpf_masked = '***.' || substr(v.d, 4, 3) || '.' || substr(v.d, 7, 3) || '-**'
from (values ('00000000-0000-4000-a002-000000000001', '15881399803'), ('00000000-0000-4000-a002-000000000002', '69879730917'), ('00000000-0000-4000-a002-000000000003', '11417075350'), ('00000000-0000-4000-a002-000000000004', '64556815177'), ('00000000-0000-4000-a002-000000000005', '88447294072'), ('00000000-0000-4000-a002-000000000006', '55761698757'), ('00000000-0000-4000-a002-000000000007', '16897684600'), ('00000000-0000-4000-a002-000000000008', '97880932054'), ('00000000-0000-4000-a001-000000000001', '81967273138'), ('00000000-0000-4000-a001-000000000002', '77848648842'), ('00000000-0000-4000-a001-000000000003', '76634400210'), ('00000000-0000-4000-a001-000000000004', '97875347718'), ('00000000-0000-4000-a001-000000000005', '87680457190'), ('00000000-0000-4000-a001-000000000006', '78472671445'), ('00000000-0000-4000-a001-000000000007', '75136270101'), ('00000000-0000-4000-a001-000000000008', '07981933102'), ('00000000-0000-4000-a001-000000000009', '90845205994'), ('00000000-0000-4000-a001-000000000010', '97283792937'), ('00000000-0000-4000-a001-000000000011', '84162294810'), ('00000000-0000-4000-a001-000000000012', '66283601642')) v(id, d) where p.id = v.id::uuid;

-- Perfil profissional dos motoboys (n = ordem, usada para variar dados)
create temp table seed_couriers (n int, id uuid, st public.courier_status, yrs int, lat float8, lng float8, price numeric, moto text, plate text, color text, yr int) on commit drop;
insert into seed_couriers values
  (1, '00000000-0000-4000-a001-000000000001', 'aprovado', 4, -19.9838, -44.426, 140, 'Honda CG 160 Fan', 'QPT3F47', 'Preta', 2016),
  (2, '00000000-0000-4000-a001-000000000002', 'aprovado', 7, -19.9768, -44.435, 165, 'Honda CG 160 Titan', 'PXA2B19', 'Branca', 2021),
  (3, '00000000-0000-4000-a001-000000000003', 'aprovado', 3, -19.9978, -44.421, 150, 'Honda Biz 125', 'QOE7C33', 'Preta', 2016),
  (4, '00000000-0000-4000-a001-000000000004', 'aprovado', 2, -19.9798, -44.425, 120, 'Yamaha Factor 150', 'QNB4D58', 'Prata', 2021),
  (5, '00000000-0000-4000-a001-000000000005', 'aprovado', 1, -20.0058, -44.443, 105, 'Honda Pop 110i', 'RFT1E02', 'Branca', 2023),
  (6, '00000000-0000-4000-a001-000000000006', 'aprovado', 2, -19.9708, -44.418, 125, 'Honda CG 160 Start', 'QWZ8F71', 'Branca', 2017),
  (7, '00000000-0000-4000-a001-000000000007', 'aprovado', 5, -19.9898, -44.412, 145, 'Yamaha Fazer 150', 'PZK5G14', 'Prata', 2023),
  (8, '00000000-0000-4000-a001-000000000008', 'aprovado', 1, -19.9648, -44.431, 100, 'Honda CG 125 Fan', 'HMG3H66', 'Vermelha', 2018),
  (9, '00000000-0000-4000-a001-000000000009', 'aprovado', 6, -19.9938, -44.438, 160, 'Honda XRE 190', 'QAH9J27', 'Vermelha', 2022),
  (10, '00000000-0000-4000-a001-000000000010', 'em_analise', 3, -19.9828, -44.441, 130, 'Honda CG 160 Fan', 'RBC2K85', 'Branca', 2023),
  (11, '00000000-0000-4000-a001-000000000011', 'em_analise', 1, -20.0018, -44.427, 110, 'Yamaha YBR 150', 'QJM6L40', 'Vermelha', 2017),
  (12, '00000000-0000-4000-a001-000000000012', 'em_analise', 2, -19.9748, -44.41, 120, 'Honda Biz 110i', 'RKX4M93', 'Prata', 2016);
update public.couriers c set
  bio = case when s.yrs > 0 then 'Motoboy em Mateus Leme há ' || s.yrs || case when s.yrs > 1 then ' anos' else ' ano' end || '. Conheço bem o Centro e os bairros.' end,
  years_exp = s.yrs, status = s.st, verified_at = case when s.st = 'aprovado' then now() - (30 + s.n) * interval '1 day' end,
  online = (s.st = 'aprovado' and s.n <= 7), last_lat = s.lat, last_lng = s.lng, last_seen_at = now()
from seed_couriers s where c.profile_id = s.id;
insert into public.courier_pricing (courier_id, shift_price, shift_hours, extra_hour, min_delivery, per_km, fuel_rule, fuel_allowance, per_delivery_package)
select id, price, 5, round(price / 5 * 1.25, 2), 9.90, 1.80, case when n % 3 = 0 then 'parte' else 'incluso' end::public.fuel_rule, 20.00, 30.00 from seed_couriers;
insert into public.courier_equipment (courier_id, item)
select s.id, e.item from seed_couriers s
cross join lateral unnest(array['Baú', 'Bag térmica', 'Capa de chuva', 'Suporte de celular', 'Carregador veicular']) with ordinality e(item, k)
where e.k <= 3 + s.n % 3;
insert into public.courier_documents (courier_id, kind, storage_path, status, expires_at, reviewed_at)
select s.id, k, s.id || '/' || k || '.jpg',
  case when s.st = 'aprovado' then 'aprovado' else 'enviado' end::public.document_status,
  case when k::text like 'cnh%' then (case when s.n = 4 and k = 'cnh_frente' then date '2026-12-20' else date '2029-05-10' end) end,
  case when s.st = 'aprovado' then now() - interval '30 days' end
from seed_couriers s cross join unnest(enum_range(null::public.document_kind)) k;
insert into public.courier_vehicles (courier_id, model, color, plate, year) select id, moto, color, plate, yr from seed_couriers;
-- Disponibilidade semanal (seg a sáb): pares de manhã/tarde, ímpares à noite
insert into public.courier_availability (courier_id, weekday, start_time, end_time)
select s.id, wd, case when s.n % 2 = 0 then time '08:00' else time '18:00' end, case when s.n % 2 = 0 then time '17:00' else time '23:00' end
from seed_couriers s cross join generate_series(1, 6) wd where s.st = 'aprovado';
insert into public.pix_keys (id, courier_id, type, key_masked, key_encrypted, verified)
select v.id::uuid, v.c::uuid, 'email', v.m, private.encrypt_text(v.k), v.ok from (values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-a001-000000000001', 'raf•••il.com', 'rafael.souza@email.com', true),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-a001-000000000002', 'pau•••il.com', 'paulo.mendes@email.com', true),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-a001-000000000003', 'bru•••il.com', 'bruna.faria@email.com', true),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-a001-000000000004', 'ali•••il.com', 'aline.lopes@email.com', true),
  ('00000000-0000-4000-e000-000000000005', '00000000-0000-4000-a001-000000000005', 'jul•••il.com', 'julio.costa@email.com', true),
  ('00000000-0000-4000-e000-000000000006', '00000000-0000-4000-a001-000000000006', 'die•••il.com', 'diego.santos@email.com', true),
  ('00000000-0000-4000-e000-000000000007', '00000000-0000-4000-a001-000000000007', 'thi•••il.com', 'thiago.gomes@email.com', true),
  ('00000000-0000-4000-e000-000000000008', '00000000-0000-4000-a001-000000000008', 'mar•••il.com', 'marcelo.rocha@email.com', false),
  ('00000000-0000-4000-e000-000000000009', '00000000-0000-4000-a001-000000000009', 'ren•••il.com', 'renato.oliveira@email.com', true)
) v(id, c, m, k, ok);
-- Aline: CNH vencendo → documentação pendente
update public.couriers set docs_pending = true where profile_id = '00000000-0000-4000-a001-000000000004';

-- Empresas
insert into public.companies (id, cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by) values ('00000000-0000-4000-b001-000000000001', '32080737000158', 'Padaria Leme Ltda', 'Padaria Leme', '00000000-0000-4000-c000-000000000001', 800.00, '00000000-0000-4000-a002-000000000004');
insert into public.addresses (id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b002-000000000001', '00000000-0000-4000-b001-000000000001', 'Padaria Leme · loja', 'R. Coronel Bento', '120', 'Centro', '00000000-0000-4000-c000-000000000001', -19.9848, -44.427, true);
update public.companies set main_address_id = '00000000-0000-4000-b002-000000000001' where id = '00000000-0000-4000-b001-000000000001';
insert into public.companies (id, cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by) values ('00000000-0000-4000-b001-000000000002', '02838222000103', 'Bella Pizza Mateus Leme ME', 'Bella Pizza', '00000000-0000-4000-c000-000000000001', 800.00, '00000000-0000-4000-a002-000000000005');
insert into public.addresses (id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b002-000000000002', '00000000-0000-4000-b001-000000000002', 'Bella Pizza · loja', 'Av. Brasil', '455', 'Centro', '00000000-0000-4000-c000-000000000001', -19.9878, -44.425, true);
update public.companies set main_address_id = '00000000-0000-4000-b002-000000000002' where id = '00000000-0000-4000-b001-000000000002';
insert into public.companies (id, cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by) values ('00000000-0000-4000-b001-000000000003', '64686164000105', 'Drogaria Leme Ltda', 'Farmácia Leme', '00000000-0000-4000-c000-000000000001', 800.00, '00000000-0000-4000-a002-000000000006');
insert into public.addresses (id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b002-000000000003', '00000000-0000-4000-b001-000000000003', 'Farmácia Leme · loja', 'R. Juatuba', '37', 'Centro', '00000000-0000-4000-c000-000000000001', -19.9828, -44.43, true);
update public.companies set main_address_id = '00000000-0000-4000-b002-000000000003' where id = '00000000-0000-4000-b001-000000000003';
insert into public.companies (id, cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by) values ('00000000-0000-4000-b001-000000000004', '25247764000107', 'Autopeças Mineira Comércio Ltda', 'Autopeças Mineira', '00000000-0000-4000-c000-000000000001', 800.00, '00000000-0000-4000-a002-000000000007');
insert into public.addresses (id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b002-000000000004', '00000000-0000-4000-b001-000000000004', 'Autopeças Mineira · loja', 'Av. Pará de Minas', '980', 'Vila Vitória', '00000000-0000-4000-c000-000000000001', -19.9948, -44.419, true);
update public.companies set main_address_id = '00000000-0000-4000-b002-000000000004' where id = '00000000-0000-4000-b001-000000000004';
insert into public.companies (id, cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by) values ('00000000-0000-4000-b001-000000000005', '72587718000137', 'Clínica Vida Serviços Médicos Ltda', 'Clínica Vida', '00000000-0000-4000-c000-000000000001', 800.00, '00000000-0000-4000-a002-000000000008');
insert into public.addresses (id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b002-000000000005', '00000000-0000-4000-b001-000000000005', 'Clínica Vida · loja', 'R. Serra Azul', '212', 'São José', '00000000-0000-4000-c000-000000000001', -19.9788, -44.437, true);
update public.companies set main_address_id = '00000000-0000-4000-b002-000000000005' where id = '00000000-0000-4000-b001-000000000005';
insert into public.company_members (company_id, profile_id, role, monthly_limit, accepted_at) values ('00000000-0000-4000-b001-000000000001', '00000000-0000-4000-a002-000000000001', 'solicitante', 300.00, now() - interval '10 days');
insert into public.company_members (company_id, profile_id, role, monthly_limit) values ('00000000-0000-4000-b001-000000000001', '00000000-0000-4000-a002-000000000003', 'solicitante', 200.00);
-- Endereços
insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b003-000000000001', '00000000-0000-4000-a002-000000000001', null, 'Casa', 'R. Coronel Bento', '88', 'Centro', '00000000-0000-4000-c000-000000000001', -19.985, -44.4279, true);
insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b003-000000000002', '00000000-0000-4000-a002-000000000001', null, 'Trabalho', 'Av. Brasil', '1.050', 'Centro', '00000000-0000-4000-c000-000000000001', -19.9889, -44.4238, true);
insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b003-000000000003', '00000000-0000-4000-a002-000000000001', null, 'Loja Centro', 'R. Juatuba', '210', 'Centro', '00000000-0000-4000-c000-000000000001', -19.9836, -44.4308, true);
insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b003-000000000004', '00000000-0000-4000-a002-000000000001', null, 'Marcos', 'Av. Pará de Minas', '1.420', 'Vila Vitória', '00000000-0000-4000-c000-000000000001', -20.0059, -44.4092, false);
insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b003-000000000005', '00000000-0000-4000-a002-000000000003', null, 'Casa', 'R. Serra Azul', '64', 'São José', '00000000-0000-4000-c000-000000000001', -19.9748, -44.438, false);
insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b003-000000000006', null, '00000000-0000-4000-b001-000000000001', 'Escola Estadual', 'R. Bom Jesus', '300', 'Bom Jesus', '00000000-0000-4000-c000-000000000001', -19.9948, -44.441, false);
insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ('00000000-0000-4000-b003-000000000007', null, '00000000-0000-4000-b001-000000000002', 'Hotel Serra Azul', 'Av. Brasil', '1.890', 'Centro', '00000000-0000-4000-c000-000000000001', -19.991, -44.4196, false);
insert into public.recipients (id, owner_profile_id, name, phone, address_id) values ('00000000-0000-4000-b004-000000000001', '00000000-0000-4000-a002-000000000001', 'Marcos Lima', '+5531998124410', '00000000-0000-4000-b003-000000000004');
insert into public.recipients (id, company_id, name, phone, address_id) values ('00000000-0000-4000-b004-000000000002', '00000000-0000-4000-b001-000000000001', 'Secretaria da Escola', '+5531990003001', '00000000-0000-4000-b003-000000000006');

insert into public.places (city_id, name, district, kind, lat, lng) values ('00000000-0000-4000-c000-000000000001', 'R. Coronel Bento', 'Centro', 'rua', -19.985, -44.4279), ('00000000-0000-4000-c000-000000000001', 'Av. Pará de Minas', 'Vila Vitória', 'rua', -20.0059, -44.4092), ('00000000-0000-4000-c000-000000000001', 'R. Juatuba', 'Centro', 'rua', -19.9836, -44.4308), ('00000000-0000-4000-c000-000000000001', 'R. Serra Azul', 'São José', 'rua', -19.9748, -44.438), ('00000000-0000-4000-c000-000000000001', 'Av. Brasil', 'Centro', 'rua', -19.9889, -44.4238), ('00000000-0000-4000-c000-000000000001', 'R. Bom Jesus', 'Bom Jesus', 'rua', -19.9948, -44.441), ('00000000-0000-4000-c000-000000000001', 'R. São José', 'São José', 'rua', -19.9773, -44.435), ('00000000-0000-4000-c000-000000000001', 'R. Vila Vitória', 'Vila Vitória', 'rua', -20.0018, -44.414), ('00000000-0000-4000-c000-000000000001', 'Praça da Matriz', 'Centro', 'ponto', -19.9854, -44.4294), ('00000000-0000-4000-c000-000000000001', 'Rodoviária', 'Centro', 'ponto', -19.9898, -44.426), ('00000000-0000-4000-c000-000000000001', 'Escola Estadual', 'Bom Jesus', 'ponto', -19.9948, -44.441), ('00000000-0000-4000-c000-000000000001', 'Hotel Serra Azul', 'Centro', 'ponto', -19.991, -44.4196), ('00000000-0000-4000-c000-000000000001', 'Padaria Leme', 'Centro', 'comercio', -19.9848, -44.427), ('00000000-0000-4000-c000-000000000001', 'Bella Pizza', 'Centro', 'comercio', -19.9878, -44.425), ('00000000-0000-4000-c000-000000000001', 'Farmácia Leme', 'Centro', 'comercio', -19.9828, -44.43), ('00000000-0000-4000-c000-000000000001', 'Autopeças Mineira', 'Vila Vitória', 'comercio', -19.9948, -44.419), ('00000000-0000-4000-c000-000000000001', 'Clínica Vida', 'São José', 'comercio', -19.9788, -44.437), ('00000000-0000-4000-c000-000000000001', 'Mercearia São José', 'São José', 'comercio', -19.9763, -44.436), ('00000000-0000-4000-c000-000000000001', 'Laboratório Central', 'Centro', 'comercio', -19.9843, -44.4245), ('00000000-0000-4000-c000-000000000001', 'Floricultura Bem-Me-Quer', 'Centro', 'comercio', -19.987, -44.432);
commit;

-- ═══ Parte 2: pedidos, turnos, financeiro e suporte ═══
begin;
-- Helper temporário: cria um pedido com preço do servidor e percorre os estados.
create or replace function pg_temp.seed_order(
  p_id uuid, p_customer uuid, p_company uuid, p_pickup uuid, p_dropoff uuid, p_cat public.delivery_category,
  p_size public.package_size, p_recipient uuid, p_rname text, p_rphone text, p_pay public.payment_method,
  p_created timestamptz, p_final public.order_status, p_courier uuid, p_reason text default null, p_notes text default null, p_km numeric default null
) returns void language plpgsql as $$
declare
  a public.addresses; b public.addresses; km numeric; qt jsonb; o public.orders; steps public.order_status[];
  s public.order_status; offer uuid; i int := 0;
begin
  select * into a from public.addresses where id = p_pickup;
  select * into b from public.addresses where id = p_dropoff;
  -- Estimativa: linha reta × 1,3 (a rota real virá do MapsProvider).
  km := coalesce(p_km, round((public.haversine_km(a.lat, a.lng, b.lat, b.lng) * 1.3)::numeric, 1));
  qt := public.quote_express(a.city_id, km, p_size, p_created);
  insert into public.orders (id, type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size,
    notes, recipient_id, recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance,
    price_fees, price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status, created_at)
  values (p_id, (case when p_company is null then 'express' else 'empresa' end)::public.order_type, a.city_id, p_customer, p_company, p_pickup, p_dropoff,
    p_cat, p_size, p_notes, p_recipient, p_rname, p_rphone, km, greatest(4, ceil(km * 3))::int, (qt ->> 'pricing_rule_id')::uuid,
    (qt ->> 'base')::numeric, (qt ->> 'distance')::numeric, (qt ->> 'size_fee')::numeric + (qt ->> 'min_fare_adjustment')::numeric,
    (qt ->> 'service_fee')::numeric, (qt ->> 'night_surcharge')::numeric, (qt ->> 'total')::numeric,
    (qt ->> 'courier_amount')::numeric, (qt ->> 'platform_amount')::numeric, p_pay,
    (case when p_final = 'cancelada' then 'estornado' when p_pay = 'dinheiro' then 'pendente' else 'pago' end)::public.payment_status, p_created)
  returning * into o;
  update public.order_events set created_at = p_created where order_id = o.id;

  if p_final = 'pendente' then return; end if;
  o := private.apply_transition(o, 'buscando', 'sistema', null, null, null);
  if p_final = 'sem_profissionais' then
    update public.orders set expired_offers = 5 where id = o.id returning * into o;
    o := private.apply_transition(o, 'sem_profissionais', 'sistema', null, null, null);
  elsif p_courier is not null then
    -- O despacho automático já pode ter oferecido o pedido; o seed escolhe o motoboy.
    delete from public.order_offers where order_id = o.id and response is null;
    insert into public.order_offers (order_id, courier_id, amount, distance_km, expires_at, created_at)
    values (o.id, p_courier, o.courier_amount, 0.8, case when p_final = 'buscando' then now() + interval '30 seconds' else p_created + interval '90 seconds' end, p_created + interval '40 seconds')
    returning id into offer;
    if p_final <> 'buscando' then
      update public.order_offers set expires_at = now() + interval '1 minute' where id = offer;
      perform public.respond_offer(offer, true);
      update public.order_offers set expires_at = p_created + interval '90 seconds', responded_at = p_created + interval '70 seconds' where id = offer;
      select * into o from public.orders where id = o.id;
      steps := array['a_caminho_retirada', 'coletado', 'em_transito', 'entregue']::public.order_status[];
      foreach s in array steps loop
        exit when o.status = p_final;
        if p_final = 'cancelada' and o.status = 'aceita' then exit; end if;
        if s = 'entregue' then update public.order_secrets set verified_at = p_created + interval '16 minutes' where order_id = o.id; end if;
        o := private.apply_transition(o, s, 'motoboy', null, b.lat, b.lng);
      end loop;
    end if;
  end if;
  if p_final = 'cancelada' then
    o := private.apply_transition(o, 'cancelada', 'cliente', coalesce(p_reason, 'Desisti do envio'), null, null);
  end if;

  -- Espalha os horários dos eventos como numa entrega real.
  update public.order_events e set created_at = p_created + (x.rn - 1) * interval '3 minutes 30 seconds'
  from (select id, row_number() over (order by id) rn from public.order_events where order_id = o.id) x
  where e.id = x.id;
  update public.orders set
    accepted_at = case when accepted_at is not null then p_created + interval '70 seconds' end,
    picked_up_at = case when picked_up_at is not null then p_created + interval '9 minutes' end,
    delivered_at = case when delivered_at is not null then p_created + interval '17 minutes' end
  where id = o.id;
  update public.wallet_entries set created_at = p_created + interval '17 minutes' where order_id = o.id;
end $$;

-- Pedidos
select pg_temp.seed_order('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-a002-000000000001', null, '00000000-0000-4000-b003-000000000001', '00000000-0000-4000-b003-000000000004', 'documentos', 'M', '00000000-0000-4000-b004-000000000001', 'Marcos Lima', '+5531998124410', 'pix', '2026-11-29T14:07:00-03:00', 'entregue', '00000000-0000-4000-a001-000000000001', null, 'Envelope lacrado. Entregar na recepção.', '3.2');
select pg_temp.seed_order('00000000-0000-4000-f000-000000000002', '00000000-0000-4000-a002-000000000001', null, '00000000-0000-4000-b003-000000000003', '00000000-0000-4000-b003-000000000002', 'compras', 'P', null, 'Juliana Silva', '+5531990002001', 'cartao', '2026-11-28T11:20:00-03:00', 'entregue', '00000000-0000-4000-a001-000000000003', null, null);
select pg_temp.seed_order('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-a002-000000000001', null, '00000000-0000-4000-b003-000000000002', '00000000-0000-4000-b003-000000000001', 'presente', 'G', null, 'Juliana Silva', '+5531990002001', 'pix', '2026-11-26T18:45:00-03:00', 'entregue', '00000000-0000-4000-a001-000000000004', null, 'Frágil');
select pg_temp.seed_order('00000000-0000-4000-f000-000000000004', '00000000-0000-4000-a002-000000000001', null, '00000000-0000-4000-b003-000000000001', '00000000-0000-4000-b003-000000000003', 'outros', 'P', null, 'Loja Centro', null, 'pix', '2026-11-25T09:10:00-03:00', 'cancelada', null, 'Pedi por engano', null);
select pg_temp.seed_order('00000000-0000-4000-f000-000000000005', '00000000-0000-4000-a002-000000000003', null, '00000000-0000-4000-b003-000000000005', '00000000-0000-4000-b003-000000000001', 'documentos', 'P', null, 'Juliana Silva', '+5531990002001', 'dinheiro', '2026-11-27T23:15:00-03:00', 'sem_profissionais', null, null, null);
select pg_temp.seed_order('00000000-0000-4000-f000-000000000006', '00000000-0000-4000-a002-000000000004', '00000000-0000-4000-b001-000000000001', '00000000-0000-4000-b002-000000000001', '00000000-0000-4000-b003-000000000006', 'compras', 'M', '00000000-0000-4000-b004-000000000002', 'Secretaria da Escola', '+5531990003001', 'pix', '2026-11-30T07:10:00-03:00', 'entregue', '00000000-0000-4000-a001-000000000002', null, 'Pães para o café da manhã');
select pg_temp.seed_order('00000000-0000-4000-f000-000000000007', '00000000-0000-4000-a002-000000000005', '00000000-0000-4000-b001-000000000002', '00000000-0000-4000-b002-000000000002', '00000000-0000-4000-b003-000000000007', 'compras', 'G', null, 'Recepção Hotel Serra Azul', null, 'cartao', '2026-11-29T20:30:00-03:00', 'entregue', '00000000-0000-4000-a001-000000000005', null, null);
select pg_temp.seed_order('00000000-0000-4000-f000-000000000008', '00000000-0000-4000-a002-000000000004', '00000000-0000-4000-b001-000000000001', '00000000-0000-4000-b002-000000000001', '00000000-0000-4000-b003-000000000004', 'compras', 'P', null, 'Marcos Lima', '+5531998124410', 'pix', '2026-11-30T08:05:00-03:00', 'em_transito', '00000000-0000-4000-a001-000000000001', null, null);
select pg_temp.seed_order('00000000-0000-4000-f000-000000000009', '00000000-0000-4000-a002-000000000001', null, '00000000-0000-4000-b003-000000000001', '00000000-0000-4000-b003-000000000005', 'pecas', 'M', null, 'Fernanda Reis', '+5531990002003', 'pix', '2026-11-30T08:20:00-03:00', 'buscando', '00000000-0000-4000-a001-000000000001', null, null);
insert into public.wallet_entries (courier_id, kind, amount, description, created_at)
select c.id, 'ganho', round((9 + random() * 14)::numeric, 2), 'Entrega avulsa', now() - (g * interval '7 hours')
from (values ('00000000-0000-4000-a001-000000000001'::uuid), ('00000000-0000-4000-a001-000000000002'::uuid)) c(id), generate_series(8, 200) g;

-- Avaliações dos pedidos entregues
insert into public.ratings (order_id, from_profile, to_profile, stars, tags, comment) values ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-a002-000000000001', '00000000-0000-4000-a001-000000000001', 5, '{Pontual,Cuidadoso}', 'Chegou rápido e foi muito educado.');
insert into public.ratings (order_id, from_profile, to_profile, stars, tags) values ('00000000-0000-4000-f000-000000000002', '00000000-0000-4000-a002-000000000001', '00000000-0000-4000-a001-000000000003', 5, '{Rápido}');
insert into public.ratings (order_id, from_profile, to_profile, stars, tags, comment) values ('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-a002-000000000001', '00000000-0000-4000-a001-000000000004', 4, '{Educado}', 'Atrasou um pouco por causa da chuva.');
insert into public.ratings (order_id, from_profile, to_profile, stars, tags) values ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-a001-000000000001', '00000000-0000-4000-a002-000000000001', 5, '{Boa comunicação}');
update public.couriers c set rating_avg = v.r, rating_count = round(v.j * 0.62), deliveries_count = v.j, show_rate = v.a from (values ('00000000-0000-4000-a001-000000000001', 4.9, 1284, 98), ('00000000-0000-4000-a001-000000000002', 5.0, 2031, 99), ('00000000-0000-4000-a001-000000000003', 4.9, 877, 97), ('00000000-0000-4000-a001-000000000004', 4.8, 612, 96), ('00000000-0000-4000-a001-000000000005', 4.6, 301, 91), ('00000000-0000-4000-a001-000000000006', 4.7, 455, 94), ('00000000-0000-4000-a001-000000000007', 4.8, 990, 95), ('00000000-0000-4000-a001-000000000008', 4.5, 210, 89), ('00000000-0000-4000-a001-000000000009', 4.9, 1502, 98), ('00000000-0000-4000-a001-000000000010', 0, 0, 100), ('00000000-0000-4000-a001-000000000011', 0, 0, 100), ('00000000-0000-4000-a001-000000000012', 0, 0, 100)) v(id, r, j, a) where c.profile_id = v.id::uuid;

-- Turnos: Bella Pizza contrata Paulo (confirmado) e Bruna (aguardando confirmação)
insert into public.shifts (id, city_id, customer_id, company_id, courier_id, date, start_time, end_time, address_id, fuel_included, per_delivery_fee_included,
  courier_amount, fees, total, respond_by) values ('00000000-0000-4000-f100-000000000001', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a002-000000000005', '00000000-0000-4000-b001-000000000002', '00000000-0000-4000-a001-000000000002', '2026-12-01', '18:00', '23:00', '00000000-0000-4000-b002-000000000002', true, false,
  (select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000002'),
  round((select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000002') * 0.08, 2),
  (select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000002') + round((select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000002') * 0.08, 2),
  now() + interval '10 minutes');
insert into public.order_offers (id, shift_id, courier_id, amount, expires_at) values ('00000000-0000-4000-f200-000000000001', '00000000-0000-4000-f100-000000000001', '00000000-0000-4000-a001-000000000002', (select courier_amount from public.shifts where id = '00000000-0000-4000-f100-000000000001'), now() + interval '10 minutes');
select public.respond_offer('00000000-0000-4000-f200-000000000001', true);
insert into public.shifts (id, city_id, customer_id, company_id, courier_id, date, start_time, end_time, address_id, fuel_included, per_delivery_fee_included,
  courier_amount, fees, total, respond_by) values ('00000000-0000-4000-f100-000000000002', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a002-000000000005', '00000000-0000-4000-b001-000000000002', '00000000-0000-4000-a001-000000000003', '2026-12-02', '18:00', '23:00', '00000000-0000-4000-b002-000000000002', true, false,
  (select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000003'),
  round((select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000003') * 0.08, 2),
  (select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000003') + round((select shift_price from public.courier_pricing where courier_id = '00000000-0000-4000-a001-000000000003') * 0.08, 2),
  now() + interval '10 minutes');
insert into public.order_offers (id, shift_id, courier_id, amount, expires_at) values ('00000000-0000-4000-f200-000000000002', '00000000-0000-4000-f100-000000000002', '00000000-0000-4000-a001-000000000003', (select courier_amount from public.shifts where id = '00000000-0000-4000-f100-000000000002'), now() + interval '10 minutes');

-- Saques: um pago, dois com falha (chave Pix inválida)
insert into public.payouts (id, courier_id, amount, pix_key_id, status, provider_ref, requested_at, paid_at) values ('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a001-000000000001', 420.00, '00000000-0000-4000-e000-000000000001', 'pago', 'mock_po_0001', now() - interval '3 days', now() - interval '3 days');
insert into public.wallet_entries (courier_id, kind, amount, description, payout_id, created_at) values ('00000000-0000-4000-a001-000000000001', 'saque', -420.00, 'Saque via Pix', '00000000-0000-4000-f300-000000000001', now() - interval '3 days');
insert into public.payouts (courier_id, amount, pix_key_id, status, failure_reason, requested_at) values ('00000000-0000-4000-a001-000000000008', 110.00, '00000000-0000-4000-e000-000000000008', 'falhou', 'Chave Pix inválida', now() - interval '2 hours');
insert into public.payouts (courier_id, amount, pix_key_id, status, failure_reason, requested_at) values ('00000000-0000-4000-a001-000000000008', 125.00, '00000000-0000-4000-e000-000000000008', 'falhou', 'Chave Pix inválida', now() - interval '3 hours');
-- Suporte: 3 chamados abertos (2 alta)
insert into public.support_tickets (opener_id, order_id, category, subject, priority) values ('00000000-0000-4000-a001-000000000001', '00000000-0000-4000-f000-000000000008', 'entrega', 'Cliente não estava no endereço', 'alta');
insert into public.support_tickets (opener_id, order_id, category, subject, priority) values ('00000000-0000-4000-a002-000000000001', '00000000-0000-4000-f000-000000000002', 'pagamento', 'Cobrança em duplicidade no cartão', 'alta');
insert into public.support_tickets (opener_id, order_id, category, subject, priority) values ('00000000-0000-4000-a001-000000000008', null, 'conta', 'Como altero minha chave Pix?', 'media');
-- Denúncias: 4 abertas
-- Dados de exemplo sem pedido ligado: pula a trava de denúncia (só no seed).
set session_replication_role = replica;
insert into public.reports (reporter_id, target_profile_id, reason) values ('00000000-0000-4000-a002-000000000001', '00000000-0000-4000-a001-000000000008', 'Direção perigosa');
insert into public.reports (reporter_id, target_profile_id, reason) values ('00000000-0000-4000-a002-000000000003', '00000000-0000-4000-a001-000000000005', 'Atraso sem aviso');
insert into public.reports (reporter_id, target_profile_id, reason) values ('00000000-0000-4000-a001-000000000001', '00000000-0000-4000-a002-000000000003', 'Endereço falso');
insert into public.reports (reporter_id, target_profile_id, reason) values ('00000000-0000-4000-a002-000000000004', '00000000-0000-4000-a001-000000000007', 'Comportamento inadequado');
set session_replication_role = origin;
-- Mensagens do pedido em andamento e notificações simuladas (MessagingProvider mock)
insert into public.messages (thread_id, sender_id, body, created_at) select id, '00000000-0000-4000-a001-000000000001', 'Peguei aqui na padaria, chego em 8 minutos.', now() - interval '5 minutes' from public.threads where order_id = '00000000-0000-4000-f000-000000000008';
insert into public.messages (thread_id, sender_id, body, created_at) select id, '00000000-0000-4000-a002-000000000004', 'Perfeito, obrigado!', now() - interval '4 minutes' from public.threads where order_id = '00000000-0000-4000-f000-000000000008';
insert into public.notifications (profile_id, channel, template, payload, status, sent_at) values
  ('00000000-0000-4000-a001-000000000001', 'whatsapp', 'nova_oportunidade', '{"order_code": "MF-20489", "valor": "R$ 12,41", "botoes": ["Aceitar", "Recusar", "Ver detalhes"]}', 'simulada', now()),
  ('00000000-0000-4000-a001-000000000002', 'whatsapp', 'lembrete_turno', '{"empresa": "Bella Pizza", "data": "01/12", "horario": "18:00–23:00"}', 'simulada', now()),
  ('00000000-0000-4000-a002-000000000001', 'push', 'pedido_entregue', '{"order_code": "MF-20481"}', 'enviada', '2026-11-29T14:24:00-03:00');

-- Termos aceitos (LGPD)
insert into public.legal_acceptances (profile_id, document, version) select id, d, '2026-11' from public.profiles, unnest(array['termos', 'privacidade']) d where role <> 'admin';

commit;
