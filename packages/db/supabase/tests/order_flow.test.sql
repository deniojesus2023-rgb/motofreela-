-- MotoFreela · teste do fluxo de pedido (Etapa 4) como a cliente Juliana. Tudo é desfeito no fim.
-- Uso: execute como postgres; depois `select * from mf_tests.order_flow();`.
create schema if not exists mf_tests;

create or replace function mf_tests.order_flow()
returns table (n int, teste text, ok boolean, detalhe text)
language plpgsql
set search_path = ''
as $$
declare
  res text[] := '{}';
  JU constant uuid := '00000000-0000-4000-a002-000000000001';
  CASA constant uuid := '00000000-0000-4000-b003-000000000001';
  o public.orders;
  r jsonb;
  seen text[] := '{}';
  i int;
  v bigint;
  code text;
begin
  begin
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated', 'user_role', 'cliente')::text, true);

    o := public.create_express_order(
      jsonb_build_object('address_id', CASA),
      jsonb_build_object('street', 'Av. Pará de Minas', 'number', '1.420', 'district', 'Vila Vitória', 'lat', -20.0059, 'lng', -44.4092),
      'documentos', 'M', 'Marcos Lima', '+5531998124410', 'Envelope lacrado', 'pix');
    res := res || format('Pedido criado já buscando, com preço do servidor|%s|%s · %s km · R$ %s', o.status = 'buscando', o.code, o.distance_km, o.price_total);
    res := res || format('Total = base + distância + taxas + serviço|%s|%s', o.price_total = o.price_base + o.price_distance + o.price_fees + o.price_service + o.price_night, o.price_total);
    res := res || format('Pix aprovado pelo pagamento simulado|%s|%s', o.payment_status = 'pago', o.payment_status);
    code := public.get_security_code(o.id);
    res := res || format('Cliente vê o código de segurança|%s|%s', code ~ '^\d{4}$', 'código de 4 dígitos');

    -- O simulador espera 20 s por um parceiro real; no teste, "envelhece" a busca.
    perform set_config('role', 'postgres', true);
    update public.order_events set created_at = now() - interval '30 seconds' where order_id = o.id;
    perform set_config('role', 'authenticated', true);
    for i in 1..30 loop
      r := public.dev_simulate_step(o.id);
      if not (r ->> 'status' = any (seen)) then seen := seen || (r ->> 'status'); end if;
      exit when r ->> 'status' in ('entregue', 'sem_profissionais');
    end loop;
    res := res || format('Simulação passa por todas as etapas até entregar|%s|%s (%s passos)',
      seen = array['aceita', 'a_caminho_retirada', 'coletado', 'em_transito', 'entregue'], array_to_string(seen, ' → '), i);
    select * into o from public.orders where id = o.id;
    select count(*) into v from public.order_events where order_id = o.id;
    res := res || format('Linha do tempo gravada em order_events|%s|%s eventos', v = 7, v);
    select count(*) into v from public.proof_of_delivery where order_id = o.id;
    res := res || format('Comprovante de entrega criado|%s|%s', v = 1, v);
    select count(*) into v from public.couriers where profile_id = o.courier_id;
    res := res || format('Cliente vê o motoboy do pedido|%s|%s', v = 1, v);

    insert into public.ratings (order_id, from_profile, to_profile, stars, tags, comment)
    values (o.id, JU, o.courier_id, 5, '{Pontual}', 'Ótimo');
    res := res || 'Cliente avalia o motoboy depois da entrega|true|5 estrelas'::text;

    -- Sem ninguém online: sem_profissionais e depois bônus.
    perform set_config('role', 'postgres', true);
    update public.couriers set online = false;
    perform set_config('role', 'authenticated', true);
    o := public.create_express_order(jsonb_build_object('address_id', CASA), jsonb_build_object('address_id', '00000000-0000-4000-b003-000000000002'),
      'compras', 'P', 'Juliana Silva', null, null, 'dinheiro');
    r := public.dev_simulate_step(o.id);
    res := res || format('Sem motoboys online vira "sem profissionais"|%s|%s', r ->> 'status' = 'sem_profissionais', r ->> 'status');
    o := public.add_order_bonus(o.id, 4);
    res := res || format('Bônus de R$ 4 soma ao total e volta a buscar|%s|%s · R$ %s (bônus %s)', o.status = 'buscando' and o.price_bonus = 4, o.status, o.price_total, o.price_bonus);
    res := res || format('Dinheiro fica pendente até a entrega|%s|%s', o.payment_status = 'pendente', o.payment_status);
    begin
      perform public.create_express_order(jsonb_build_object('address_id', '00000000-0000-4000-b003-000000000005'),
        jsonb_build_object('address_id', CASA), 'outros', 'P', 'X', null, null, 'pix');
      res := res || 'Não usa endereço de outra pessoa|false|criou'::text;
    exception when others then
      res := res || format('Não usa endereço de outra pessoa|true|%s', sqlerrm);
    end;
    select count(*) into v from public.search_places('coronel');
    res := res || format('Busca de endereço acha "coronel"|%s|%s resultados', v >= 1, v);

    raise exception 'mf_rollback';
  exception when raise_exception then
    if sqlerrm <> 'mf_rollback' then raise; end if;
  end;
  return query select (row_number() over ())::int, split_part(x, '|', 1), split_part(x, '|', 2)::boolean, split_part(x, '|', 3)
    from unnest(res) x;
end $$;
revoke all on function mf_tests.order_flow() from public;

select * from mf_tests.order_flow() order by n;
