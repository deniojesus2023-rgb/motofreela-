-- MotoFreela · 0012 · create_company: coordenadas opcionais (vêm do MapsProvider na Etapa 4)
-- Sem coordenadas, o endereço usa o centro da cidade.

create or replace function public.create_company(
  p_cnpj text,
  p_legal_name text,
  p_trade_name text,
  p_street text,
  p_number text,
  p_district text,
  p_lat double precision default null,
  p_lng double precision default null,
  p_monthly_limit numeric default null
)
returns public.companies
language plpgsql
security definer
set search_path = ''
as $$
declare
  d text := regexp_replace(p_cnpj, '\D', '', 'g');
  c public.companies;
  v_city uuid;
  v_addr uuid;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro' using errcode = '42501';
  end if;
  if not public.is_valid_cnpj(d) then
    raise exception 'CNPJ inválido' using errcode = '22023';
  end if;
  if exists (select 1 from public.companies where cnpj = d) then
    raise exception 'Esta empresa já está cadastrada. Peça um convite ao administrador dela.' using errcode = '23505';
  end if;
  select coalesce(p.city_id, (select id from public.cities where active order by created_at limit 1)) into v_city
  from public.profiles p where p.id = auth.uid();

  insert into public.companies (cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by)
  values (d, trim(p_legal_name), trim(p_trade_name), v_city, p_monthly_limit, auth.uid())
  returning * into c;
  insert into public.addresses (company_id, label, street, number, district, city_id, lat, lng, is_favorite)
  values (c.id, trim(p_trade_name), trim(p_street), coalesce(nullif(trim(p_number), ''), 's/n'), trim(p_district), v_city,
    coalesce(p_lat, (select center_lat from public.cities where id = v_city)),
    coalesce(p_lng, (select center_lng from public.cities where id = v_city)), true)
  returning id into v_addr;
  update public.companies set main_address_id = v_addr where id = c.id returning * into c;

  perform set_config('mf.trusted', 'on', true);
  update public.profiles set role = 'empresa_membro' where id = auth.uid() and role = 'cliente';
  return c;
end $$;
