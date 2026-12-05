// Cenário 3 · Pico: N pedidos chegando numa janela de 15 min (comprimida), com rajada inicial,
// 2 atendentes movimentando o painel e 10 motoboys aceitando e entregando.
// Uso: ORDERS=25 WINDOW_S=90 BURST=10 node scenarios/03-pico.mjs
import { ID, as, check, checkout, one, pool, save, stats, sys } from '../lib.mjs';

const ORDERS = Number(process.env.ORDERS ?? 25);
const WINDOW_S = Number(process.env.WINDOW_S ?? 90); // 15 min reais comprimidos (90 s = 10×)
const BURST = Number(process.env.BURST ?? Math.min(10, Math.floor(ORDERS / 2)));
const POLL_MS = Number(process.env.POLL_MS ?? 1000); // busca do painel (no app: evento em tempo real ou 15 s)
const SCALE = (15 * 60) / WINDOW_S;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = performance.now();
const now = () => performance.now() - t0;

// Chegadas: rajada em t=0 e o resto espalhado na janela.
const arrivals = [
  ...Array(BURST).fill(0),
  ...Array.from({ length: ORDERS - BURST }, () => Math.random() * WINDOW_S * 1000),
].sort((a, b) => a - b);

const attempts = [];
const saved = new Map(); // id → { committedAt, firstSeen }
const saveMs = [];
const errors = [];
let fetches = [],
  inflight = 0,
  maxInflight = 0;
const accErrors = [];
let stop = false;

async function client(i, at) {
  await sleep(at);
  const n = i + 1;
  attempts.push(n);
  const r = await checkout(n);
  if (!r.ok) return errors.push(r.error);
  saveMs.push(r.ms);
  saved.set(r.rows[0].o.id, { committedAt: now(), firstSeen: null, seenBy: new Set() });
}

// Atendente: busca a lista, aceita "novo" e marca "pronto" o que já passou do preparo (comprimido).
async function attendant(uid, name) {
  while (!stop) {
    const start = now();
    inflight++;
    maxInflight = Math.max(maxInflight, inflight);
    const r = await as(uid, 'select public.restaurant_orders($1) as l', [ID.lojaA]);
    inflight--;
    const end = now();
    fetches.push({ ms: end - start, n: r.ok ? r.rows[0].l.length : -1, who: name });
    if (r.ok) {
      for (const o of r.rows[0].l) {
        const s = saved.get(o.id);
        if (s && s.firstSeen === null && end >= s.committedAt) s.firstSeen = end;
        if (s) s.seenBy.add(name);
      }
      for (const o of r.rows[0].l) {
        if (o.status === 'novo') {
          const a = await as(
            uid,
            "select (public.food_order_transition($1, 'em_preparo', 5)).status",
            [o.id],
          );
          if (!a.ok) accErrors.push(a.error);
        } else if (
          o.status === 'em_preparo' &&
          Date.now() - Date.parse(o.accepted_at) > (5 * 60_000) / SCALE
        ) {
          const a = await as(uid, "select (public.food_order_transition($1, 'pronto')).status", [
            o.id,
          ]);
          if (!a.ok) accErrors.push(a.error);
        }
      }
    }
    await sleep(POLL_MS);
  }
}

// Motoboys: aceitam a oferta que chega e entregam (~12 min de rua, comprimidos).
const offerErrors = [];
async function courier(k) {
  const uid = ID.motoboy(k);
  while (!stop) {
    const off = await as(
      uid,
      'select id, order_id from public.order_offers where courier_id = auth.uid() and response is null and expires_at > now() limit 1',
    );
    if (off.ok && off.rows[0]) {
      const r = await as(uid, 'select (public.respond_offer($1, true)).response', [off.rows[0].id]);
      if (!r.ok) offerErrors.push(r.error);
      else {
        const oid = off.rows[0].order_id;
        for (const to of ['a_caminho_retirada', 'coletado', 'em_transito']) {
          await sleep((3 * 60_000) / SCALE);
          const t = await as(uid, `select (public.transition_order($1, '${to}')).status`, [oid]);
          if (!t.ok) offerErrors.push(`${to}: ${t.error}`);
        }
        const cust = await one(null, 'select customer_id from public.orders where id = $1', [oid]);
        const code = await one(cust.customer_id, 'select public.get_security_code($1) c', [oid]);
        await as(uid, 'select public.verify_security_code($1, $2)', [oid, code.c]);
        const e = await as(uid, "select (public.transition_order($1, 'entregue')).status", [oid]);
        if (!e.ok) offerErrors.push(`entregue: ${e.error}`);
      }
    }
    await sleep(300);
  }
}

// "pg_cron": vence ofertas não respondidas (a cada minuto no real, comprimido aqui).
async function cron() {
  while (!stop) {
    await sleep(60_000 / SCALE);
    await sys('select public.expire_offers()');
    await sys('select public.release_scheduled_orders()');
    await sys('select public.food_retry_dispatch_tick()');
  }
}

const workers = [
  attendant(ID.atendente1, 'atendente1'),
  attendant(ID.atendente2, 'atendente2'),
  ...Array.from({ length: 10 }, (_, k) => courier(k + 1)),
  cron(),
];
await Promise.all(arrivals.map((at, i) => client(i, at)));
// Deixa a operação terminar. Com 10 motoboys e ~12 min por entrega, cabem ~10 entregas a cada
// 15 min simulados; o prazo cresce com o pico (50 pedidos → 90 min simulados).
const DEADLINE_MIN = Number(
  process.env.DEADLINE_MIN ?? Math.max(25, Math.ceil(ORDERS / 10) * 15 + 15),
);
const deadline = now() + (DEADLINE_MIN * 60_000) / SCALE;
while (now() < deadline) {
  const pend = await one(
    null,
    "select count(*)::int c from public.food_orders where status not in ('entregue','recusado','cancelado')",
  );
  if (pend.c === 0) break;
  await sleep(500);
}
stop = true;
await Promise.allSettled(workers);

const db = await one(
  null,
  `select
  (select count(*)::int from public.food_orders) pedidos,
  (select count(*)::int from public.food_orders where status = 'entregue') entregues,
  (select count(*)::int from public.food_orders where status not in ('entregue','recusado','cancelado')) abertos,
  (select json_object_agg(status, c) from (select status, count(*)::int c from public.food_orders group by 1) s) por_status,
  (select count(*)::int from public.orders where food_order_id is not null) entregas,
  (select count(*)::int from (select food_order_id from public.orders where food_order_id is not null and status <> 'cancelada' group by 1 having count(*) > 1) d) despachos_duplicados,
  (select count(*)::int from public.order_offers) ofertas,
  (select count(*)::int from public.orders where status = 'sem_profissionais') sem_motoboy,
  (select json_object_agg(status, c) from (select status, count(*)::int c from public.orders where food_order_id is not null group by 1) s) entregas_por_status,
  (select round(extract(epoch from max(delivered_at) - min(created_at)) / 60 * ${SCALE})::int from public.food_orders where status = 'entregue') minutos_ate_ultima_entrega,
  (select count(*)::int from (select order_id from public.wallet_entries where kind = 'ganho' group by 1 having count(*) > 1) w) ganho_duplicado`,
);
const vis = [...saved.values()]
  .filter((s) => s.firstSeen !== null)
  .map((s) => s.firstSeen - s.committedAt);
const seenBoth = [...saved.values()].filter((s) => s.seenBy.size === 2).length;
const out = {
  cenario: { ORDERS, WINDOW_S, SCALE, BURST, POLL_MS },
  tentativas: attempts.length,
  salvos: saved.size,
  erros_checkout: errors,
  exibidos_no_painel: vis.length,
  vistos_pelos_dois_atendentes: seenBoth,
  salvar_ms: stats(saveMs),
  aparecer_no_painel_ms: stats(vis),
  busca_painel_ms: stats(fetches.map((f) => f.ms)),
  buscas: fetches.length,
  buscas_simultaneas_max_dois_paineis: maxInflight,
  conflitos_atendentes: accErrors.length,
  conflitos_exemplos: [...new Set(accErrors)].slice(0, 3),
  erros_ofertas: offerErrors.length,
  erros_ofertas_exemplos: [...new Set(offerErrors)].slice(0, 3),
  banco: db,
};
console.log(JSON.stringify(out, null, 2));
check(
  `pico ${ORDERS}: todo pedido tentado foi salvo`,
  saved.size === attempts.length,
  `${saved.size}/${attempts.length}`,
);
check(
  `pico ${ORDERS}: banco tem exatamente os pedidos salvos`,
  db.pedidos === saved.size,
  `${db.pedidos}`,
);
check(
  `pico ${ORDERS}: todo pedido salvo apareceu no painel`,
  vis.length === saved.size,
  `${vis.length}/${saved.size}`,
);
check(
  `pico ${ORDERS}: 1 entrega por pedido (sem despacho duplicado)`,
  db.despachos_duplicados === 0 && db.entregas === saved.size,
  `${db.entregas} entregas`,
);
check(
  `pico ${ORDERS}: todos entregues ao fim`,
  db.entregues === saved.size,
  JSON.stringify(db.por_status),
);
check(`pico ${ORDERS}: nenhum ganho duplicado`, db.ganho_duplicado === 0);
const failed = save(`03-pico-${ORDERS}.json`, out);
await pool.end();
process.exit(failed ? 1 : 0);
