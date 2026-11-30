"""Gera supabase/seed.sql com dados fictícios de Mateus Leme (MG).
CPFs/CNPJs com dígitos verificadores válidos, determinísticos (seed fixa)."""
import random, pathlib

random.seed(2026)
OUT = pathlib.Path(__file__).resolve().parent.parent / "supabase" / "seed.sql"

def cpf():
    n = [random.randint(0, 9) for _ in range(9)]
    for L in (9, 10):
        s = sum(n[i] * (L + 1 - i) for i in range(L)); r = (s * 10) % 11; n.append(0 if r == 10 else r)
    return "".join(map(str, n))

def cnpj():
    n = [random.randint(0, 9) for _ in range(8)] + [0, 0, 0, 1]
    for w in ([5,4,3,2,9,8,7,6,5,4,3,2], [6,5,4,3,2,9,8,7,6,5,4,3,2]):
        s = sum(a * b for a, b in zip(n, w)); r = s % 11; n.append(0 if r < 2 else 11 - r)
    return "".join(map(str, n))

def uid(prefix, i):  # UUIDs estáveis e legíveis
    return f"00000000-0000-4000-{prefix}-{i:012d}"

def q(s):
    return "null" if s is None else "'" + str(s).replace("'", "''") + "'"

CLAT, CLNG = -19.9858, -44.4290
def near(dy, dx):
    return round(CLAT + dy, 6), round(CLNG + dx, 6)

# ─── Pessoas ──────────────────────────────────────────────────────────────────
# (nome, nota, entregas, comparecimento, km do centro, anos, turno R$, moto, placa, status)
COURIERS = [
    ("Rafael Souza", 4.9, 1284, 98, (0.002, 0.003), 4, 140, "Honda CG 160 Fan", "QPT3F47", "aprovado"),
    ("Paulo Mendes", 5.0, 2031, 99, (0.009, -0.006), 7, 165, "Honda CG 160 Titan", "PXA2B19", "aprovado"),
    ("Bruna Faria", 4.9, 877, 97, (-0.012, 0.008), 3, 150, "Honda Biz 125", "QOE7C33", "aprovado"),
    ("Aline Lopes", 4.8, 612, 96, (0.006, 0.004), 2, 120, "Yamaha Factor 150", "QNB4D58", "aprovado"),
    ("Júlio Costa", 4.6, 301, 91, (-0.020, -0.014), 1, 105, "Honda Pop 110i", "RFT1E02", "aprovado"),
    ("Diego Santos", 4.7, 455, 94, (0.015, 0.011), 2, 125, "Honda CG 160 Start", "QWZ8F71", "aprovado"),
    ("Thiago Gomes", 4.8, 990, 95, (-0.004, 0.017), 5, 145, "Yamaha Fazer 150", "PZK5G14", "aprovado"),
    ("Marcelo Rocha", 4.5, 210, 89, (0.021, -0.002), 1, 100, "Honda CG 125 Fan", "HMG3H66", "aprovado"),
    ("Renato Oliveira", 4.9, 1502, 98, (-0.008, -0.009), 6, 160, "Honda XRE 190", "QAH9J27", "aprovado"),
    ("Fábio Teixeira", 0, 0, 100, (0.003, -0.012), 3, 130, "Honda CG 160 Fan", "RBC2K85", "em_analise"),
    ("Bruno Reis", 0, 0, 100, (-0.016, 0.002), 1, 110, "Yamaha YBR 150", "QJM6L40", "em_analise"),
    ("João Ribeiro", 0, 0, 100, (0.011, 0.019), 2, 120, "Honda Biz 110i", "RKX4M93", "em_analise"),
]
EQUIP = ["Baú", "Bag térmica", "Capa de chuva", "Suporte de celular", "Carregador veicular"]
CLIENTS = [("Juliana Silva", "cliente"), ("Marcos Lima", "cliente"), ("Fernanda Reis", "cliente"),
           ("Carlos Pereira", "empresa_membro"), ("Larissa Alves", "empresa_membro"),
           ("Mariana Freitas", "empresa_membro"), ("Sérgio Lima", "empresa_membro"), ("Carla Mendes", "empresa_membro")]
ADMINS = [("Lucas Carvalho", "super_admin"), ("Ana Prado", "operacao"), ("Marta Dias", "financeiro"), ("Paula Simões", "suporte")]

# (nome fantasia, razão social, rua, número, bairro, offset, dono (índice em CLIENTS))
COMPANIES = [
    ("Padaria Leme", "Padaria Leme Ltda", "R. Coronel Bento", "120", "Centro", (0.001, 0.002), 3),
    ("Bella Pizza", "Bella Pizza Mateus Leme ME", "Av. Brasil", "455", "Centro", (-0.002, 0.004), 4),
    ("Farmácia Leme", "Drogaria Leme Ltda", "R. Juatuba", "37", "Centro", (0.003, -0.001), 5),
    ("Autopeças Mineira", "Autopeças Mineira Comércio Ltda", "Av. Pará de Minas", "980", "Vila Vitória", (-0.009, 0.010), 6),
    ("Clínica Vida", "Clínica Vida Serviços Médicos Ltda", "R. Serra Azul", "212", "São José", (0.007, -0.008), 7),
]


# ─── Lugares (busca de endereço do MapsProvider mock) ────────────────────────
PLACES = [
    ("R. Coronel Bento", "Centro", "rua", (0.0008, 0.0011)), ("Av. Pará de Minas", "Vila Vitória", "rua", (-0.0201, 0.0198)),
    ("R. Juatuba", "Centro", "rua", (0.0022, -0.0018)), ("R. Serra Azul", "São José", "rua", (0.0110, -0.0090)),
    ("Av. Brasil", "Centro", "rua", (-0.0031, 0.0052)), ("R. Bom Jesus", "Bom Jesus", "rua", (-0.0090, -0.0120)),
    ("R. São José", "São José", "rua", (0.0085, -0.0060)), ("R. Vila Vitória", "Vila Vitória", "rua", (-0.0160, 0.0150)),
    ("Praça da Matriz", "Centro", "ponto", (0.0004, -0.0004)), ("Rodoviária", "Centro", "ponto", (-0.0040, 0.0030)),
    ("Escola Estadual", "Bom Jesus", "ponto", (-0.0090, -0.0120)), ("Hotel Serra Azul", "Centro", "ponto", (-0.0052, 0.0094)),
    ("Padaria Leme", "Centro", "comercio", (0.0010, 0.0020)), ("Bella Pizza", "Centro", "comercio", (-0.0020, 0.0040)),
    ("Farmácia Leme", "Centro", "comercio", (0.0030, -0.0010)), ("Autopeças Mineira", "Vila Vitória", "comercio", (-0.0090, 0.0100)),
    ("Clínica Vida", "São José", "comercio", (0.0070, -0.0080)), ("Mercearia São José", "São José", "comercio", (0.0095, -0.0070)),
    ("Laboratório Central", "Centro", "comercio", (0.0015, 0.0045)), ("Floricultura Bem-Me-Quer", "Centro", "comercio", (-0.0012, -0.0030)),
]

L = []
w = L.append
w("-- MotoFreela · seed de desenvolvimento (Mateus Leme, MG). GERADO por scripts/gen-seed.py — não edite à mão.")
w("-- Dados fictícios. Executar como postgres em um banco recém-migrado (`supabase db reset` roda automaticamente).")
w("begin;")
w("")
CITY = uid("c000", 1); RULE = uid("c000", 2)
w(f"insert into public.cities (id, name, uf, active, timezone, center_lat, center_lng) values ({q(CITY)}, 'Mateus Leme', 'MG', true, 'America/Sao_Paulo', {CLAT}, {CLNG});")
w(f"insert into public.cities (name, uf, active, center_lat, center_lng) values ('Juatuba', 'MG', false, -19.9447, -44.3428), ('Pará de Minas', 'MG', false, -19.8603, -44.6082);")
w(f"""insert into public.pricing_rules (id, city_id, base, per_km, small_fee, medium_fee, large_fee, service_fee, night_mult, night_start, night_end, platform_fee_pct, min_fare, valid_from)
values ({q(RULE)}, {q(CITY)}, 6.00, 1.80, 0, 2.00, 4.50, 1.50, 1.20, 22, 6, 0.08, 9.00, '2026-01-01T00:00:00-03:00');""")
w("")

# ─── auth.users (o trigger cria profiles e couriers) ─────────────────────────
users = []  # (id, nome, papel, telefone, email)
for i, c in enumerate(COURIERS, 1):
    users.append((uid("a001", i), c[0], "motoboy", f"5531990001{i:03d}", None))
for i, (n, r) in enumerate(CLIENTS, 1):
    users.append((uid("a002", i), n, r, f"5531990002{i:03d}", None))
for i, (n, r) in enumerate(ADMINS, 1):
    # Equipe interna entra como cliente e é promovida abaixo (admin nunca vem do metadata).
    users.append((uid("a003", i), n, "cliente", None, f"{n.split()[0].lower()}@equipe.motofreela.dev"))
w("""insert into auth.users (instance_id, id, aud, role, email, phone, encrypted_password, email_confirmed_at, phone_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new,
  email_change, phone_change, phone_change_token, email_change_token_current, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email, u.phone, '',
  case when u.email is not null then now() end, case when u.phone is not null then now() end,
  jsonb_build_object('provider', case when u.email is null then 'phone' else 'email' end, 'providers', jsonb_build_array(case when u.email is null then 'phone' else 'email' end)),
  jsonb_build_object('full_name', u.name, 'role', u.role), now() - interval '120 days', now(), '', '', '', '', '', '', '', ''
from (values""")
w(",\n".join(f"  ({q(a)}, {q(b)}, {q(c)}, {q(d)}, {q(e)})" for a, b, c, d, e in users))
w(") as u(id, name, role, phone, email);")
w("")
w(f"update public.profiles set city_id = {q(CITY)};")
w("update public.profiles p set role = 'admin', admin_role = v.r::public.admin_role from (values " +
  ", ".join(f"({q(uid('a003', i))}, {q(r)})" for i, (n, r) in enumerate(ADMINS, 1)) + ") v(id, r) where p.id = v.id::uuid;")
cpfs = [(uid("a002", i), cpf()) for i in range(1, len(CLIENTS) + 1)] + [(uid("a001", i), cpf()) for i in range(1, len(COURIERS) + 1)]
w("update public.profiles p set cpf_encrypted = private.encrypt_text(v.d), cpf_index = private.blind_index(v.d),\n"
  "  cpf_masked = '***.' || substr(v.d, 4, 3) || '.' || substr(v.d, 7, 3) || '-**'\nfrom (values " +
  ", ".join(f"({q(a)}, {q(d)})" for a, d in cpfs) + ") v(id, d) where p.id = v.id::uuid;")
w("")

# ─── Motoboys: perfil profissional ───────────────────────────────────────────
w("-- Perfil profissional dos motoboys (n = ordem, usada para variar dados)")
rows = []
for i, (n, r, jobs, att, off, yrs, price, moto, plate, st) in enumerate(COURIERS, 1):
    lat, lng = near(*off)
    rows.append(f"  ({i}, {q(uid('a001', i))}, {q(st)}, {yrs}, {lat}, {lng}, {price}, {q(moto)}, {q(plate)}, {q(random.choice(['Preta', 'Vermelha', 'Branca', 'Prata']))}, {random.randint(2016, 2024)})")
w("create temp table seed_couriers (n int, id uuid, st public.courier_status, yrs int, lat float8, lng float8, price numeric, moto text, plate text, color text, yr int) on commit drop;")
w("insert into seed_couriers values\n" + ",\n".join(rows) + ";")
w("""update public.couriers c set
  bio = case when s.yrs > 0 then 'Motoboy em Mateus Leme há ' || s.yrs || case when s.yrs > 1 then ' anos' else ' ano' end || '. Conheço bem o Centro e os bairros.' end,
  years_exp = s.yrs, status = s.st, verified_at = case when s.st = 'aprovado' then now() - (30 + s.n) * interval '1 day' end,
  online = (s.st = 'aprovado' and s.n <= 7), last_lat = s.lat, last_lng = s.lng, last_seen_at = now()
from seed_couriers s where c.profile_id = s.id;
insert into public.courier_pricing (courier_id, shift_price, shift_hours, extra_hour, min_delivery, per_km, fuel_rule, fuel_allowance, per_delivery_package)
select id, price, 5, round(price / 5 * 1.25, 2), 9.90, 1.80, case when n % 3 = 0 then 'parte' else 'incluso' end::public.fuel_rule, 20.00, 30.00 from seed_couriers;
insert into public.courier_equipment (courier_id, item)
select s.id, e.item from seed_couriers s
cross join lateral unnest(array['Baú', 'Bag térmica', 'Capa de chuva', 'Suporte de celular', 'Carregador veicular']) with ordinality e(item, k)
where e.k <= 3 + s.n % 3;
insert into public.courier_documents (courier_id, kind, storage_path, status, expires_at, reviewed_at)
select s.id, k, s.id || '/' || k || '.jpg',
  case when s.st = 'aprovado' then 'aprovado' else 'enviado' end::public.document_status,
  case when k::text like 'cnh%' then (case when s.n = 4 and k = 'cnh_frente' then date '2026-12-20' else date '2029-05-10' end) end,
  case when s.st = 'aprovado' then now() - interval '30 days' end
from seed_couriers s cross join unnest(enum_range(null::public.document_kind)) k;
insert into public.courier_vehicles (courier_id, model, color, plate, year) select id, moto, color, plate, yr from seed_couriers;
-- Disponibilidade semanal (seg a sáb): pares de manhã/tarde, ímpares à noite
insert into public.courier_availability (courier_id, weekday, start_time, end_time)
select s.id, wd, case when s.n % 2 = 0 then time '08:00' else time '18:00' end, case when s.n % 2 = 0 then time '17:00' else time '23:00' end
from seed_couriers s cross join generate_series(1, 6) wd where s.st = 'aprovado';""")
pix = []
for i, (n, *_r) in enumerate(COURIERS, 1):
    if COURIERS[i - 1][9] != "aprovado":
        continue
    key = f"{n.split()[0].lower().replace('ú','u').replace('á','a')}.{n.split()[1].lower()}@email.com"
    pix.append(f"({q(uid('e000', i))}, {q(uid('a001', i))}, {q(key[:3] + '•••' + key[-6:])}, {q(key)}, {'true' if i != 8 else 'false'})")
w("insert into public.pix_keys (id, courier_id, type, key_masked, key_encrypted, verified)\nselect v.id::uuid, v.c::uuid, 'email', v.m, private.encrypt_text(v.k), v.ok from (values\n  " + ",\n  ".join(pix) + "\n) v(id, c, m, k, ok);")
w("-- Aline: CNH vencendo → documentação pendente")
w(f"update public.couriers set docs_pending = true where profile_id = {q(uid('a001', 4))};")
w("")

# ─── Empresas, endereços, destinatários ──────────────────────────────────────
w("-- Empresas")
for i, (fant, raz, rua, num, bairro, off, owner) in enumerate(COMPANIES, 1):
    co = uid("b001", i); ad = uid("b002", i); lat, lng = near(*off)
    w(f"insert into public.companies (id, cnpj, legal_name, trade_name, city_id, monthly_limit_default, created_by) values ({q(co)}, {q(cnpj())}, {q(raz)}, {q(fant)}, {q(CITY)}, 800.00, {q(uid('a002', owner + 1))});")
    w(f"insert into public.addresses (id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ({q(ad)}, {q(co)}, {q(fant + ' · loja')}, {q(rua)}, {q(num)}, {q(bairro)}, {q(CITY)}, {lat}, {lng}, true);")
    w(f"update public.companies set main_address_id = {q(ad)} where id = {q(co)};")
# Juliana também é solicitante da Padaria Leme (exemplo de colaborador convidado)
w(f"insert into public.company_members (company_id, profile_id, role, monthly_limit, accepted_at) values ({q(uid('b001', 1))}, {q(uid('a002', 1))}, 'solicitante', 300.00, now() - interval '10 days');")
w(f"insert into public.company_members (company_id, profile_id, role, monthly_limit) values ({q(uid('b001', 1))}, {q(uid('a002', 3))}, 'solicitante', 200.00);")

JU = uid("a002", 1)
ADDR = {
    "casa": (uid("b003", 1), JU, None, "Casa", "R. Coronel Bento", "88", "Centro", near(0.0008, 0.0011)),
    "trabalho": (uid("b003", 2), JU, None, "Trabalho", "Av. Brasil", "1.050", "Centro", near(-0.0031, 0.0052)),
    "loja": (uid("b003", 3), JU, None, "Loja Centro", "R. Juatuba", "210", "Centro", near(0.0022, -0.0018)),
    "marcos": (uid("b003", 4), JU, None, "Marcos", "Av. Pará de Minas", "1.420", "Vila Vitória", near(-0.0201, 0.0198)),
    "fernanda": (uid("b003", 5), uid("a002", 3), None, "Casa", "R. Serra Azul", "64", "São José", near(0.0110, -0.0090)),
    "escola": (uid("b003", 6), None, uid("b001", 1), "Escola Estadual", "R. Bom Jesus", "300", "Bom Jesus", near(-0.0090, -0.0120)),
    "hotel": (uid("b003", 7), None, uid("b001", 2), "Hotel Serra Azul", "Av. Brasil", "1.890", "Centro", near(-0.0052, 0.0094)),
}
w("-- Endereços")
for k, (id_, owner, co, label, rua, num, bairro, (lat, lng)) in ADDR.items():
    fav = "true" if k in ("casa", "trabalho", "loja") else "false"
    w(f"insert into public.addresses (id, owner_profile_id, company_id, label, street, number, district, city_id, lat, lng, is_favorite) values ({q(id_)}, {q(owner)}, {q(co)}, {q(label)}, {q(rua)}, {q(num)}, {q(bairro)}, {q(CITY)}, {lat}, {lng}, {fav});")
w(f"insert into public.recipients (id, owner_profile_id, name, phone, address_id) values ({q(uid('b004', 1))}, {q(JU)}, 'Marcos Lima', '+5531998124410', {q(ADDR['marcos'][0])});")
w(f"insert into public.recipients (id, company_id, name, phone, address_id) values ({q(uid('b004', 2))}, {q(uid('b001', 1))}, 'Secretaria da Escola', '+5531990003001', {q(ADDR['escola'][0])});")
w("")

# ─── Pedidos (passam pela máquina de estados real) ───────────────────────────
w("insert into public.places (city_id, name, district, kind, lat, lng) values " + ", ".join(f"({q(CITY)}, {q(n)}, {q(d)}, {q(k)}, {near(*o)[0]}, {near(*o)[1]})" for n, d, k, o in PLACES) + ";")
w("commit;")
w("")
w("-- ═══ Parte 2: pedidos, turnos, financeiro e suporte ═══")
w("begin;")
w("""-- Helper temporário: cria um pedido com preço do servidor e percorre os estados.
create or replace function pg_temp.seed_order(
  p_id uuid, p_customer uuid, p_company uuid, p_pickup uuid, p_dropoff uuid, p_cat public.delivery_category,
  p_size public.package_size, p_recipient uuid, p_rname text, p_rphone text, p_pay public.payment_method,
  p_created timestamptz, p_final public.order_status, p_courier uuid, p_reason text default null, p_notes text default null, p_km numeric default null
) returns void language plpgsql as $$
declare
  a public.addresses; b public.addresses; km numeric; qt jsonb; o public.orders; steps public.order_status[];
  s public.order_status; offer uuid; i int := 0;
begin
  select * into a from public.addresses where id = p_pickup;
  select * into b from public.addresses where id = p_dropoff;
  -- Estimativa: linha reta × 1,3 (a rota real virá do MapsProvider).
  km := coalesce(p_km, round((public.haversine_km(a.lat, a.lng, b.lat, b.lng) * 1.3)::numeric, 1));
  qt := public.quote_express(a.city_id, km, p_size, p_created);
  insert into public.orders (id, type, city_id, customer_id, company_id, pickup_address_id, dropoff_address_id, category, size,
    notes, recipient_id, recipient_name, recipient_phone, distance_km, duration_min, pricing_rule_id, price_base, price_distance,
    price_fees, price_service, price_night, price_total, courier_amount, platform_amount, payment_method, payment_status, created_at)
  values (p_id, (case when p_company is null then 'express' else 'empresa' end)::public.order_type, a.city_id, p_customer, p_company, p_pickup, p_dropoff,
    p_cat, p_size, p_notes, p_recipient, p_rname, p_rphone, km, greatest(4, ceil(km * 3))::int, (qt ->> 'pricing_rule_id')::uuid,
    (qt ->> 'base')::numeric, (qt ->> 'distance')::numeric, (qt ->> 'size_fee')::numeric + (qt ->> 'min_fare_adjustment')::numeric,
    (qt ->> 'service_fee')::numeric, (qt ->> 'night_surcharge')::numeric, (qt ->> 'total')::numeric,
    (qt ->> 'courier_amount')::numeric, (qt ->> 'platform_amount')::numeric, p_pay,
    (case when p_final = 'cancelada' then 'estornado' when p_pay = 'dinheiro' then 'pendente' else 'pago' end)::public.payment_status, p_created)
  returning * into o;
  update public.order_events set created_at = p_created where order_id = o.id;

  if p_final = 'pendente' then return; end if;
  o := private.apply_transition(o, 'buscando', 'sistema', null, null, null);
  if p_final = 'sem_profissionais' then
    update public.orders set expired_offers = 5 where id = o.id returning * into o;
    o := private.apply_transition(o, 'sem_profissionais', 'sistema', null, null, null);
  elsif p_courier is not null then
    insert into public.order_offers (order_id, courier_id, amount, distance_km, expires_at, created_at)
    values (o.id, p_courier, o.courier_amount, 0.8, case when p_final = 'buscando' then now() + interval '30 seconds' else p_created + interval '90 seconds' end, p_created + interval '40 seconds')
    returning id into offer;
    if p_final <> 'buscando' then
      update public.order_offers set expires_at = now() + interval '1 minute' where id = offer;
      perform public.respond_offer(offer, true);
      update public.order_offers set expires_at = p_created + interval '90 seconds', responded_at = p_created + interval '70 seconds' where id = offer;
      select * into o from public.orders where id = o.id;
      steps := array['a_caminho_retirada', 'coletado', 'em_transito', 'entregue']::public.order_status[];
      foreach s in array steps loop
        exit when o.status = p_final;
        if p_final = 'cancelada' and o.status = 'aceita' then exit; end if;
        if s = 'entregue' then update public.order_secrets set verified_at = p_created + interval '16 minutes' where order_id = o.id; end if;
        o := private.apply_transition(o, s, 'motoboy', null, b.lat, b.lng);
      end loop;
    end if;
  end if;
  if p_final = 'cancelada' then
    o := private.apply_transition(o, 'cancelada', 'cliente', coalesce(p_reason, 'Desisti do envio'), null, null);
  end if;

  -- Espalha os horários dos eventos como numa entrega real.
  update public.order_events e set created_at = p_created + (x.rn - 1) * interval '3 minutes 30 seconds'
  from (select id, row_number() over (order by id) rn from public.order_events where order_id = o.id) x
  where e.id = x.id;
  update public.orders set
    accepted_at = case when accepted_at is not null then p_created + interval '70 seconds' end,
    picked_up_at = case when picked_up_at is not null then p_created + interval '9 minutes' end,
    delivered_at = case when delivered_at is not null then p_created + interval '17 minutes' end
  where id = o.id;
  update public.wallet_entries set created_at = p_created + interval '17 minutes' where order_id = o.id;
end $$;
""")
RS, PM, BF, AL, JC = (uid("a001", i) for i in (1, 2, 3, 4, 5))
A = {k: v[0] for k, v in ADDR.items()}
MAR = uid("b004", 1)
ORDERS = [
    # id, cliente, empresa, retirada, destino, categoria, tamanho, destinatário, nome, fone, pagamento, quando, final, motoboy, motivo, obs[, km]
    (uid("f000", 1), JU, None, A["casa"], A["marcos"], "documentos", "M", MAR, "Marcos Lima", "+5531998124410", "pix", "2026-11-29T14:07:00-03:00", "entregue", RS, None, "Envelope lacrado. Entregar na recepção.", "3.2"),
    (uid("f000", 2), JU, None, A["loja"], A["trabalho"], "compras", "P", None, "Juliana Silva", "+5531990002001", "cartao", "2026-11-28T11:20:00-03:00", "entregue", BF, None, None),
    (uid("f000", 3), JU, None, A["trabalho"], A["casa"], "presente", "G", None, "Juliana Silva", "+5531990002001", "pix", "2026-11-26T18:45:00-03:00", "entregue", AL, None, "Frágil"),
    (uid("f000", 4), JU, None, A["casa"], A["loja"], "outros", "P", None, "Loja Centro", None, "pix", "2026-11-25T09:10:00-03:00", "cancelada", None, "Pedi por engano", None),
    (uid("f000", 5), uid("a002", 3), None, A["fernanda"], A["casa"], "documentos", "P", None, "Juliana Silva", "+5531990002001", "dinheiro", "2026-11-27T23:15:00-03:00", "sem_profissionais", None, None, None),
    (uid("f000", 6), uid("a002", 4), uid("b001", 1), uid("b002", 1), A["escola"], "compras", "M", uid("b004", 2), "Secretaria da Escola", "+5531990003001", "pix", "2026-11-30T07:10:00-03:00", "entregue", PM, None, "Pães para o café da manhã"),
    (uid("f000", 7), uid("a002", 5), uid("b001", 2), uid("b002", 2), A["hotel"], "compras", "G", None, "Recepção Hotel Serra Azul", None, "cartao", "2026-11-29T20:30:00-03:00", "entregue", JC, None, None),
    (uid("f000", 8), uid("a002", 4), uid("b001", 1), uid("b002", 1), A["marcos"], "compras", "P", None, "Marcos Lima", "+5531998124410", "pix", "2026-11-30T08:05:00-03:00", "em_transito", RS, None, None),
    (uid("f000", 9), JU, None, A["casa"], A["fernanda"], "pecas", "M", None, "Fernanda Reis", "+5531990002003", "pix", "2026-11-30T08:20:00-03:00", "buscando", RS, None, None),
]
w("-- Pedidos")
for o in ORDERS:
    w("select pg_temp.seed_order(" + ", ".join(q(x) for x in o) + ");")
# Histórico extra de ganhos (30 dias) para o extrato do Rafael e do Paulo
w("""insert into public.wallet_entries (courier_id, kind, amount, description, created_at)
select c.id, 'ganho', round((9 + random() * 14)::numeric, 2), 'Entrega avulsa', now() - (g * interval '7 hours')
from (values ('%s'::uuid), ('%s'::uuid)) c(id), generate_series(8, 200) g;""" % (RS, PM))
w("")

# ─── Avaliações (antes de fixar as médias) ───────────────────────────────────
w("-- Avaliações dos pedidos entregues")
w(f"insert into public.ratings (order_id, from_profile, to_profile, stars, tags, comment) values ({q(uid('f000', 1))}, {q(JU)}, {q(RS)}, 5, '{{Pontual,Cuidadoso}}', 'Chegou rápido e foi muito educado.');")
w(f"insert into public.ratings (order_id, from_profile, to_profile, stars, tags) values ({q(uid('f000', 2))}, {q(JU)}, {q(BF)}, 5, '{{Rápido}}');")
w(f"insert into public.ratings (order_id, from_profile, to_profile, stars, tags, comment) values ({q(uid('f000', 3))}, {q(JU)}, {q(AL)}, 4, '{{Educado}}', 'Atrasou um pouco por causa da chuva.');")
w(f"insert into public.ratings (order_id, from_profile, to_profile, stars, tags) values ({q(uid('f000', 1))}, {q(RS)}, {q(JU)}, 5, '{{Boa comunicação}}');")
# Notas, entregas e comparecimento do design (sobrescrevem a média calculada pelos poucos ratings do seed)
w("update public.couriers c set rating_avg = v.r, rating_count = round(v.j * 0.62), deliveries_count = v.j, show_rate = v.a from (values " +
  ", ".join(f"({q(uid('a001', i))}, {r}, {jobs}, {att})" for i, (n, r, jobs, att, *_x) in enumerate(COURIERS, 1)) + ") v(id, r, j, a) where c.profile_id = v.id::uuid;")
w("")

# ─── Turnos ───────────────────────────────────────────────────────────────────
w("-- Turnos: Bella Pizza contrata Paulo (confirmado) e Bruna (aguardando confirmação)")
for sid, cust, co, cour, date, st, en, status in [
    (uid("f100", 1), uid("a002", 5), uid("b001", 2), PM, "2026-12-01", "18:00", "23:00", "confirmado"),
    (uid("f100", 2), uid("a002", 5), uid("b001", 2), BF, "2026-12-02", "18:00", "23:00", "aguardando"),
]:
    w(f"""insert into public.shifts (id, city_id, customer_id, company_id, courier_id, date, start_time, end_time, address_id, fuel_included, per_delivery_fee_included,
  courier_amount, fees, total, respond_by) values ({q(sid)}, {q(CITY)}, {q(cust)}, {q(co)}, {q(cour)}, {q(date)}, {q(st)}, {q(en)}, {q(uid('b002', 2))}, true, false,
  (select shift_price from public.courier_pricing where courier_id = {q(cour)}),
  round((select shift_price from public.courier_pricing where courier_id = {q(cour)}) * 0.08, 2),
  (select shift_price from public.courier_pricing where courier_id = {q(cour)}) + round((select shift_price from public.courier_pricing where courier_id = {q(cour)}) * 0.08, 2),
  now() + interval '10 minutes');""")
    w(f"insert into public.order_offers (id, shift_id, courier_id, amount, expires_at) values ({q(uid('f200', int(sid[-1])))}, {q(sid)}, {q(cour)}, (select courier_amount from public.shifts where id = {q(sid)}), now() + interval '10 minutes');")
    if status == "confirmado":
        w(f"select public.respond_offer({q(uid('f200', int(sid[-1])))}, true);")
w("")

# ─── Financeiro, suporte, denúncias, notificações ────────────────────────────
w("-- Saques: um pago, dois com falha (chave Pix inválida)")
w(f"insert into public.payouts (id, courier_id, amount, pix_key_id, status, provider_ref, requested_at, paid_at) values ({q(uid('f300', 1))}, {q(RS)}, 420.00, {q(uid('e000', 1))}, 'pago', 'mock_po_0001', now() - interval '3 days', now() - interval '3 days');")
w(f"insert into public.wallet_entries (courier_id, kind, amount, description, payout_id, created_at) values ({q(RS)}, 'saque', -420.00, 'Saque via Pix', {q(uid('f300', 1))}, now() - interval '3 days');")
for j, cid in ((2, uid("a001", 8)), (3, uid("a001", 8))):
    w(f"insert into public.payouts (courier_id, amount, pix_key_id, status, failure_reason, requested_at) values ({q(cid)}, {80 + j * 15}.00, {q(uid('e000', 8))}, 'falhou', 'Chave Pix inválida', now() - interval '{j} hours');")
w("-- Suporte: 3 chamados abertos (2 alta)")
for subj, cat, prio, opener, order in [
    ("Cliente não estava no endereço", "entrega", "alta", RS, uid("f000", 8)),
    ("Cobrança em duplicidade no cartão", "pagamento", "alta", JU, uid("f000", 2)),
    ("Como altero minha chave Pix?", "conta", "media", uid("a001", 8), None),
]:
    w(f"insert into public.support_tickets (opener_id, order_id, category, subject, priority) values ({q(opener)}, {q(order)}, {q(cat)}, {q(subj)}, {q(prio)});")
w("-- Denúncias: 4 abertas")
for rep, tgt, reason in [
    (JU, uid("a001", 8), "Direção perigosa"), (uid("a002", 3), uid("a001", 5), "Atraso sem aviso"),
    (RS, uid("a002", 3), "Endereço falso"), (uid("a002", 4), uid("a001", 7), "Comportamento inadequado"),
]:
    w(f"insert into public.reports (reporter_id, target_profile_id, reason) values ({q(rep)}, {q(tgt)}, {q(reason)});")
w("-- Mensagens do pedido em andamento e notificações simuladas (MessagingProvider mock)")
w(f"insert into public.messages (thread_id, sender_id, body, created_at) select id, {q(RS)}, 'Peguei aqui na padaria, chego em 8 minutos.', now() - interval '5 minutes' from public.threads where order_id = {q(uid('f000', 8))};")
w(f"insert into public.messages (thread_id, sender_id, body, created_at) select id, {q(uid('a002', 4))}, 'Perfeito, obrigado!', now() - interval '4 minutes' from public.threads where order_id = {q(uid('f000', 8))};")
w(f"""insert into public.notifications (profile_id, channel, template, payload, status, sent_at) values
  ({q(RS)}, 'whatsapp', 'nova_oportunidade', '{{"order_code": "MF-20489", "valor": "R$ 12,41", "botoes": ["Aceitar", "Recusar", "Ver detalhes"]}}', 'simulada', now()),
  ({q(PM)}, 'whatsapp', 'lembrete_turno', '{{"empresa": "Bella Pizza", "data": "01/12", "horario": "18:00–23:00"}}', 'simulada', now()),
  ({q(JU)}, 'push', 'pedido_entregue', '{{"order_code": "MF-20481"}}', 'enviada', '2026-11-29T14:24:00-03:00');""")
w("")
w("-- Termos aceitos (LGPD)")
w("insert into public.legal_acceptances (profile_id, document, version) select id, d, '2026-11' from public.profiles, unnest(array['termos', 'privacidade']) d where role <> 'admin';")
w("")
w("commit;")
OUT.write_text("\n".join(L) + "\n", encoding="utf-8")
print(f"{OUT} · {len(L)} linhas")
