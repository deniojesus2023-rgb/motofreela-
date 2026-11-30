-- MotoFreela · simulação: o profissional aceita a proposta de turno depois de 30 s
-- (só com a configuração simulation ligada, como dev_simulate_step).
create or replace function public.dev_simulate_shift(p_shift uuid)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shifts;
  f public.order_offers;
begin
  if not private.simulation_enabled() then
    raise exception 'Simulação desligada neste ambiente' using errcode = '42501';
  end if;
  perform public.expire_offers();
  update public.order_offers set response = 'expirada', responded_at = now()
    where shift_id = p_shift and response is null and expires_at <= now();
  select * into s from public.shifts where id = p_shift for update;
  if s.id is null or not (s.customer_id = auth.uid() or s.company_id in (select private.my_company_ids())) then
    raise exception 'Turno não encontrado' using errcode = 'P0002';
  end if;
  if s.status = 'aguardando' and s.created_at < now() - interval '30 seconds' then
    select * into f from public.order_offers where shift_id = s.id and response is null limit 1;
    if f.id is not null then
      update public.order_offers set response = 'aceita', responded_at = now() where id = f.id;
      update public.shifts set status = 'confirmado' where id = s.id returning * into s;
      insert into public.courier_availability (courier_id, date, start_time, end_time, kind, shift_id)
      values (s.courier_id, s.date, s.start_time, s.end_time, 'bloqueado', s.id);
    end if;
  end if;
  return s;
end $$;
revoke all on function public.dev_simulate_shift(uuid) from public, anon;
grant execute on function public.dev_simulate_shift(uuid) to authenticated;
