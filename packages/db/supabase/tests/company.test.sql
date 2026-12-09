-- MotoFreela · teste do modo empresa, agendamento e recorrência (Etapa 8). Tudo é desfeito no fim.
-- Uso: execute como postgres; depois `select * from mf_tests.company();`.
create schema if not exists mf_tests;

create or replace function mf_tests.company()
returns table (n int, teste text, ok boolean, detalhe text)
language plpgsql
set search_path = ''
as $$
declare
  res text[] := '{}';
  CA constant uuid := '00000000-0000-4000-a002-000000000004';
  JU constant uuid := '00000000-0000-4000-a002-000000000001';
  PADARIA constant uuid := '00000000-0000-4000-b001-000000000001';
  LOJA constant uuid := '00000000-0000-4000-b002-000000000001';
  dest jsonb := jsonb_build_object('street', 'Av. Pará de Minas', 'number', '1.420', 'district', 'Vila Vitória', 'lat', -20.0059, 'lng', -44.4092);
  o public.orders;
  t public.orders;
  d jsonb;
  v bigint;
  ts timestamptz;
begin
  begin
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', CA, 'role', 'authenticated')::text, true);

    o := public.create_express_order(jsonb_build_object('address_id', LOJA), dest, 'compras', 'M', 'Cliente da padaria', null, null, 'faturado', PADARIA);
    res := res || format('Pedido da empresa faturado sai buscando|%s|%s · %s · %s', o.status = 'buscando' and o.type = 'empresa' and o.payment_status = 'autorizado', o.status, o.type, o.payment_status);
    begin
      perform public.create_express_order(jsonb_build_object('address_id', LOJA), dest, 'compras', 'M', 'X', null, null, 'faturado', null);
      res := res || 'Faturado só com empresa|false|criou'::text;
    exception when others then
      res := res || format('Faturado só com empresa|true|%s', sqlerrm);
    end;

    o := public.create_express_order(jsonb_build_object('address_id', LOJA), dest, 'documentos', 'P', 'Contador', null, null, 'faturado', PADARIA,
      now() + interval '2 hours');
    res := res || format('Entrega agendada fica pendente até a hora|%s|%s', o.status = 'pendente' and o.scheduled_for is not null, o.status);
    begin
      perform public.create_express_order(jsonb_build_object('address_id', LOJA), dest, 'documentos', 'P', 'X', null, null, 'pix', PADARIA, now() + interval '5 minutes');
      res := res || 'Agendamento precisa de antecedência|false|criou'::text;
    exception when others then
      res := res || format('Agendamento precisa de antecedência|true|%s', sqlerrm);
    end;

    t := public.create_express_order(jsonb_build_object('address_id', LOJA), dest, 'compras', 'G', 'Mercearia São José', null, null, 'faturado', PADARIA,
      now() + interval '1 day', 'FREQ=WEEKLY;BYDAY=MO,WE,FR');
    res := res || format('Recorrência vira modelo na próxima data válida|%s|%s (%s)', t.status = 'pendente' and extract(isodow from t.scheduled_for at time zone 'America/Sao_Paulo') in (1, 3, 5),
      to_char(t.scheduled_for at time zone 'America/Sao_Paulo', 'Dy DD/MM HH24:MI'), t.recurrence_rule);
    d := public.company_dashboard(PADARIA);
    res := res || format('Painel mostra próximas e entregas de hoje|%s|%s próximas · %s em andamento', jsonb_array_length(d -> 'proximas') >= 2, jsonb_array_length(d -> 'proximas'), d ->> 'em_andamento');

    -- Chega a hora: a liberação cria a ocorrência e avança o modelo.
    perform set_config('role', 'postgres', true);
    update public.orders set scheduled_for = now() + interval '5 minutes' where id in (t.id, o.id);
    ts := now() + interval '5 minutes';
    perform public.release_scheduled_orders();
    select * into o from public.orders where id = o.id;
    res := res || format('Agendada é liberada para busca na hora|%s|%s', o.status <> 'pendente', o.status);
    select count(*) into v from public.orders where parent_order_id = t.id and status <> 'pendente';
    select * into t from public.orders where id = t.id;
    res := res || format('Recorrente gera o pedido do dia e agenda o próximo|%s|%s filho(s) · próximo %s', v = 1 and t.scheduled_for > ts,
      v, to_char(t.scheduled_for at time zone 'America/Sao_Paulo', 'Dy DD/MM'));

    -- Limite do colaborador.
    update public.company_members set monthly_limit = 10 where company_id = PADARIA and profile_id = JU;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);
    -- Acima do limite o pedido não é barrado: vai para a aprovação do gestor da empresa.
    o := public.create_express_order(jsonb_build_object('address_id', LOJA), dest, 'compras', 'G', 'X', null, null, 'faturado', PADARIA);
    res := res || format('Acima do limite vai para aprovação do gestor|%s|%s', o.approval_status = 'aguardando', o.approval_status);
    d := public.company_team(PADARIA);
    res := res || format('Equipe mostra gasto e limite de cada um|%s|%s membros', jsonb_array_length(d -> 'members') >= 2, jsonb_array_length(d -> 'members'));
    begin
      update public.company_members set monthly_limit = 9999 where company_id = PADARIA and profile_id = JU;
      get diagnostics v = row_count;
      res := res || format('Colaborador não muda o próprio limite|%s|%s linhas', v = 0, v);
    end;

    raise exception 'mf_rollback';
  exception when raise_exception then
    if sqlerrm <> 'mf_rollback' then raise; end if;
  end;
  return query select (row_number() over ())::int, split_part(x, '|', 1), split_part(x, '|', 2)::boolean, split_part(x, '|', 3)
    from unnest(res) x;
end $$;
