-- MotoFreela Food + Rewards · dados iniciais.
-- Restaurantes de DEMONSTRAÇÃO (is_demo = true): aparecem só enquanto 'food_demo_visible' estiver ligado
-- no admin. Nomes, cardápios e preços são exemplos das referências, não lojas reais.
-- Regras, níveis, prêmios e missões seguem o protótipo do Rewards e são editáveis no admin.

do $$
declare
  v_city uuid := (select id from public.cities where name = 'Mateus Leme' and uf = 'MG');
  r record;
  v_rest uuid;
  v_addr uuid;
  v_cat uuid;
  v_item uuid;
  v_group uuid;
  c jsonb;
  i jsonb;
  g jsonb;
  o jsonb;
  ci int;
  ii int;
  gi int;
  oi int;
begin
  if v_city is null then
    raise notice 'Cidade Mateus Leme não encontrada: seeds do Food ignorados';
    return;
  end if;

  for r in select * from jsonb_to_recordset($json$[
    {"slug":"brasa-burger","name":"Brasa Burger","category":"Lanches","street":"Rua Coronel Bento","number":"88","district":"Centro",
     "lat":-19.9850,"lng":-44.4279,"prep":25,"min_order":20,"fee":{"mode":"distancia"},"rating":4.8,"count":1200,
     "description":"Hambúrguer artesanal na chapa, batata rústica e combos.",
     "hours":"18:00-23:00","menu":[
      {"name":"Burgers","items":[
        {"name":"Brasa Clássico","price":32.90,"featured":true,"desc":"Pão brioche, blend 160 g, cheddar, cebola caramelizada e molho da casa.",
         "groups":[{"name":"Ponto da carne","required":true,"min":1,"max":1,"options":[["Ao ponto",0],["Bem passado",0]]},
                   {"name":"Adicionais","required":false,"min":0,"max":3,"options":[["Bacon",5],["Cheddar extra",4],["Ovo",3]]}]},
        {"name":"Duplo Bacon","price":39.90,"desc":"Dois blends, bacon crocante, queijo prato e maionese defumada.",
         "groups":[{"name":"Ponto da carne","required":true,"min":1,"max":1,"options":[["Ao ponto",0],["Bem passado",0]]}]},
        {"name":"Smash Salada","price":28.90,"desc":"Dois smash de 80 g, queijo, alface, tomate e picles."},
        {"name":"Veggie Brasa","price":30.90,"tags":["vegetariano"],"desc":"Burger de grão-de-bico, queijo coalho e maionese verde."}]},
      {"name":"Porções","items":[
        {"name":"Batata rústica","price":18.90,"desc":"Com alecrim e maionese verde.",
         "groups":[{"name":"Tamanho","required":true,"min":1,"max":1,"options":[["Média",0],["Grande",8]]}]}]},
      {"name":"Bebidas","items":[
        {"name":"Refrigerante lata","price":6.00,"groups":[{"name":"Sabor","required":true,"min":1,"max":1,"options":[["Guaraná",0],["Cola",0],["Laranja",0]]}]},
        {"name":"Suco natural 500 ml","price":9.00}]}]},
    {"slug":"bella-pizza","name":"Bella Pizza","category":"Pizza","street":"Avenida Brasil","number":"1050","district":"Centro",
     "lat":-19.9889,"lng":-44.4238,"prep":35,"min_order":30,"fee":{"mode":"distancia","free_above":80},"rating":4.7,"count":860,
     "description":"Pizzas no forno a lenha, de terça a domingo.",
     "hours":"18:00-23:30","menu":[
      {"name":"Pizzas grandes","items":[
        {"name":"Calabresa G","price":54.00,"featured":true,"desc":"8 fatias, calabresa, cebola e azeitonas.",
         "groups":[{"name":"Borda","required":false,"min":0,"max":1,"options":[["Catupiry",8],["Cheddar",8]]}]},
        {"name":"Margherita G","price":52.00,"desc":"Muçarela, tomate e manjericão."},
        {"name":"Frango com catupiry G","price":58.00,"desc":"Frango desfiado e catupiry."}]},
      {"name":"Bebidas","items":[{"name":"Refrigerante 2 L","price":14.00}]}]},
    {"slug":"sabor-de-casa","name":"Sabor de Casa","category":"Marmita","street":"Rua Juatuba","number":"210","district":"Bela Vista",
     "lat":-19.9790,"lng":-44.4330,"prep":20,"min_order":0,"fee":{"mode":"fixa","fixed":5},"rating":4.9,"count":540,
     "description":"Comida caseira feita no dia.","hours":"10:30-14:30","menu":[
      {"name":"Marmitas","items":[
        {"name":"Marmita fit","price":24.90,"featured":true,"desc":"Frango grelhado, arroz integral, legumes e salada."},
        {"name":"Marmita tradicional","price":22.90,"desc":"Arroz, feijão, bife acebolado, batata e salada.",
         "groups":[{"name":"Tamanho","required":true,"min":1,"max":1,"options":[["Média",0],["Grande",5]]}]}]}]},
    {"slug":"acai-da-praca","name":"Açaí da Praça","category":"Açaí","street":"Praça da Matriz","number":"15","district":"Centro",
     "lat":-19.9862,"lng":-44.4296,"prep":10,"min_order":15,"fee":{"mode":"distancia"},"rating":4.8,"count":930,
     "description":"Açaí cremoso com complementos à vontade.","hours":"13:00-22:00","menu":[
      {"name":"Açaí","items":[
        {"name":"Açaí 500 ml","price":19.90,"desc":"Até 3 complementos.",
         "groups":[{"name":"Complementos","required":false,"min":0,"max":3,"options":[["Granola",0],["Banana",0],["Leite em pó",0],["Paçoca",0]]}]},
        {"name":"Açaí 700 ml","price":24.90,"featured":true,"desc":"Até 4 complementos.",
         "groups":[{"name":"Complementos","required":false,"min":0,"max":4,"options":[["Granola",0],["Banana",0],["Leite em pó",0],["Paçoca",0],["Nutella",4]]}]}]}]},
    {"slug":"doce-leme","name":"Doce Leme","category":"Doces","street":"Rua Pará de Minas","number":"320","district":"Centro",
     "lat":-19.9840,"lng":-44.4310,"prep":15,"min_order":10,"fee":{"mode":"distancia"},"rating":4.6,"count":210,
     "description":"Bolos, tortas e brigadeiros feitos na hora.","hours":"09:00-19:00","menu":[
      {"name":"Doces","items":[
        {"name":"Fatia de bolo de cenoura","price":9.90,"featured":true,"desc":"Com cobertura de chocolate."},
        {"name":"Caixa com 6 brigadeiros","price":18.00,"desc":"Tradicional, ninho e paçoca."}]}]}
  ]$json$::jsonb) as x(slug text, name text, category text, street text, number text, district text, lat float8, lng float8,
                       prep int, min_order numeric, fee jsonb, rating numeric, count int, description text, hours text, menu jsonb)
  loop
    continue when exists (select 1 from public.restaurants where slug = r.slug);
    insert into public.addresses (label, street, number, district, city_id, lat, lng)
    values (r.name, r.street, r.number, r.district, v_city, r.lat, r.lng) returning id into v_addr;
    insert into public.restaurants (slug, name, category, description, address_id, is_open, opening_hours, prep_time_min,
      min_order, delivery_fee_rule, rating_avg, rating_count, status, is_demo, city_id)
    values (r.slug, r.name, r.category, r.description, v_addr, true,
      (select jsonb_agg(jsonb_build_object('dow', d, 'open', split_part(r.hours, '-', 1), 'close', split_part(r.hours, '-', 2)))
       from generate_series(0, 6) d),
      r.prep, r.min_order, r.fee, r.rating, r.count, 'ativo', true, v_city)
    returning id into v_rest;

    ci := 0;
    for c in select * from jsonb_array_elements(r.menu) loop
      insert into public.menu_categories (restaurant_id, name, position) values (v_rest, c ->> 'name', ci) returning id into v_cat;
      ci := ci + 1;
      ii := 0;
      for i in select * from jsonb_array_elements(c -> 'items') loop
        insert into public.menu_items (restaurant_id, category_id, name, description, price, is_featured, position, tags)
        values (v_rest, v_cat, i ->> 'name', i ->> 'desc', (i ->> 'price')::numeric, coalesce((i ->> 'featured')::boolean, false), ii,
          coalesce((select array_agg(t) from jsonb_array_elements_text(i -> 'tags') t), '{}'))
        returning id into v_item;
        ii := ii + 1;
        gi := 0;
        for g in select * from jsonb_array_elements(coalesce(i -> 'groups', '[]'::jsonb)) loop
          insert into public.menu_option_groups (item_id, name, required, min, max, position)
          values (v_item, g ->> 'name', (g ->> 'required')::boolean, (g ->> 'min')::int, (g ->> 'max')::int, gi)
          returning id into v_group;
          gi := gi + 1;
          oi := 0;
          for o in select * from jsonb_array_elements(g -> 'options') loop
            insert into public.menu_options (group_id, name, price_delta, position) values (v_group, o ->> 0, (o ->> 1)::numeric, oi);
            oi := oi + 1;
          end loop;
        end loop;
      end loop;
    end loop;
  end loop;
end $$;

-- ─── Rewards ────────────────────────────────────────────────────────────────
insert into public.reward_rules (version, points_per_real, expiry_months, redeem_value_cents_per_point, min_points_redeem,
  max_points_pct_order, valid_from)
values ('1.0', 1, 12, 1, 500, 50, '2026-12-01T00:00:00-03:00')
on conflict (version) do nothing;

insert into public.reward_tiers (name, min_points_12m, multiplier, free_deliveries_month, free_delivery_min_order, points_expire,
  benefits, color, position) values
  ('Bronze', 0, 1, 0, null, true, '["1 ponto a cada R$ 1", "Acesso ao catálogo de prêmios", "Missões mensais"]', '#C8A27A', 0),
  ('Prata', 1000, 1.25, 1, null, true, '["1,25 ponto a cada R$ 1", "1 entrega grátis por mês", "Cupons de aniversário"]', '#D5D9D2', 1),
  ('Ouro', 3000, 1.5, 2, null, true,
   '["1,5 ponto a cada R$ 1", "2 entregas grátis por mês", "Ofertas exclusivas de restaurantes", "Prioridade em turnos de motoboy"]', '#E9C46A', 2),
  ('Black', 8000, 2, null, 40, false,
   '["2 pontos a cada R$ 1", "Entregas grátis no Food acima de R$ 40", "Pontos não expiram", "Suporte prioritário"]', '#131713', 3)
on conflict (name) do nothing;

insert into public.reward_prizes (category, name, partner_restaurant_id, partner_name, description, points_cost, conditions,
  validity_days, benefit, stock, position)
select v.category, v.name, (select id from public.restaurants where slug = v.slug), v.partner, v.description, v.cost,
  v.conditions, v.days, v.benefit, v.stock, v.pos
from (values
  ('comida', 'Brasa Clássico', 'brasa-burger', 'Brasa Burger',
   'Pão brioche, blend de 160 g, cheddar, cebola caramelizada e molho da casa. Retire ou receba em casa.', 1200,
   array['Válido para 1 unidade, sem adicionais.', 'Taxa de entrega cobrada à parte, salvo benefício do nível.',
         'Não acumula com outras promoções do restaurante.'], 30, null::jsonb, null::int, 0),
  ('comida', 'Pizza grande Calabresa', 'bella-pizza', 'Bella Pizza',
   'Pizza grande de 8 fatias com calabresa, cebola e azeitonas, assada em forno a lenha.', 2600,
   array['Sabor Calabresa ou Muçarela.', 'Borda recheada não inclusa.', 'Disponível de terça a domingo, das 18h às 23h.'], 30, null, null, 1),
  ('comida', 'Açaí 500 ml', 'acai-da-praca', 'Açaí da Praça', 'Açaí cremoso de 500 ml com até 3 complementos à sua escolha.', 900,
   array['Até 3 complementos simples.', 'Complementos premium cobrados à parte.'], 30, null, null, 2),
  ('entregas', 'Entrega grátis', null, 'MotoFreela', 'Uma entrega Express ou do Food sem taxa, em qualquer horário.', 400,
   array['Até 8 km de distância.', 'Aplicado automaticamente no checkout.'], 60, '{"type":"frete","max_km":8}', null, 3),
  ('cupons', 'R$ 15 off no Food', null, 'MotoFreela', 'Desconto de R$ 15 em qualquer restaurante do MotoFreela Food.', 700,
   array['Pedido mínimo de R$ 50.', 'Um cupom por pedido.'], 45, '{"type":"valor","value":15,"min_order":50}', null, 4),
  ('produtos', 'Garrafa térmica MotoFreela', null, 'Loja MotoFreela',
   'Garrafa térmica de aço inox, 750 ml, grafite com a logo MotoFreela. Mantém gelado por 24 h.', 3500,
   array['Entrega grátis por motoboy parceiro.', 'Sujeito à disponibilidade de estoque.'], 15, null, 50, 5)
) as v(category, name, slug, partner, description, cost, conditions, days, benefit, stock, pos)
where not exists (select 1 from public.reward_prizes p where p.name = v.name);

insert into public.reward_missions (title, description, icon, goal, metric, reward_points, period, position)
select * from (values
  ('Primeiro pedido', 'Faça seu primeiro pedido no Food', 'Flag', 1, 'primeiro_pedido', 200, 'unica', 0),
  ('Cliente de casa', 'Conclua 5 pedidos este mês', 'Repeat', 5, 'pedidos', 300, 'mensal', 1),
  ('Explorador', 'Peça em 3 restaurantes diferentes', 'Store', 3, 'restaurantes_distintos', 250, 'mensal', 2),
  ('Traga um amigo', 'Indique um amigo que faça um pedido', 'UserPlus', 1, 'indicacoes', 500, 'mensal', 3),
  ('Fim de semana', 'Peça 2 vezes entre sexta e domingo', 'CalendarDays', 2, 'fim_de_semana', 150, 'mensal', 4)
) as v(title, description, icon, goal, metric, reward_points, period, position)
where not exists (select 1 from public.reward_missions m where m.title = v.title);

insert into public.reward_coupons (code, description, type, value, min_order, first_order_only, restricted) values
  ('PRIMEIRA10', '10% no primeiro pedido do Food', 'percentual', 10, 0, true, false),
  ('INDICACAO10', 'R$ 10 no primeiro pedido para quem foi indicado', 'valor', 10, 20, true, true)
on conflict (code) do nothing;
