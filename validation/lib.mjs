// Utilitários da validação: cada chamada roda como o PostgREST faria (papel `authenticated`
// + JWT em request.jwt.claims, uma transação por chamada). Banco: Postgres LOCAL isolado.
import pg from 'pg';
import { writeFileSync, mkdirSync } from 'node:fs';

const PORT = process.env.MF_PGPORT ?? '54329';
if (process.env.PGHOST && !['/tmp', 'localhost', '127.0.0.1'].includes(process.env.PGHOST))
  throw new Error('Recusado: a validação só roda no Postgres local isolado.');
export const pool = new pg.Pool({
  host: '/tmp',
  port: Number(PORT),
  user: 'postgres',
  database: 'mf',
  max: 120,
});

export const ID = {
  city: '00000000-0000-4000-c000-000000000001',
  lojaA: 'b0000000-0000-4000-b000-00000000000a',
  lojaB: 'b0000000-0000-4000-b000-00000000000b',
  donoA: 'aaaaaaaa-0000-4000-a000-000000000001',
  atendente1: 'aaaaaaaa-0000-4000-a000-000000000002',
  atendente2: 'aaaaaaaa-0000-4000-a000-000000000003',
  donoB: 'aaaaaaaa-0000-4000-a000-000000000004',
  pizza: 'e0000000-0000-4000-b000-000000000001',
  refri: 'e0000000-0000-4000-b000-000000000002',
  xburger: 'e0000000-0000-4000-b000-000000000003',
  cliente: (n) => `cccccccc-0000-4000-a000-${String(n).padStart(12, '0')}`,
  endereco: (n) => `f0000000-0000-4000-a000-${String(n).padStart(12, '0')}`,
  motoboy: (n) => `dddddddd-0000-4000-a000-${String(n).padStart(12, '0')}`,
};

/** Chamada como usuário logado (uid) ou como sistema (uid = null, papel postgres). */
export async function as(uid, sql, params = [], client) {
  const c = client ?? (await pool.connect());
  const t0 = performance.now();
  try {
    await c.query('begin');
    if (uid) {
      await c.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: uid, role: 'authenticated' }),
      ]);
      await c.query('set local role authenticated');
    }
    const r = await c.query(sql, params);
    await c.query('commit');
    return { ok: true, rows: r.rows, ms: performance.now() - t0 };
  } catch (e) {
    await c.query('rollback').catch(() => undefined);
    return { ok: false, error: e.message, ms: performance.now() - t0 };
  } finally {
    if (!client) c.release();
  }
}
export const sys = (sql, params) => as(null, sql, params);
export const one = async (uid, sql, params) => {
  const r = await as(uid, sql, params);
  if (!r.ok) throw new Error(r.error);
  return r.rows[0];
};

export const pct = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return +s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)].toFixed(1);
};
export const stats = (arr) => ({
  n: arr.length,
  p50: pct(arr, 50),
  p95: pct(arr, 95),
  max: arr.length ? +Math.max(...arr).toFixed(1) : null,
});

const results = [];
export function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} · ${name}${detail ? ` · ${detail}` : ''}`);
  return !!ok;
}
export function save(file, extra = {}) {
  mkdirSync(new URL('./evidence/', import.meta.url), { recursive: true });
  const out = { at: new Date().toISOString(), results, ...extra };
  writeFileSync(new URL(`./evidence/${file}`, import.meta.url), JSON.stringify(out, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(
    `\n${results.length - failed}/${results.length} verificações passaram → evidence/${file}`,
  );
  return failed;
}

/** Itens no formato que o app manda (bagItems). */
export const ITENS_PIZZA = [
  { item_id: ID.pizza, qty: 1, options: [], notes: null },
  { item_id: ID.refri, qty: 1, options: [], notes: null },
];
/** Checkout como o app: `idem` é a chave da tentativa (o app manda uma por carrinho). */
export const checkout = (
  n,
  pay = 'dinheiro',
  restaurant = ID.lojaA,
  items = ITENS_PIZZA,
  client,
  idem = null,
) =>
  as(
    ID.cliente(n),
    `select row_to_json(f) as o from public.food_order_create(
       p_restaurant => $1, p_items => $2::jsonb, p_dropoff => $3::jsonb, p_payment_method => $4::public.payment_method,
       p_idem => $5) f`,
    [restaurant, JSON.stringify(items), JSON.stringify({ address_id: ID.endereco(n) }), pay, idem],
    client,
  );
export const painel = (uid, restaurant = ID.lojaA) =>
  as(uid, 'select public.restaurant_orders($1) as l', [restaurant]);
