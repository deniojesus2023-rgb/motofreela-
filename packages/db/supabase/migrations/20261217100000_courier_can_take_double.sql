-- Correção: dispatch_order chama courier_can_take com lat/lng em double precision
-- (coordenadas do endereço), mas a função só existia com numeric e o Postgres não
-- converte sozinho. Resultado: "Procurar motoboy" falhava. Esta versão aceita double
-- precision e repassa para a original.
create or replace function private.courier_can_take(
  p_courier uuid,
  p_lat double precision,
  p_lng double precision
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.courier_can_take(p_courier, p_lat::numeric, p_lng::numeric);
$$;

revoke all on function private.courier_can_take(uuid, double precision, double precision)
  from public, anon, authenticated;
