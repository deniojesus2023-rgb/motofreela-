-- MotoFreela · teste de saque, suporte e denúncia (Etapa 7). Tudo é desfeito no fim.
-- Uso: execute como postgres; depois `select * from mf_tests.wallet_support();`.
create schema if not exists mf_tests;

create or replace function mf_tests.wallet_support()
returns table (n int, teste text, ok boolean, detalhe text)
language plpgsql
set search_path = ''
as $$
declare
  res text[] := '{}';
  RS constant uuid := '00000000-0000-4000-a001-000000000001';
  JU constant uuid := '00000000-0000-4000-a002-000000000001';
  p public.payouts;
  p2 public.payouts;
  bal numeric;
  bal2 numeric;
  r jsonb;
  v bigint;
  o uuid;
begin
  begin
    -- Garante saldo para o teste.
    insert into public.wallet_entries (courier_id, kind, amount, description) values (RS, 'ajuste', 100, 'teste');
    select id into o from public.orders where customer_id = JU and courier_id = RS limit 1;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', RS, 'role', 'authenticated')::text, true);
    select coalesce(sum(amount), 0) into bal from public.wallet_entries where courier_id = RS;

    p := public.request_payout(20);
    res := res || format('1º saque do dia é grátis e pago na hora|%s|%s · taxa R$ %s', p.status = 'pago' and p.fee = 0, p.status, p.fee);
    p2 := public.request_payout(10);
    res := res || format('2º saque do dia tem taxa|%s|taxa R$ %s', p2.fee > 0, p2.fee);
    select coalesce(sum(amount), 0) into bal2 from public.wallet_entries where courier_id = RS;
    res := res || format('Saldo desconta saques e taxa|%s|%s → %s', bal2 = bal - 30 - p2.fee, bal, bal2);
    begin
      perform public.request_payout(bal2 + 100);
      res := res || 'Não saca mais que o saldo|false|sacou'::text;
    exception when others then
      res := res || format('Não saca mais que o saldo|true|%s', sqlerrm);
    end;
    begin
      perform public.request_payout(5);
      res := res || 'Respeita o saque mínimo|false|sacou'::text;
    exception when others then
      res := res || format('Respeita o saque mínimo|true|%s', sqlerrm);
    end;
    begin
      insert into public.payouts (courier_id, pix_key_id, amount, fee, status)
      select RS, id, 999, 0, 'pago' from public.pix_keys where courier_id = RS limit 1;
      res := res || 'Parceiro não cria saque direto na tabela|false|criou'::text;
    exception when others then
      res := res || 'Parceiro não cria saque direto na tabela|true|bloqueado pela RLS'::text;
    end;

    r := public.open_ticket('pagamento', 'Saque não caiu', 'Fiz um saque e ainda não caiu.');
    select count(*) into v from public.messages where thread_id = (r ->> 'thread_id')::uuid;
    res := res || format('Chamado abre conversa com resposta do suporte|%s|%s mensagens', v = 2, v);
    insert into public.messages (thread_id, sender_id, body) values ((r ->> 'thread_id')::uuid, RS, 'Segue o comprovante.');
    res := res || 'Quem abriu responde no chamado|true|ok'::text;
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);
    select count(*) into v from public.messages where thread_id = (r ->> 'thread_id')::uuid;
    res := res || format('Outra pessoa não lê o chamado|%s|%s mensagens', v = 0, v);

    if o is not null then
      insert into public.reports (reporter_id, target_profile_id, order_id, reason, details)
      values (JU, RS, o, 'Atraso', 'Teste');
      res := res || 'Cliente denuncia o motoboy do pedido|true|ok'::text;
    end if;
    begin
      insert into public.reports (reporter_id, target_profile_id, order_id, reason)
      values (JU, '00000000-0000-4000-a001-000000000005', o, 'Outro');
      res := res || 'Não denuncia quem não participou do pedido|false|criou'::text;
    exception when others then
      res := res || format('Não denuncia quem não participou do pedido|true|%s', sqlerrm);
    end;

    raise exception 'mf_rollback';
  exception when raise_exception then
    if sqlerrm <> 'mf_rollback' then raise; end if;
  end;
  return query select (row_number() over ())::int, split_part(x, '|', 1), split_part(x, '|', 2)::boolean, split_part(x, '|', 3)
    from unnest(res) x;
end $$;
