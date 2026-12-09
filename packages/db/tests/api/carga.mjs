// Teste de carga contra o banco de TESTE local: muitos clientes pedindo ao mesmo tempo,
// motoboys aceitando e entregando, lojas aceitando pedidos do Food e o admin acompanhando.
// Uso: PEDIDOS=600 MOTOBOYS=200 FOOD=150 node packages/db/tests/api/carga.mjs
import { randomUUID } from 'node:crypto';
import { as, token, sql, sleep } from './lib.mjs';

const N_ORDERS = Number(process.env.PEDIDOS ?? 400);
const N_COURIERS = Number(process.env.MOTOBOYS ?? 150);
const N_FOOD = Number(process.env.FOOD ?? 100);
const N_CLIENTS = Math.max(50, Math.ceil(N_ORDERS / 3));
const LIMIT_S = Number(process.env.LIMITE_S ?? 420);
const CENTER = { lat: -20.0019, lng: -44.4258 };
const jitter = (d = 0.02) => (Math.random() - 0.5) * d;
const point = () => ({
  street: 'Rua Carga',
  number: String(1 + Math.floor(Math.random() * 999)),
  district: 'Centro',
  lat: CENTER.lat + jitter(),
  lng: CENTER.lng + jitter(),
});

// ------------------------------------------------------------------ métricas
const lat = {};
const errs = {};
async function timed(op, fn) {
  const t0 = performance.now();
  try {
    return await fn();
  } catch (e) {
    const k = `${op}: ${String(e.body?.message ?? e.message).slice(0, 90)}`;
    errs[k] = (errs[k] ?? 0) + 1;
    return undefined;
  } finally {
    (lat[op] ??= []).push(performance.now() - t0);
  }
}
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((a.length * p) / 100))];

// ------------------------------------------------------------------ preparo (o que o cadastro + aprovação fariam)
console.log(`Preparando ${N_CLIENTS} clientes, ${N_COURIERS} motoboys e lojas…`);
const tag = Date.now().toString().slice(-4);
sql(`insert into auth.users (id, aud, role, phone, phone_confirmed_at, raw_user_meta_data, created_at, updated_at)
     select gen_random_uuid(), 'authenticated', 'authenticated', '55318${tag}' || lpad(g::text, 4, '0'), now(),
            jsonb_build_object('role', 'cliente', 'full_name', 'Cliente Carga ' || g), now(), now()
     from generate_series(1, ${N_CLIENTS}) g`);
sql(`insert into auth.users (id, aud, role, phone, phone_confirmed_at, raw_user_meta_data, created_at, updated_at)
     select gen_random_uuid(), 'authenticated', 'authenticated', '55317${tag}' || lpad(g::text, 4, '0'), now(),
            jsonb_build_object('role', 'motoboy', 'full_name', 'Motoboy Carga ' || g), now(), now()
     from generate_series(1, ${N_COURIERS}) g`);
sql(`set session_replication_role = replica;
     update public.couriers c set status = 'aprovado', docs_pending = false, online = true, online_since = now(),
       last_lat = ${CENTER.lat} + (random() - 0.5) * 0.03, last_lng = ${CENTER.lng} + (random() - 0.5) * 0.03, last_seen_at = now()
     from public.profiles p where p.id = c.profile_id and p.full_name like 'Motoboy Carga %'`);
sql(
  `update public.profiles set city_id = '00000000-0000-4000-c000-000000000001' where city_id is null`,
);
const clients = sql(
  `select id from public.profiles where full_name like 'Cliente Carga %' and phone like '+55318${tag}%'`,
).split('\n');
const couriers = sql(
  `select id from public.profiles where full_name like 'Motoboy Carga %' and phone like '+55317${tag}%'`,
).split('\n');
// Donos das lojas de demonstração (contas novas) e lojas abertas.
const stores = sql(`select id from public.restaurants where status = 'ativo' order by slug`).split(
  '\n',
);
const owners = {};
for (const r of stores) {
  const id = randomUUID();
  sql(`insert into auth.users (id, aud, role, phone, phone_confirmed_at, raw_user_meta_data, created_at, updated_at)
       values ('${id}', 'authenticated', 'authenticated', '55316${tag}${String(stores.indexOf(r)).padStart(4, '0')}', now(), '{"role":"cliente","full_name":"Dono Carga"}', now(), now());
       insert into public.restaurant_members (restaurant_id, profile_id, role) values ('${r}', '${id}', 'dono');
       update public.restaurants set is_open = true, opening_hours = '[]' where id = '${r}';`);
  owners[r] = as(token(id, { user_role: 'cliente' }));
}
const menu = Object.fromEntries(
  stores.map((r) => [
    r,
    JSON.parse(
      sql(`select coalesce(json_agg(json_build_object('item_id', i.id, 'option_ids', coalesce((
             select json_agg((select o.id from public.menu_options o where o.group_id = g.id and o.is_available order by o.position limit 1))
             from public.menu_option_groups g where g.item_id = i.id and g.required), '[]'))), '[]')
           from public.menu_items i where i.restaurant_id = '${r}' and i.is_available`),
    ),
  ]),
);
const cliApi = clients.map((id) => ({ id, api: as(token(id, { user_role: 'cliente' })) }));
const motoApi = couriers.map((id) => ({ id, api: as(token(id, { user_role: 'motoboy' })) }));
const admin = as(
  token('00000000-0000-4000-a003-000000000001', { user_role: 'admin', admin_role: 'super_admin' }),
);
console.log(
  `ok: ${clients.length} clientes · ${couriers.length} motoboys online · ${stores.length} lojas`,
);

// ------------------------------------------------------------------ atores
const orderOwner = new Map(); // pedido → api do cliente (para o código de segurança)
const t0 = Date.now();
let stop = false;
let delivered = 0;

async function courierLoop(m) {
  await sleep(Math.random() * 2000);
  while (!stop) {
    const offers = await timed('motoboy: lista ofertas', () =>
      m.api.get(
        'order_offers',
        `courier_id=eq.${m.id}&response=is.null&select=id,order_id&limit=3`,
      ),
    );
    const off = offers?.[0];
    if (!off) {
      await sleep(1500 + Math.random() * 1000);
      continue;
    }
    const r = await timed('motoboy: aceita oferta', () =>
      m.api.rpc('respond_offer', { p_offer_id: off.id, p_accept: true }),
    );
    if (!r || r.response !== 'aceita') continue;
    const id = off.order_id;
    for (const st of ['a_caminho_retirada', 'coletado', 'em_transito']) {
      await sleep(200 + Math.random() * 400);
      // Na loja: espera a cozinha marcar pronto (o banco recusa a coleta antes disso).
      for (let tries = 0; tries < 40; tries++) {
        const ok = await m.api
          .rpc('transition_order', { p_order_id: id, p_to: st })
          .then(
            () => true,
            (e) => (/em preparo/.test(e.message) ? false : Promise.reject(e)),
          )
          .catch((e) => timed('motoboy: muda etapa', () => Promise.reject(e)));
        if (ok !== false) break;
        await sleep(1500);
      }
      (lat['motoboy: muda etapa'] ??= []).push(0);
    }
    const owner = orderOwner.get(id);
    const code = owner
      ? await timed('cliente: vê código', () => owner.rpc('get_security_code', { p_order_id: id }))
      : null;
    if (code)
      await timed('motoboy: confere código', () =>
        m.api.rpc('verify_security_code', { p_order_id: id, p_code: String(code) }),
      );
    await timed('motoboy: comprovante', () =>
      m.api.insert('proof_of_delivery', { order_id: id, received_by: 'Carga' }).catch((e) => {
        if (e.body?.code !== '23505') throw e;
      }),
    );
    const done = await timed('motoboy: entregue', () =>
      m.api.rpc('transition_order', { p_order_id: id, p_to: 'entregue' }),
    );
    if (done?.status === 'entregue') delivered++;
    await timed('motoboy: painel', () => m.api.rpc('courier_dashboard'));
  }
}

async function createExpress(i) {
  const c = cliApi[i % cliApi.length];
  await sleep(Math.random() * Number(process.env.RAJADA_MS ?? 20000));
  const swap = Math.random() < 0.4; // 40% "buscar", 60% "enviar"
  const home = point();
  const other = point();
  const o = await timed('cliente: cria envio', () =>
    c.api.rpc('create_express_order', {
      p_pickup: swap ? other : home,
      p_dropoff: swap ? home : other,
      p_category: 'outros',
      p_size: 'P',
      p_recipient_name: 'Carga',
      p_payment_method: Math.random() < 0.3 ? 'dinheiro' : 'pix',
    }),
  );
  if (o) orderOwner.set(o.id, c.api);
  // cliente acompanhando o pedido (a tela consulta de tempos em tempos)
  for (let k = 0; k < 3 && o; k++) {
    await sleep(3000);
    await timed('cliente: acompanha pedido', () =>
      c.api.get('orders', `id=eq.${o.id}&select=status,courier_id`),
    );
  }
  // 5% desistem enquanto buscam
  if (o && Math.random() < 0.05)
    await timed('cliente: cancela', () =>
      c.api
        .rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 'carga' })
        .catch(() => null),
    );
}

async function createFood(i) {
  const c = cliApi[(i * 7) % cliApi.length];
  await sleep(Math.random() * Number(process.env.RAJADA_MS ?? 20000));
  const r = stores[i % stores.length];
  const items = menu[r];
  if (!items.length) return;
  const it = items[Math.floor(Math.random() * items.length)];
  await timed('cliente: lista lojas', () =>
    c.api.rpc('food_restaurants', { p_lat: CENTER.lat, p_lng: CENTER.lng }),
  );
  await timed('cliente: cota sacola', () =>
    c.api.rpc('food_quote', {
      p_restaurant: r,
      p_items: [{ ...it, qty: 3 }],
      p_dropoff: { lat: CENTER.lat, lng: CENTER.lng },
    }),
  );
  const f = await timed('cliente: pede comida', () =>
    c.api.rpc('food_order_create', {
      p_restaurant: r,
      p_items: [{ ...it, qty: 3 }],
      p_dropoff: point(),
      p_payment_method: 'pix',
      p_idem: randomUUID(),
    }),
  );
  if (!f) return;
  await sleep(1000 + Math.random() * 3000);
  const acc = await timed('loja: aceita pedido', () =>
    owners[r].rpc('food_order_transition', {
      p_order: f.id,
      p_to: 'em_preparo',
      p_prep_minutes: 8,
    }),
  );
  if (acc?.delivery_order_id) orderOwner.set(acc.delivery_order_id, c.api);
  await sleep(5000 + Math.random() * 15000);
  if (acc)
    await timed('loja: marca pronto', () =>
      owners[r].rpc('food_order_transition', { p_order: f.id, p_to: 'pronto' }),
    );
}

async function storePanels() {
  while (!stop) {
    await Promise.all(
      stores.map((r) =>
        timed('loja: painel de pedidos', () =>
          owners[r].rpc('restaurant_orders', { p_restaurant: r }),
        ),
      ),
    );
    await sleep(3000);
  }
}
async function adminPanel() {
  while (!stop) {
    await timed('admin: ao vivo', () => admin.rpc('admin_live'));
    await timed('admin: visão geral', () => admin.rpc('admin_overview'));
    await sleep(5000);
  }
}
async function monitor() {
  while (!stop) {
    await sleep(15000);
    const s = sql(
      `select string_agg(status || '=' || n, ' ') from (select status, count(*) n from public.orders where created_at > to_timestamp(${t0 / 1000}) group by 1 order by 1) x`,
    );
    console.log(`  t+${Math.round((Date.now() - t0) / 1000)}s · ${s}`);
    const open = Number(
      sql(
        `select count(*) from public.orders where created_at > to_timestamp(${t0 / 1000}) and status not in ('entregue','cancelada','sem_profissionais')`,
      ),
    );
    if (open === 0 && Date.now() - t0 > 30000) stop = true;
    if (Date.now() - t0 > LIMIT_S * 1000) stop = true;
  }
}

console.log(`\nDisparando ${N_ORDERS} envios + ${N_FOOD} pedidos de comida…`);
const actors = [
  ...motoApi.map(courierLoop),
  storePanels(),
  adminPanel(),
  monitor(),
  Promise.all([
    ...Array.from({ length: N_ORDERS }, (_, i) => createExpress(i)),
    ...Array.from({ length: N_FOOD }, (_, i) => createFood(i)),
  ]),
];
await Promise.all(actors);
const secs = (Date.now() - t0) / 1000;

// ------------------------------------------------------------------ invariantes
const since = `to_timestamp(${t0 / 1000})`;
const checks = {
  'pedidos com 2+ ofertas aceitas': sql(
    `select count(*) from (select order_id from public.order_offers o join public.orders x on x.id = o.order_id where x.created_at > ${since} and o.response = 'aceita' group by 1 having count(*) > 1) z`,
  ),
  'entregues sem ganho na carteira': sql(
    `select count(*) from public.orders x where x.created_at > ${since} and x.status = 'entregue' and not exists (select 1 from public.wallet_entries w where w.order_id = x.id and w.kind = 'ganho')`,
  ),
  'entregues com ganho em dobro': sql(
    `select count(*) from (select order_id from public.wallet_entries w join public.orders x on x.id = w.order_id where x.created_at > ${since} and w.kind = 'ganho' group by 1 having count(*) > 1) z`,
  ),
  'motoboy com 3+ entregas ao mesmo tempo': sql(
    `select count(*) from (select courier_id from public.orders where status in ('aceita','a_caminho_retirada','coletado','em_transito') group by 1 having count(*) > 2) z`,
  ),
  'ofertas abertas de pedido fechado': sql(
    `select count(*) from public.order_offers o join public.orders x on x.id = o.order_id where x.created_at > ${since} and o.response is null and x.status in ('cancelada','entregue','sem_profissionais')`,
  ),
  'pedidos de comida sem corrida': sql(
    `select count(*) from public.food_orders where created_at > ${since} and status in ('em_preparo','pronto') and delivery_order_id is null`,
  ),
};
const final = sql(
  `select string_agg(status || '=' || n, ' ') from (select status, count(*) n from public.orders where created_at > ${since} group by 1 order by 1) x`,
);
const foodFinal = sql(
  `select string_agg(status || '=' || n, ' ') from (select status, count(*) n from public.food_orders where created_at > ${since} group by 1 order by 1) x`,
);

console.log(`\n=== Resultado (${secs.toFixed(0)} s) ===`);
console.log(`Corridas: ${final}`);
console.log(`Comida:   ${foodFinal}`);
console.log(
  `Entregas concluídas pelos motoboys: ${delivered} (${(delivered / (secs / 60)).toFixed(0)}/min)`,
);
console.log('\nTempo de resposta (ms):');
console.log(
  'operação'.padEnd(30),
  'qtd'.padStart(6),
  'p50'.padStart(7),
  'p95'.padStart(7),
  'p99'.padStart(7),
  'máx'.padStart(7),
);
for (const [op, a] of Object.entries(lat).sort()) {
  a.sort((x, y) => x - y);
  console.log(
    op.padEnd(30),
    String(a.length).padStart(6),
    ...[50, 95, 99].map((p) => pct(a, p).toFixed(0).padStart(7)),
    a[a.length - 1].toFixed(0).padStart(7),
  );
}
console.log('\nErros:');
for (const [k, v] of Object.entries(errs).sort((a, b) => b[1] - a[1]))
  console.log(`  ${String(v).padStart(5)} × ${k}`);
console.log('\nInvariantes (tudo deve ser 0):');
let bad = 0;
for (const [k, v] of Object.entries(checks)) {
  console.log(`  ${v === '0' ? '✔' : '✘'} ${k}: ${v}`);
  if (v !== '0') bad++;
}
process.exit(bad ? 1 : 0);
