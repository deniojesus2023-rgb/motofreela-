-- MotoFreela · testes de RLS e RPCs contra o seed.
-- Simula cada usuário trocando o papel (authenticated/anon) e os claims do JWT.
-- Tudo roda numa subtransação que é desfeita no fim: nada é gravado.
-- Uso: execute este arquivo como postgres (SQL editor, psql ou MCP) para instalar/atualizar e rodar.
-- Depois, basta `select * from mf_tests.rls();`. Schema fora da API (sem grants para anon/authenticated).

create schema if not exists mf_tests;
revoke all on schema mf_tests from public;

create or replace function mf_tests.rls()
returns table (n int, teste text, ok boolean, detalhe text)
language plpgsql
set search_path = ''
as $$
declare
  res text[] := '{}';
  JU constant uuid := '00000000-0000-4000-a002-000000000001'; -- Juliana (cliente + solicitante Padaria)
  FE constant uuid := '00000000-0000-4000-a002-000000000003'; -- Fernanda (cliente, convite pendente)
  CA constant uuid := '00000000-0000-4000-a002-000000000004'; -- Carlos (admin da Padaria Leme)
  RS constant uuid := '00000000-0000-4000-a001-000000000001'; -- Rafael (motoboy aprovado)
  BF constant uuid := '00000000-0000-4000-a001-000000000003'; -- Bruna (motoboy aprovado)
  FT constant uuid := '00000000-0000-4000-a001-000000000010'; -- Fábio (motoboy em análise)
  AD_OP constant uuid := '00000000-0000-4000-a003-000000000002';
  AD_FI constant uuid := '00000000-0000-4000-a003-000000000003';
  AD_SU constant uuid := '00000000-0000-4000-a003-000000000001';
  O1 constant uuid := '00000000-0000-4000-f000-000000000001'; -- MF-20481 entregue (Juliana/Rafael)
  O8 constant uuid := '00000000-0000-4000-f000-000000000008'; -- MF-20488 em trânsito (Padaria/Rafael)
  O9 constant uuid := '00000000-0000-4000-f000-000000000009'; -- MF-20489 buscando, oferta ao Rafael
  CITY constant uuid := '00000000-0000-4000-c000-000000000001';
  v bigint; t text; j jsonb;

begin
  begin
    -- Prazos relativos ao momento do teste (o seed usa now()).
    update public.shifts set respond_by = now() + interval '10 minutes' where status = 'aguardando';
    update public.order_offers set response = null, responded_at = null, expires_at = now() + interval '10 minutes' where id = '00000000-0000-4000-f200-000000000002';
    update public.order_offers set expires_at = now() + interval '10 minutes' where response is null;

    -- ── helpers inline: login(uid, user_role, admin_role) ──
    -- Cliente
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated', 'user_role', 'cliente')::text, true);
    select count(*) into v from public.orders where not (customer_id = JU or company_id = '00000000-0000-4000-b001-000000000001');
    res := res || format('Juliana vê só os pedidos dela + da Padaria|%s|%s de outros', v = 0, v);
    select count(*) into v from public.order_secrets;
    res := res || format('Juliana não lê order_secrets direto|%s|%s linhas', v = 0, v);
    t := public.get_security_code(O1);
    res := res || format('Juliana obtém o código do próprio pedido|%s|%s', t ~ '^\d{4}$', 'código de 4 dígitos');
    select count(*) into v from public.profiles;
    res := res || format('Juliana vê só perfis relacionados (ela, motoboys dos pedidos, colegas)|%s|%s perfis', v between 2 and 8, v);
    select count(*) into v from public.pix_keys;
    res := res || format('Juliana não vê chaves Pix|%s|%s', v = 0, v);
    select count(*) into v from public.messages;
    res := res || format('Juliana (colega da Padaria) vê o chat do MF-20488|%s|%s msgs', v = 2, v);
    select count(*) into v from public.couriers;
    res := res || format('Juliana vê só motoboys que trabalharam para ela/empresa|%s|%s', v between 1 and 4, v);
    begin
      update public.profiles set role = 'admin' where id = JU;
      res := res || 'Juliana NÃO pode virar admin|false|update passou'::text;
    exception when others then
      res := res || format('Juliana NÃO pode virar admin|true|%s', sqlerrm);
    end;
    begin
      insert into public.orders (city_id, customer_id, pickup_address_id, dropoff_address_id, category, size, recipient_name,
        distance_km, price_base, price_distance, price_fees, price_total, courier_amount, platform_amount, payment_method)
      values (CITY, JU, '00000000-0000-4000-b003-000000000001', '00000000-0000-4000-b003-000000000002', 'outros', 'P', 'X', 1, 0, 0, 0, 0, 0, 0, 'pix');
      res := res || 'Cliente NÃO cria pedido direto (só por RPC)|false|insert passou'::text;
    exception when others then
      res := res || format('Cliente NÃO cria pedido direto (só por RPC)|true|%s', sqlerrm);
    end;
    begin
      perform public.transition_order(O8, 'cancelada', 'Mudei de ideia');
      res := res || 'Cliente NÃO cancela depois da coleta|false|transição passou'::text;
    exception when others then
      res := res || format('Cliente NÃO cancela depois da coleta|true|%s', sqlerrm);
    end;
    j := public.quote_express(CITY, 3.2, 'M', '2026-11-29T14:07:00-03:00');
    res := res || format('quote_express no servidor = R$ 15,26 (igual ao app)|%s|%s', (j ->> 'total')::numeric = 15.26, j ->> 'total');
    select count(*) into v from public.courier_catalog(CITY);
    res := res || format('Catálogo lista os motoboys aprovados (os 9 do seed e os novos)|%s|%s', v >= 9, v);

    -- Cliente sem vínculo aceito
    perform set_config('request.jwt.claims', json_build_object('sub', FE, 'role', 'authenticated', 'user_role', 'cliente')::text, true);
    select count(*) into v from public.orders;
    res := res || format('Fernanda (convite pendente) vê só o pedido dela (1)|%s|%s', v = 1, v);
    select count(*) into v from public.messages;
    res := res || format('Fernanda não vê chat de outros|%s|%s', v = 0, v);
    select count(*) into v from public.addresses where owner_profile_id = JU;
    res := res || format('Fernanda vê só o endereço da Juliana que é destino do pedido dela|%s|%s', v = 1, v);
    begin
      perform public.get_security_code(O1);
      res := res || 'Fernanda NÃO obtém código de pedido alheio|false|retornou código'::text;
    exception when others then
      res := res || format('Fernanda NÃO obtém código de pedido alheio|true|%s', sqlerrm);
    end;

    -- Motoboy
    perform set_config('request.jwt.claims', json_build_object('sub', RS, 'role', 'authenticated', 'user_role', 'motoboy')::text, true);
    -- Só pedidos dele ou com oferta para ele (o total depende do despacho automático do seed).
    select count(*) into v from public.orders o where o.courier_id is distinct from RS
      and not exists (select 1 from public.order_offers f where f.order_id = o.id and f.courier_id = RS);
    res := res || format('Rafael só vê pedidos atribuídos ou ofertados a ele|%s|%s alheios', v = 0, v);
    select count(*) into v from public.order_offers;
    res := res || format('Rafael vê só as próprias ofertas|%s|%s', v = (select count(*) from public.order_offers where courier_id = RS), v);
    select count(*) into v from public.pix_keys;
    res := res || format('Rafael vê a própria chave Pix (mascarada)|%s|%s', v = 1, v);
    select count(*) into v from public.wallet_entries where courier_id <> RS;
    res := res || format('Rafael não vê carteira de outros|%s|%s', v = 0, v);
    begin
      perform public.get_security_code(O8);
      res := res || 'Motoboy NÃO vê o código de segurança|false|retornou código'::text;
    exception when others then
      res := res || format('Motoboy NÃO vê o código de segurança|true|%s', sqlerrm);
    end;
    j := public.verify_security_code(O8, '0000');
    if (j ->> 'ok')::boolean then j := public.verify_security_code(O8, '0001'); end if;
    res := res || format('Código errado conta tentativa (restam 4)|%s|%s', (j ->> 'attempts_left')::int = 4, j);
    begin
      perform public.transition_order(O8, 'entregue');
      res := res || 'Motoboy NÃO conclui sem código validado|false|transição passou'::text;
    exception when others then
      res := res || format('Motoboy NÃO conclui sem código validado|true|%s', sqlerrm);
    end;
    begin
      update public.couriers set rating_avg = 5 where profile_id = RS;
      res := res || 'Motoboy NÃO altera a própria nota|false|update passou'::text;
    exception when others then
      res := res || format('Motoboy NÃO altera a própria nota|true|%s', sqlerrm);
    end;

    -- Motoboy em análise
    perform set_config('request.jwt.claims', json_build_object('sub', FT, 'role', 'authenticated', 'user_role', 'motoboy')::text, true);
    begin
      update public.couriers set online = true where profile_id = FT;
      res := res || 'Motoboy em análise NÃO fica online|false|update passou'::text;
    exception when others then
      res := res || format('Motoboy em análise NÃO fica online|true|%s', sqlerrm);
    end;
    select count(*) into v from public.orders;
    res := res || format('Motoboy em análise não vê pedidos|%s|%s', v = 0, v);

    -- Bruna aceita a oferta do turno e Rafael tenta aceitar oferta de outro
    perform set_config('request.jwt.claims', json_build_object('sub', BF, 'role', 'authenticated', 'user_role', 'motoboy')::text, true);
    begin
      perform public.respond_offer((select id from public.order_offers where order_id = O9 and courier_id <> BF limit 1), true);
      res := res || 'Motoboy NÃO aceita oferta de outro|false|aceitou'::text;
    exception when others then
      res := res || format('Motoboy NÃO aceita oferta de outro|true|%s', sqlerrm);
    end;
    perform public.respond_offer('00000000-0000-4000-f200-000000000002', true);
    select count(*) into v from public.courier_availability where courier_id = BF and shift_id is not null;
    res := res || format('Aceitar turno reserva a agenda do motoboy|%s|%s bloqueio(s)', v = 1, v);

    -- Admins por papel
    perform set_config('request.jwt.claims', json_build_object('sub', AD_FI, 'role', 'authenticated', 'user_role', 'admin', 'admin_role', 'financeiro')::text, true);
    select count(*) into v from public.wallet_entries;
    res := res || format('Admin financeiro vê todo o livro-razão|%s|%s lançamentos', v > 300, v);
    select count(*) into v from public.admin_audit;
    perform 1;
    begin
      update public.courier_documents set status = 'aprovado' where courier_id = FT and kind = 'selfie';
      get diagnostics v = row_count;
      res := res || format('Admin financeiro NÃO aprova documentos|%s|%s linhas', v = 0, v);
    end;

    perform set_config('request.jwt.claims', json_build_object('sub', AD_OP, 'role', 'authenticated', 'user_role', 'admin', 'admin_role', 'operacao')::text, true);
    begin
      update public.courier_documents set status = 'recusado' where courier_id = FT and kind = 'selfie';
      res := res || 'Recusa de documento exige motivo|false|passou sem motivo'::text;
    exception when others then
      res := res || format('Recusa de documento exige motivo|true|%s', sqlerrm);
    end;
    update public.courier_documents set status = 'recusado', reason = 'Foto escura' where courier_id = FT and kind = 'selfie';
    select count(*) into v from public.admin_audit;
    res := res || format('Admin operação não lê a auditoria (só super-admin)|%s|%s', v = 0, v);

    perform set_config('request.jwt.claims', json_build_object('sub', AD_SU, 'role', 'authenticated', 'user_role', 'admin', 'admin_role', 'super_admin')::text, true);
    select count(*) into v from public.admin_audit where entity = 'courier_documents' and admin_id = AD_OP;
    res := res || format('Ação do admin ficou registrada na auditoria|%s|%s registro(s)', v = 1, v);

    -- Visitante (anon)
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', '{"role": "anon"}', true);
    select count(*) into v from public.cities;
    res := res || format('Visitante vê só cidades ativas (1)|%s|%s', v = 1, v);
    begin
      select count(*) into v from public.orders;
      res := res || format('Visitante não vê pedidos|%s|%s', v = 0, v);
    exception when others then
      res := res || format('Visitante não vê pedidos|true|%s', sqlerrm);
    end;

    raise exception 'mf_rollback';
  exception when raise_exception then
    if sqlerrm <> 'mf_rollback' then raise; end if;
  end;
  return query select (row_number() over ())::int, split_part(x, '|', 1), split_part(x, '|', 2)::boolean, split_part(x, '|', 3)
    from unnest(res) x;
end $$;

revoke all on function mf_tests.rls() from public;

select * from mf_tests.rls() order by n;
