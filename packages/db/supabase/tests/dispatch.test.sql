-- MotoFreela · teste do despacho de ofertas e da execução pelo parceiro (Etapa 5). Tudo é desfeito no fim.
-- Uso: execute como postgres; depois `select * from mf_tests.dispatch();`.
create schema if not exists mf_tests;

create or replace function mf_tests.dispatch()
returns table (n int, teste text, ok boolean, detalhe text)
language plpgsql
set search_path = ''
as $$
declare
  res text[] := '{}';
  JU constant uuid := '00000000-0000-4000-a002-000000000001';
  CASA constant uuid := '00000000-0000-4000-b003-000000000001';
  o public.orders;
  o2 public.orders;
  offers uuid[];
  couriers uuid[];
  f public.order_offers;
  v bigint;
  code text;
  r jsonb;
  d jsonb;
  st text;
begin
  begin
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);
    o := public.create_express_order(jsonb_build_object('address_id', CASA),
      jsonb_build_object('street', 'Av. Pará de Minas', 'number', '1.420', 'district', 'Vila Vitória', 'lat', -20.0059, 'lng', -44.4092),
      'documentos', 'M', 'Marcos Lima', '+5531998124410', null, 'dinheiro');
    perform set_config('role', 'postgres', true);
    select array_agg(id order by distance_km), array_agg(courier_id order by distance_km) into offers, couriers
      from public.order_offers where order_id = o.id and response is null;
    res := res || format('Pedido novo é oferecido a 3 parceiros livres|%s|%s ofertas', coalesce(array_length(offers, 1), 0) = 3, coalesce(array_length(offers, 1), 0));
    select count(*) into v from public.notifications where template = 'nova_entrega' and payload ->> 'order_id' = o.id::text;
    res := res || format('Cada oferta gera mensagem de WhatsApp (simulada)|%s|%s mensagens', v = 3, v);
    select count(*) into v from public.order_offers where order_id = o.id and courier_id = '00000000-0000-4000-a001-000000000001';
    res := res || format('Parceiro ocupado (Rafael, em entrega) não recebe|%s|%s', v = 0, v);

    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', couriers[1], 'role', 'authenticated')::text, true);
    f := public.respond_offer(offers[1], false);
    res := res || format('Parceiro recusa sem penalidade|%s|%s', f.response = 'recusada', f.response);
    perform set_config('request.jwt.claims', json_build_object('sub', couriers[2], 'role', 'authenticated')::text, true);
    d := public.courier_dashboard();
    res := res || format('Painel mostra a oferta aberta|%s|%s abertas', (d ->> 'ofertas_abertas')::int >= 1, d ->> 'ofertas_abertas');
    f := public.respond_offer(offers[2], true);
    select * into o from public.orders where id = o.id;
    res := res || format('Aceite atribui o pedido ao parceiro|%s|%s', o.status = 'aceita' and o.courier_id = couriers[2], o.status);
    perform set_config('role', 'postgres', true);
    select x.response::text into st from public.order_offers x where x.id = offers[3];
    res := res || format('As outras ofertas saem do ar|%s|%s', st = 'expirada', st);
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', couriers[3], 'role', 'authenticated')::text, true);
    begin
      perform public.respond_offer(offers[3], true);
      res := res || 'Segundo aceite é recusado|false|aceitou'::text;
    exception when others then
      res := res || format('Segundo aceite é recusado|true|%s', sqlerrm);
    end;

    perform set_config('request.jwt.claims', json_build_object('sub', couriers[2], 'role', 'authenticated')::text, true);
    perform public.transition_order(o.id, 'a_caminho_retirada');
    perform public.transition_order(o.id, 'coletado');
    perform public.transition_order(o.id, 'em_transito');
    perform set_config('role', 'postgres', true);
    select private.decrypt_text(code_encrypted) into code from public.order_secrets where order_id = o.id;
    perform set_config('role', 'authenticated', true);
    r := public.verify_security_code(o.id, code);
    res := res || format('Código certo libera a conclusão|%s|%s', (r ->> 'ok')::boolean, r);
    insert into public.proof_of_delivery (order_id, received_by) values (o.id, 'Marcos Lima');
    o := public.transition_order(o.id, 'entregue');
    res := res || format('Entrega concluída pelo parceiro|%s|%s', o.status = 'entregue', o.status);
    res := res || format('Dinheiro vira pago na entrega|%s|%s', o.payment_status = 'pago', o.payment_status);
    d := public.courier_dashboard();
    res := res || format('Ganho entra na carteira de hoje|%s|R$ %s hoje', (d ->> 'hoje')::numeric >= o.courier_amount, d ->> 'hoje');

    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);
    o2 := public.create_express_order(jsonb_build_object('address_id', CASA), jsonb_build_object('address_id', '00000000-0000-4000-b003-000000000002'),
      'compras', 'P', 'Juliana', null, null, 'pix');
    perform set_config('role', 'postgres', true);
    update public.order_offers set expires_at = now() - interval '1 second' where order_id = o2.id and response is null;
    perform public.expire_offers();
    select count(*) into v from public.order_offers where order_id = o2.id and response is null;
    select * into o2 from public.orders where id = o2.id;
    res := res || format('Ofertas vencidas chamam a próxima leva|%s|%s novas · %s vencidas', v >= 1 and o2.expired_offers = 3, v, o2.expired_offers);
    update public.order_offers set expires_at = now() - interval '1 second' where order_id = o2.id and response is null;
    perform public.expire_offers();
    select * into o2 from public.orders where id = o2.id;
    res := res || format('Depois de 5 sem aceite → sem profissionais|%s|%s (%s vencidas)', o2.status = 'sem_profissionais', o2.status, o2.expired_offers);
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);
    o2 := public.transition_order(o2.id, 'cancelada', 'Desisti');
    res := res || format('Cancelado com Pix pago vira estornado|%s|%s', o2.payment_status = 'estornado', o2.payment_status);

    raise exception 'mf_rollback';
  exception when raise_exception then
    if sqlerrm <> 'mf_rollback' then raise; end if;
  end;
  return query select (row_number() over ())::int, split_part(x, '|', 1), split_part(x, '|', 2)::boolean, split_part(x, '|', 3)
    from unnest(res) x;
end $$;
revoke all on function mf_tests.dispatch() from public;

select * from mf_tests.dispatch() order by n;
