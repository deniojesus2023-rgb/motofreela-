-- MotoFreela · 0003 · regras de negócio no banco
-- Toda mutação sensível passa por RPC `security definer` com validação explícita.

-- ─── Contexto de execução ───────────────────────────────────────────────────
/** true quando quem executa é o backend (service role, Edge Function, SQL do painel). */
create or replace function private.is_system()
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is null
    and (coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin', 'service_role'));
$$;
grant execute on function private.is_system() to authenticated;

-- ─── Vínculos com empresa ───────────────────────────────────────────────────
create or replace function private.my_company_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select company_id from public.company_members
  where profile_id = auth.uid() and accepted_at is not null;
$$;

create or replace function private.is_company_admin(p_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.company_members
    where company_id = p_company and profile_id = auth.uid() and role = 'admin' and accepted_at is not null
  );
$$;

/** Cliente dono, membro da empresa, motoboy atribuído ou com oferta, ou admin. */
create or replace function private.can_see_order(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.orders o
    where o.id = p_order and (
      o.customer_id = auth.uid()
      or o.courier_id = auth.uid()
      or (o.company_id is not null and o.company_id in (select private.my_company_ids()))
      or exists (select 1 from public.order_offers f where f.order_id = o.id and f.courier_id = auth.uid())
    )
  );
$$;

create or replace function private.can_see_shift(p_shift uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.shifts s
    where s.id = p_shift and (
      s.customer_id = auth.uid()
      or s.courier_id = auth.uid()
      or (s.company_id is not null and s.company_id in (select private.my_company_ids()))
    )
  );
$$;

/** Endereço visível: dono, empresa, ou parte de um pedido/turno visível. */
create or replace function private.can_see_address(p_address uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.addresses a
    where a.id = p_address and (
      a.owner_profile_id = auth.uid()
      or (a.company_id is not null and a.company_id in (select private.my_company_ids()))
    )
  ) or exists (
    select 1 from public.orders o
    where (o.pickup_address_id = p_address or o.dropoff_address_id = p_address) and private.can_see_order(o.id)
  ) or exists (
    select 1 from public.shifts s where s.address_id = p_address and private.can_see_shift(s.id)
  );
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'private.my_company_ids()', 'private.is_company_admin(uuid)', 'private.can_see_order(uuid)',
    'private.can_see_shift(uuid)', 'private.can_see_address(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ─── Novo usuário → perfil ──────────────────────────────────────────────────
-- O papel vem do metadata do cadastro, mas `admin` nunca é aceito por esse caminho.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role := 'cliente';
  v_phone text;
begin
  if new.raw_user_meta_data ->> 'role' in ('cliente', 'motoboy', 'empresa_membro') then
    v_role := (new.raw_user_meta_data ->> 'role')::public.user_role;
  end if;
  if new.phone is not null and new.phone ~ '^\+?55\d{10,11}$' then
    v_phone := '+' || ltrim(new.phone, '+');
  end if;

  insert into public.profiles (id, role, full_name, phone)
  values (new.id, v_role, coalesce(new.raw_user_meta_data ->> 'full_name', ''), v_phone);

  if v_role = 'motoboy' then
    insert into public.couriers (profile_id) values (new.id);
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ─── Proteções de colunas ───────────────────────────────────────────────────
-- Usuário comum edita o próprio perfil, mas não o papel.
create or replace function private.guard_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_system() or private.has_admin_role('super_admin') then
    return new;
  end if;
  if new.role is distinct from old.role or new.admin_role is distinct from old.admin_role
     or new.cpf_index is distinct from old.cpf_index or new.cpf_encrypted is distinct from old.cpf_encrypted then
    raise exception 'Papel e CPF só podem ser alterados pelo suporte' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function private.guard_profile();

-- Motoboy controla online/localização/bio; status, nota e verificação são do admin/sistema.
-- Só pode ficar online com cadastro aprovado.
create or replace function private.guard_courier()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not (private.is_system() or private.is_admin()) then
    if new.status is distinct from old.status or new.rating_avg is distinct from old.rating_avg
       or new.rating_count is distinct from old.rating_count or new.deliveries_count is distinct from old.deliveries_count
       or new.show_rate is distinct from old.show_rate or new.verified_at is distinct from old.verified_at
       or new.docs_pending is distinct from old.docs_pending then
      raise exception 'Campo controlado pela MotoFreela' using errcode = '42501';
    end if;
  end if;
  if new.online and new.status <> 'aprovado' then
    raise exception 'Cadastro ainda não aprovado: não é possível ficar online' using errcode = 'P0001';
  end if;
  if new.status in ('bloqueado', 'pendente', 'em_analise') then
    new.online := false;
  end if;
  if new.online and (new.last_lat is distinct from old.last_lat or new.last_lng is distinct from old.last_lng) then
    new.last_seen_at := now();
  end if;
  return new;
end $$;
create trigger couriers_guard before update on public.couriers
  for each row execute function private.guard_courier();

-- Documento revisado: só admin altera status/motivo.
create or replace function private.guard_document()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not (private.is_system() or private.is_admin()) then
    if tg_op = 'INSERT' and new.status <> 'enviado' then
      raise exception 'Documento novo começa como enviado' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (new.status is distinct from old.status or new.reviewer_id is distinct from old.reviewer_id
       or new.reason is distinct from old.reason or new.reviewed_at is distinct from old.reviewed_at) then
      raise exception 'Revisão de documento é feita pela MotoFreela' using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('aprovado', 'recusado') then
    new.reviewer_id := coalesce(new.reviewer_id, auth.uid());
    new.reviewed_at := now();
    if new.status = 'recusado' and coalesce(trim(new.reason), '') = '' then
      raise exception 'Informe o motivo da recusa' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger courier_documents_guard before insert or update on public.courier_documents
  for each row execute function private.guard_document();

-- ─── Preço Express (espelho de packages/core/src/pricing.ts) ────────────────
create or replace function private.current_pricing_rule(p_city uuid, p_at timestamptz default now())
returns public.pricing_rules
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.pricing_rules
  where city_id = p_city and valid_from <= p_at
  order by valid_from desc limit 1;
$$;
grant execute on function private.current_pricing_rule(uuid, timestamptz) to authenticated;

/**
 * frete = max(min_fare, base + km × per_km + taxa_tamanho) × noturno ; total = frete + taxa de serviço.
 * Valores em reais (numeric 2 casas). Mesmo resultado do quoteExpress do app.
 */
create or replace function public.quote_express(
  p_city uuid,
  p_distance_km numeric,
  p_size public.package_size,
  p_at timestamptz default now()
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.pricing_rules;
  v_tz text;
  v_km numeric := round(p_distance_km, 1);
  v_dist numeric;
  v_size numeric;
  v_raw numeric;
  v_floor numeric;
  v_hour int;
  v_night boolean;
  v_freight numeric;
  v_platform numeric;
begin
  if p_distance_km is null or p_distance_km < 0 or p_distance_km > 200 then
    raise exception 'Distância inválida' using errcode = '22023';
  end if;
  r := private.current_pricing_rule(p_city, p_at);
  if r.id is null then
    raise exception 'Cidade sem regra de preço' using errcode = 'P0002';
  end if;
  select timezone into v_tz from public.cities where id = p_city;

  v_dist := round(v_km * r.per_km, 2);
  v_size := case p_size when 'P' then r.small_fee when 'M' then r.medium_fee else r.large_fee end;
  v_raw := r.base + v_dist + v_size;
  v_floor := greatest(r.min_fare, v_raw);
  v_hour := extract(hour from p_at at time zone v_tz);
  v_night := case when r.night_start > r.night_end then v_hour >= r.night_start or v_hour < r.night_end
                  else v_hour >= r.night_start and v_hour < r.night_end end;
  v_freight := case when v_night then round(v_floor * r.night_mult, 2) else v_floor end;
  v_platform := round(v_freight * r.platform_fee_pct, 2) + r.service_fee;

  return jsonb_build_object(
    'pricing_rule_id', r.id,
    'distance_km', v_km,
    'base', r.base,
    'distance', v_dist,
    'size_fee', v_size,
    'min_fare_adjustment', v_floor - v_raw,
    'night_surcharge', v_freight - v_floor,
    'service_fee', r.service_fee,
    'freight', v_freight,
    'total', v_freight + r.service_fee,
    'courier_amount', v_freight + r.service_fee - v_platform,
    'platform_amount', v_platform,
    'is_night', v_night
  );
end $$;
revoke all on function public.quote_express(uuid, numeric, public.package_size, timestamptz) from public, anon;
grant execute on function public.quote_express(uuid, numeric, public.package_size, timestamptz) to authenticated;

/** Distância em linha reta (km). A rota real vem do MapsProvider (Edge Function). */
create or replace function public.haversine_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

-- ─── Máquina de estados (espelho de packages/core/src/orderStateMachine.ts) ─
create table private.order_transitions (
  from_status public.order_status not null,
  to_status public.order_status not null,
  actors text[] not null,
  requires_reason boolean not null default false,
  primary key (from_status, to_status)
);
insert into private.order_transitions values
  ('pendente', 'buscando', '{sistema}', false),
  ('pendente', 'cancelada', '{cliente,admin}', true),
  ('buscando', 'aceita', '{motoboy,sistema}', false),
  ('buscando', 'sem_profissionais', '{sistema}', false),
  ('buscando', 'cancelada', '{cliente,admin}', true),
  ('sem_profissionais', 'buscando', '{cliente,sistema,admin}', false),
  ('sem_profissionais', 'cancelada', '{cliente,admin,sistema}', true),
  ('aceita', 'a_caminho_retirada', '{motoboy}', false),
  ('aceita', 'cancelada', '{cliente,motoboy,admin}', true),
  ('a_caminho_retirada', 'coletado', '{motoboy}', false),
  ('a_caminho_retirada', 'cancelada', '{cliente,motoboy,admin}', true),
  ('coletado', 'em_transito', '{motoboy}', false),
  ('coletado', 'cancelada', '{motoboy,admin}', true),
  ('em_transito', 'entregue', '{motoboy,admin}', false),
  ('em_transito', 'cancelada', '{motoboy,admin}', true);

alter table public.order_secrets add column verified_at timestamptz;

/** Aplica a transição: valida ator e regra, grava evento, atualiza carimbos e carteira. */
create or replace function private.apply_transition(
  p_order public.orders,
  p_to public.order_status,
  p_actor text,
  p_reason text,
  p_lat double precision,
  p_lng double precision
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.order_transitions;
  o public.orders := p_order;
begin
  select * into t from private.order_transitions where from_status = o.status and to_status = p_to;
  if t.from_status is null then
    raise exception 'Transição inválida: % → %', o.status, p_to using errcode = 'P0001';
  end if;
  if not (p_actor = any (t.actors)) then
    raise exception 'Sem permissão para % → %', o.status, p_to using errcode = '42501';
  end if;
  if t.requires_reason and coalesce(trim(p_reason), '') = '' then
    raise exception 'Motivo obrigatório' using errcode = 'P0001';
  end if;
  if p_to = 'entregue' and p_actor = 'motoboy'
     and not exists (select 1 from public.order_secrets where order_id = o.id and verified_at is not null) then
    raise exception 'Código de segurança não validado' using errcode = 'P0001';
  end if;

  update public.orders set
    status = p_to,
    picked_up_at = case when p_to = 'coletado' then now() else picked_up_at end,
    delivered_at = case when p_to = 'entregue' then now() else delivered_at end,
    cancel_reason = case when p_to = 'cancelada' then p_reason else cancel_reason end,
    cancelled_by = case when p_to = 'cancelada' then auth.uid() else cancelled_by end,
    expired_offers = case when p_to = 'buscando' and o.status = 'sem_profissionais' then 0 else expired_offers end
  where id = o.id
  returning * into o;

  insert into public.order_events (order_id, status, actor_id, actor_kind, note, lat, lng)
  values (o.id, p_to, auth.uid(), p_actor, p_reason, p_lat, p_lng);

  if p_to = 'entregue' and o.courier_id is not null then
    insert into public.wallet_entries (courier_id, kind, amount, description, order_id)
    values (o.courier_id, 'ganho', o.courier_amount, 'Entrega ' || o.code, o.id);
    update public.couriers set deliveries_count = deliveries_count + 1 where profile_id = o.courier_id;
  end if;
  return o;
end $$;
revoke all on function private.apply_transition(public.orders, public.order_status, text, text, double precision, double precision) from public, anon, authenticated;

/** RPC única para mudar o status de um pedido. O ator é deduzido de quem chama. */
create or replace function public.transition_order(
  p_order_id uuid,
  p_to public.order_status,
  p_reason text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_actor text;
begin
  if p_to = 'aceita' then
    raise exception 'Use respond_offer para aceitar' using errcode = 'P0001';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;

  v_actor := case
    when private.is_system() then 'sistema'
    when private.is_admin() then 'admin'
    when o.courier_id = auth.uid() then 'motoboy'
    when o.customer_id = auth.uid() or (o.company_id is not null and o.company_id in (select private.my_company_ids())) then 'cliente'
  end;
  if v_actor is null then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;

  return private.apply_transition(o, p_to, v_actor, p_reason, p_lat, p_lng);
end $$;
revoke all on function public.transition_order(uuid, public.order_status, text, double precision, double precision) from public, anon;
grant execute on function public.transition_order(uuid, public.order_status, text, double precision, double precision) to authenticated;

/**
 * Resposta do motoboy a uma oferta (app ou botão do WhatsApp via backend).
 * Recusar não afeta a avaliação. Oferta vencida vira `expirada`.
 */
create or replace function public.respond_offer(p_offer_id uuid, p_accept boolean)
returns public.order_offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.order_offers;
  o public.orders;
  s public.shifts;
  c public.couriers;
begin
  select * into f from public.order_offers where id = p_offer_id for update;
  if f.id is null or not (private.is_system() or f.courier_id = auth.uid()) then
    raise exception 'Oferta não encontrada' using errcode = 'P0002';
  end if;
  if f.response is not null then
    raise exception 'Oferta já respondida' using errcode = 'P0001';
  end if;
  if f.expires_at <= now() then
    update public.order_offers set response = 'expirada', responded_at = now() where id = f.id returning * into f;
    return f;
  end if;

  if not p_accept then
    update public.order_offers set response = 'recusada', responded_at = now() where id = f.id returning * into f;
    return f;
  end if;

  select * into c from public.couriers where profile_id = f.courier_id;
  if c.status <> 'aprovado' then
    raise exception 'Cadastro não aprovado' using errcode = '42501';
  end if;

  if f.order_id is not null then
    select * into o from public.orders where id = f.order_id for update;
    if o.status <> 'buscando' or o.courier_id is not null then
      update public.order_offers set response = 'expirada', responded_at = now() where id = f.id returning * into f;
      raise exception 'Este pedido já foi aceito por outro profissional' using errcode = 'P0001';
    end if;
    update public.orders set courier_id = f.courier_id, accepted_at = now() where id = o.id returning * into o;
    perform private.apply_transition(o, 'aceita', case when private.is_system() then 'sistema' else 'motoboy' end, null, c.last_lat, c.last_lng);
    update public.order_offers set response = 'expirada', responded_at = now()
      where order_id = o.id and id <> f.id and response is null;
  else
    select * into s from public.shifts where id = f.shift_id for update;
    if s.status <> 'aguardando' or s.respond_by <= now() then
      raise exception 'Turno não está mais aguardando confirmação' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from public.shifts x
      where x.courier_id = s.courier_id and x.id <> s.id and x.date = s.date and x.status = 'confirmado'
        and (x.start_time, x.end_time) overlaps (s.start_time, s.end_time)
    ) then
      raise exception 'Conflito com outro turno na agenda' using errcode = 'P0001';
    end if;
    update public.shifts set status = 'confirmado' where id = s.id;
    -- Reserva o horário na agenda do motoboy.
    insert into public.courier_availability (courier_id, date, start_time, end_time, kind, shift_id)
    values (s.courier_id, s.date, s.start_time, s.end_time, 'bloqueado', s.id);
  end if;

  update public.order_offers set response = 'aceita', responded_at = now() where id = f.id returning * into f;
  return f;
end $$;
revoke all on function public.respond_offer(uuid, boolean) from public, anon;
grant execute on function public.respond_offer(uuid, boolean) to authenticated;

-- ─── Código de segurança ────────────────────────────────────────────────────
create or replace function private.create_order_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 10000))::text, 4, '0');
begin
  insert into public.order_secrets (order_id, code_encrypted, code_hash)
  values (new.id, private.encrypt_text(v_code), extensions.crypt(v_code, extensions.gen_salt('bf', 8)));
  insert into public.threads (order_id) values (new.id);
  insert into public.order_events (order_id, status, actor_id, actor_kind)
  values (new.id, new.status, auth.uid(), case when auth.uid() is null then 'sistema' else 'cliente' end);
  return new;
end $$;
create trigger orders_after_insert after insert on public.orders
  for each row execute function private.create_order_secret();

create or replace function private.create_shift_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.threads (shift_id) values (new.id);
  return new;
end $$;
create trigger shifts_after_insert after insert on public.shifts
  for each row execute function private.create_shift_thread();

/** Só o cliente (ou a empresa) vê o código. O motoboy nunca. */
create or replace function public.get_security_code(p_order_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id;
  if o.id is null or not (
    o.customer_id = auth.uid() or (o.company_id is not null and o.company_id in (select private.my_company_ids()))
  ) then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  return (select private.decrypt_text(code_encrypted) from public.order_secrets where order_id = o.id);
end $$;
revoke all on function public.get_security_code(uuid) from public, anon;
grant execute on function public.get_security_code(uuid) to authenticated;

/** Motoboy digita o código na etapa Entrega. 5 tentativas; depois abre chamado no suporte. */
create or replace function public.verify_security_code(p_order_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  sec public.order_secrets;
  v_left int;
begin
  select * into o from public.orders where id = p_order_id;
  if o.id is null or o.courier_id is distinct from auth.uid() then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
  if o.status <> 'em_transito' then
    raise exception 'O código é pedido só na etapa de entrega' using errcode = 'P0001';
  end if;
  select * into sec from public.order_secrets where order_id = o.id for update;
  if sec.locked then
    return jsonb_build_object('ok', false, 'attempts_left', 0, 'escalate', true);
  end if;
  if p_code ~ '^\d{4}$' and extensions.crypt(p_code, sec.code_hash) = sec.code_hash then
    update public.order_secrets set verified_at = now() where order_id = o.id;
    return jsonb_build_object('ok', true);
  end if;

  v_left := greatest(0, 5 - sec.attempts - 1);
  update public.order_secrets set attempts = attempts + 1, locked = (v_left = 0) where order_id = o.id;
  if v_left = 0 then
    insert into public.support_tickets (opener_id, order_id, category, subject, priority)
    values (auth.uid(), o.id, 'codigo_seguranca', 'Código de segurança bloqueado em ' || o.code, 'alta');
  end if;
  return jsonb_build_object('ok', false, 'attempts_left', v_left, 'escalate', v_left = 0);
end $$;
revoke all on function public.verify_security_code(uuid, text) from public, anon;
grant execute on function public.verify_security_code(uuid, text) to authenticated;

-- ─── CPF e chave Pix criptografados ─────────────────────────────────────────
create or replace function public.set_my_cpf(p_cpf text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d text := regexp_replace(p_cpf, '\D', '', 'g');
begin
  if auth.uid() is null or length(d) <> 11 then
    raise exception 'CPF inválido' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and cpf_index is not null) then
    raise exception 'CPF já cadastrado. Para alterar, fale com o suporte.' using errcode = '42501';
  end if;
  update public.profiles set
    cpf_encrypted = private.encrypt_text(d),
    cpf_index = private.blind_index(d),
    cpf_masked = '***.' || substr(d, 4, 3) || '.' || substr(d, 7, 3) || '-**'
  where id = auth.uid();
exception when unique_violation then
  raise exception 'Este CPF já está em uso em outra conta' using errcode = '23505';
end $$;
revoke all on function public.set_my_cpf(text) from public, anon;
grant execute on function public.set_my_cpf(text) to authenticated;

create or replace function public.add_pix_key(p_type public.pix_key_type, p_key text)
returns public.pix_keys
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.pix_keys;
  v text := trim(p_key);
begin
  if not exists (select 1 from public.couriers where profile_id = auth.uid()) then
    raise exception 'Somente parceiros cadastram chave Pix' using errcode = '42501';
  end if;
  if char_length(v) < 5 or char_length(v) > 77 then
    raise exception 'Chave Pix inválida' using errcode = '22023';
  end if;
  insert into public.pix_keys (courier_id, type, key_masked, key_encrypted)
  values (auth.uid(), p_type, left(v, 3) || repeat('•', greatest(char_length(v) - 5, 3)) || right(v, 2), private.encrypt_text(v))
  returning * into k;
  return k;
end $$;
revoke all on function public.add_pix_key(public.pix_key_type, text) from public, anon;
grant execute on function public.add_pix_key(public.pix_key_type, text) to authenticated;

-- ─── Avaliações → média do motoboy ──────────────────────────────────────────
create or replace function private.refresh_courier_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.couriers c set
    rating_avg = coalesce((select round(avg(stars)::numeric, 2) from public.ratings where to_profile = c.profile_id), 0),
    rating_count = (select count(*) from public.ratings where to_profile = c.profile_id)
  where c.profile_id = coalesce(new.to_profile, old.to_profile);
  return null;
end $$;
create trigger ratings_refresh after insert or update or delete on public.ratings
  for each row execute function private.refresh_courier_rating();

-- Avaliação só de quem participou de um pedido entregue / turno concluído.
create or replace function private.guard_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_system() then return new; end if;
  new.from_profile := auth.uid();
  if new.order_id is not null and not exists (
    select 1 from public.orders o where o.id = new.order_id and o.status = 'entregue' and (
      (o.customer_id = auth.uid() and new.to_profile = o.courier_id)
      or (o.courier_id = auth.uid() and new.to_profile = o.customer_id)
    )
  ) then
    raise exception 'Avaliação disponível só após a entrega' using errcode = '42501';
  end if;
  if new.shift_id is not null and not exists (
    select 1 from public.shifts s where s.id = new.shift_id and s.status = 'concluido' and (
      (s.customer_id = auth.uid() and new.to_profile = s.courier_id)
      or (s.courier_id = auth.uid() and new.to_profile = s.customer_id)
    )
  ) then
    raise exception 'Avaliação disponível só após o turno' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger ratings_guard before insert on public.ratings
  for each row execute function private.guard_rating();

-- ─── Carteira ───────────────────────────────────────────────────────────────
create view public.courier_wallet_balance
with (security_invoker = true) as
  select courier_id, sum(amount)::numeric(10, 2) as balance, max(created_at) as last_entry_at
  from public.wallet_entries
  group by courier_id;

-- ─── Auditoria de toda ação do admin ────────────────────────────────────────
create or replace function private.audit_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_diff jsonb;
begin
  if not private.is_admin() then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, jsonb_build_object('de', v_old -> k, 'para', v_new -> k)) into v_diff
    from jsonb_object_keys(v_new) k
    where (v_old -> k) is distinct from (v_new -> k) and k not like '%encrypted%' and k <> 'updated_at';
  else
    v_diff := coalesce(v_new, v_old) - array(select k from jsonb_object_keys(coalesce(v_new, v_old)) k where k like '%encrypted%');
  end if;
  insert into public.admin_audit (admin_id, action, entity, entity_id, diff)
  values (auth.uid(), lower(tg_op), tg_table_name,
    coalesce(coalesce(v_new, v_old) ->> 'id', coalesce(v_new, v_old) ->> 'courier_id', coalesce(v_new, v_old) ->> 'profile_id'), v_diff);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'cities', 'pricing_rules', 'profiles', 'companies', 'company_members', 'couriers', 'courier_documents',
    'courier_pricing', 'orders', 'shifts', 'payouts', 'wallet_entries', 'reports', 'support_tickets', 'ratings'
  ] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_admin()', t || '_audit', t);
  end loop;
end $$;
