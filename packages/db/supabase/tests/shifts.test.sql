-- MotoFreela · teste da contratação por turno (Etapa 6). Tudo é desfeito no fim.
-- Uso: execute como postgres; depois `select * from mf_tests.shifts();`.
create schema if not exists mf_tests;

create or replace function mf_tests.shifts()
returns table (n int, teste text, ok boolean, detalhe text)
language plpgsql
set search_path = ''
as $$
declare
  res text[] := '{}';
  JU constant uuid := '00000000-0000-4000-a002-000000000001';
  PM constant uuid := '00000000-0000-4000-a001-000000000002';
  CASA constant uuid := '00000000-0000-4000-b003-000000000001';
  d date := (now() at time zone 'America/Sao_Paulo')::date + 5;
  q jsonb;
  s public.shifts;
  s2 public.shifts;
  f public.order_offers;
  v bigint;
  cp public.courier_pricing;
begin
  begin
    select * into cp from public.courier_pricing where courier_id = PM;
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);

    q := public.quote_shift(PM, '08:00', '14:00', true);
    res := res || format('Orçamento soma profissional + extras + combustível + por entrega + taxa|%s|%s',
      (q ->> 'total')::numeric = (q ->> 'courier_amount')::numeric + (q ->> 'extra_amount')::numeric + (q ->> 'fuel_amount')::numeric
        + (q ->> 'per_delivery_amount')::numeric + (q ->> 'fees')::numeric, q ->> 'total');
    res := res || format('Horas além do turno viram horas adicionais|%s|%s h extra (turno de %s h)',
      (q ->> 'extra_hours')::int = greatest(0, 6 - cp.shift_hours), q ->> 'extra_hours', cp.shift_hours);

    s := public.create_shift(PM, d, '08:00', '14:00', jsonb_build_object('address_id', CASA), true, 'Entregas da manhã');
    res := res || format('Proposta criada aguardando, com prazo de até 10 min|%s|%s · responde até %s',
      s.status = 'aguardando' and s.respond_by <= now() + interval '10 minutes', s.status, to_char(s.respond_by at time zone 'America/Sao_Paulo', 'HH24:MI'));
    res := res || format('Preço do turno gravado pelo servidor|%s|R$ %s', s.total = (q ->> 'total')::numeric, s.total);
    perform set_config('role', 'postgres', true);
    select count(*) into v from public.notifications where profile_id = PM and template = 'nova_oportunidade_turno' and payload ->> 'shift_id' = s.id::text;
    perform set_config('role', 'authenticated', true);
    res := res || format('Profissional recebe a oportunidade (WhatsApp simulado)|%s|%s', v = 1, v);
    begin
      perform public.create_shift(PM, (now() at time zone 'America/Sao_Paulo')::date - 1, '08:00', '10:00', jsonb_build_object('address_id', CASA));
      res := res || 'Não marca turno no passado|false|criou'::text;
    exception when others then
      res := res || format('Não marca turno no passado|true|%s', sqlerrm);
    end;

    -- O profissional aceita.
    perform set_config('request.jwt.claims', json_build_object('sub', PM, 'role', 'authenticated')::text, true);
    select * into f from public.order_offers where shift_id = s.id;
    f := public.respond_offer(f.id, true);
    select * into s from public.shifts where id = s.id;
    res := res || format('Aceite confirma o turno|%s|%s', s.status = 'confirmado', s.status);
    select count(*) into v from public.courier_availability where shift_id = s.id and kind = 'bloqueado';
    res := res || format('Horário fica reservado na agenda|%s|%s', v = 1, v);
    res := res || format('Próximo trabalho aparece no Início do parceiro|%s|%s',
      public.courier_next_shift() is not null, public.courier_next_shift() ->> 'quem');
    begin
      delete from public.courier_availability where shift_id = s.id;
      get diagnostics v = row_count;
      res := res || format('Parceiro não apaga a reserva do turno|%s|%s apagadas', v = 0, v);
    end;

    -- Conflito para outro cliente no mesmo horário.
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);
    begin
      perform public.create_shift(PM, d, '10:00', '12:00', jsonb_build_object('address_id', CASA));
      res := res || 'Não aceita proposta em horário já reservado|false|criou'::text;
    exception when others then
      res := res || format('Não aceita proposta em horário já reservado|true|%s', sqlerrm);
    end;

    -- Recusa e cancelamento.
    s2 := public.create_shift(PM, d, '18:00', '22:00', jsonb_build_object('address_id', CASA));
    perform set_config('request.jwt.claims', json_build_object('sub', PM, 'role', 'authenticated')::text, true);
    select * into f from public.order_offers where shift_id = s2.id;
    perform public.respond_offer(f.id, false);
    select * into s2 from public.shifts where id = s2.id;
    res := res || format('Recusa devolve o turno como recusado|%s|%s · %s', s2.status = 'recusado', s2.status, s2.cancel_reason);
    begin
      perform public.cancel_shift(s.id, null);
      res := res || 'Parceiro precisa de motivo para cancelar|false|cancelou'::text;
    exception when others then
      res := res || format('Parceiro precisa de motivo para cancelar|true|%s', sqlerrm);
    end;
    perform set_config('request.jwt.claims', json_build_object('sub', JU, 'role', 'authenticated')::text, true);
    s2 := public.create_shift(PM, d, '18:00', '22:00', jsonb_build_object('address_id', CASA));
    s2 := public.cancel_shift(s2.id);
    select count(*) into v from public.order_offers where shift_id = s2.id and response is null;
    res := res || format('Cliente cancela proposta e a oferta é encerrada|%s|%s, ofertas abertas: %s', s2.status = 'cancelado' and v = 0, s2.status, v);

    -- Fim do turno: conclui e credita.
    perform set_config('role', 'postgres', true);
    update public.shifts set date = (now() at time zone 'America/Sao_Paulo')::date - 1 where id = s.id;
    perform public.complete_shifts();
    select * into s from public.shifts where id = s.id;
    select count(*) into v from public.wallet_entries where shift_id = s.id and kind = 'ganho'
      and amount = s.courier_amount + s.extra_amount + s.fuel_amount + s.per_delivery_amount;
    res := res || format('Turno terminado vira concluído e credita o parceiro|%s|%s · lançamentos: %s', s.status = 'concluido' and v = 1, s.status, v);

    raise exception 'mf_rollback';
  exception when raise_exception then
    if sqlerrm <> 'mf_rollback' then raise; end if;
  end;
  return query select (row_number() over ())::int, split_part(x, '|', 1), split_part(x, '|', 2)::boolean, split_part(x, '|', 3)
    from unnest(res) x;
end $$;
