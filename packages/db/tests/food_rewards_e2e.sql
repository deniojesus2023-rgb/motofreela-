-- Teste de ponta a ponta do Food + Rewards no banco (não grava nada: termina com RAISE e tudo volta).
-- Rode no SQL Editor do Supabase (ou psql) e leia a linha "RESULTADO {...}" no erro final.
-- Cobre: indicação → cupom; pedido com pontos e entrega grátis do nível; loja aceita e entrega;
-- pontos pendentes → recebidos; indicador recompensado; missão; estorno ao cancelar; saldo = extrato.
do $$
declare
  ref uuid;             -- quem indica
  c uuid;               -- cliente novo (indicado)
  owner uuid;           -- dono da Brasa Burger
  r uuid;
  it uuid;
  f public.food_orders;
  f2 public.food_orders;
  x jsonb;
  res jsonb := '{}';
  ok boolean := true;
  dropoff jsonb := jsonb_build_object('street', 'Rua Teste', 'number', '1', 'district', 'Centro', 'lat', -20.003, 'lng', -44.426);
  line jsonb;
begin
  select id into r from public.restaurants where slug = 'brasa-burger';
  select profile_id into owner from public.restaurant_members where restaurant_id = r and role = 'dono' limit 1;
  select id into ref from public.profiles where role = 'cliente' and deleted_at is null and id <> owner order by created_at limit 1;
  select id into c from public.profiles where role = 'cliente' and deleted_at is null and id not in (ref, owner)
    order by created_at desc limit 1;
  if r is null or owner is null or ref is null or c is null then
    raise exception 'Faltam dados de teste (loja Brasa Burger com dono e 2 clientes)';
  end if;

  -- Ambiente controlado (só nesta transação).
  update public.profiles set created_at = now(), phone = '+5531900000099' where id = c;
  delete from public.customer_referrals where referee_id = c;
  perform set_config('mf.food', 'on', true);
  delete from public.food_orders where customer_id = c;
  update public.restaurants set is_open = true, opening_hours = '[]', store_delivers = true where id = r;
  insert into private.settings (key, value) values ('food_store_delivers_enabled', 'true')
    on conflict (key) do update set value = 'true';
  select id into it from public.menu_items where restaurant_id = r and name = 'Brasa Clássico';
  line := jsonb_build_object('item_id', it, 'qty', 2, 'option_ids', (
    select coalesce(jsonb_agg((select o.id from public.menu_options o where o.group_id = g.id order by position limit 1)), '[]')
    from public.menu_option_groups g where g.item_id = it and g.required));

  -- 1) Indicação: o indicado ganha o cupom.
  perform set_config('request.jwt.claims', json_build_object('sub', ref, 'role', 'authenticated')::text, true);
  x := public.my_customer_referral();
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  x := public.customer_referral_claim(x ->> 'code', 'aparelho-e2e');
  res := res || jsonb_build_object('indicacao', x);
  ok := ok and (x ->> 'ok')::boolean;

  -- 2) Pedido com o cupom de indicação: pontos pendentes.
  f := public.food_order_create(r, jsonb_build_array(line), dropoff, 'pix', null, 'INDICACAO10');
  x := public.my_rewards();
  res := res || jsonb_build_object('pedido', jsonb_build_object('subtotal', f.subtotal, 'cupom', f.discount_coupon,
    'total', f.total, 'pontos', f.points_earned, 'pendente', x -> 'pending'));
  ok := ok and f.discount_coupon = 10 and (x ->> 'pending')::int = f.points_earned;

  -- 3) Loja aceita, prepara, entrega com equipe própria.
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  f := public.food_order_transition(f.id, 'em_preparo', 15);
  ok := ok and f.delivery_order_id is not null;
  f := public.food_store_delivers(f.id);
  f := public.food_order_transition(f.id, 'pronto');
  f := public.food_order_transition(f.id, 'em_transito');
  f := public.food_order_transition(f.id, 'entregue');
  res := res || jsonb_build_object('entrega', jsonb_build_object('status', f.status, 'por', f.delivered_by,
    'entrega_motoboy', (select status from public.orders where id = f.delivery_order_id)));

  -- 4) Pontos recebidos, missão "Primeiro pedido" concluída e indicador recompensado.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  x := public.my_rewards();
  res := res || jsonb_build_object('cliente', jsonb_build_object('saldo', x -> 'balance', 'pendente', x -> 'pending',
    'primeiro_pedido', (select e -> 'completed_at' is not null from jsonb_array_elements(public.my_missions()) e
                        where e ->> 'metric' = 'primeiro_pedido')));
  ok := ok and (x ->> 'balance')::int = f.points_earned and (x ->> 'pending')::int = 0;
  res := res || jsonb_build_object('indicador', (select jsonb_build_object('status', status) from public.customer_referrals
    where referee_id = c));
  ok := ok and exists (select 1 from public.customer_referrals where referee_id = c and status = 'recompensado');

  -- 5) Segundo pedido usando pontos é cancelado pelo cliente: os pontos voltam.
  perform private.reward_post(c, 'ajuste', 1000, 'admin', null, 'e2e-' || gen_random_uuid(), 'Teste e2e');
  f2 := public.food_order_create(r, jsonb_build_array(line), dropoff, 'pix', null, null, null, 1000000, true);
  x := public.my_rewards();
  res := res || jsonb_build_object('segundo', jsonb_build_object('pontos_usados', f2.points_used, 'saldo_apos', x -> 'balance'));
  f2 := public.food_order_cancel(f2.id, 'Teste');
  x := public.my_rewards();
  res := res || jsonb_build_object('apos_cancelar', x -> 'balance');

  -- 6) Saldo e pendente batem com o extrato.
  ok := ok and (select sum(amount) filter (where kind <> 'pendente') from public.reward_ledger where profile_id = c) = (x ->> 'balance')::int
           and (select coalesce(sum(amount) filter (where kind = 'pendente'), 0) from public.reward_ledger where profile_id = c) = (x ->> 'pending')::int;
  res := res || jsonb_build_object('passou', ok);
  raise exception 'RESULTADO %', res;
end $$;
