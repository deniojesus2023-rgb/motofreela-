// Cenário 2 · Pedido completo: checkout → painel → aceite → pronto → despacho → motoboy → entrega.
import { ID, as, check, checkout, one, painel, pool, save, sys } from '../lib.mjs';

const log = [];
const N = 1; // cliente 1

// Orçamento que o app mostra antes do botão "Fazer pedido".
const q = await one(ID.cliente(N), 'select public.food_quote($1, $2::jsonb, $3::jsonb) as q', [
  ID.lojaA,
  JSON.stringify([
    { item_id: ID.pizza, qty: 1, options: [], notes: null },
    { item_id: ID.refri, qty: 1, options: [], notes: null },
  ]),
  JSON.stringify({ address_id: ID.endereco(N) }),
]);
log.push({ etapa: 'orçamento', q: q.q });

const c = await checkout(N, 'dinheiro');
check('checkout salva o pedido (dinheiro)', c.ok, c.error ?? `${c.ms.toFixed(1)} ms`);
const f = c.rows[0].o;
log.push({ etapa: 'checkout', ms: c.ms, pedido: f });
check('subtotal = soma dos itens', Number(f.subtotal) === 71.9, `subtotal ${f.subtotal}`);
check(
  'total = subtotal + frete − descontos',
  Number(f.total) ===
    +(
      Number(f.subtotal) +
      Number(f.delivery_fee) -
      Number(f.delivery_discount) -
      Number(f.discount_coupon) -
      Number(f.discount_points)
    ).toFixed(2),
  `frete ${f.delivery_fee} · total ${f.total}`,
);
check(
  'total do pedido = total do orçamento',
  Number(f.total) === Number(q.q.total),
  `orçamento ${q.q.total}`,
);
check('dinheiro fica "pendente" até a entrega', f.payment_status === 'pendente', f.payment_status);

let p = await painel(ID.atendente1);
const naLista = p.rows[0].l.find((x) => x.id === f.id);
check('pedido aparece no painel da loja como "novo"', naLista?.status === 'novo');

const ac = await as(
  ID.atendente1,
  "select row_to_json(x) o from public.food_order_transition($1, 'em_preparo', 25) x",
  [f.id],
);
check('atendente aceita (em preparo, 25 min)', ac.ok, ac.error ?? '');
const deliv = await one(
  null,
  'select id, status, scheduled_for, courier_amount, price_total from public.orders where food_order_id = $1',
  [f.id],
);
check(
  'entrega criada e aguardando a hora (pendente)',
  deliv?.status === 'pendente',
  JSON.stringify(deliv),
);

const pr = await as(
  ID.atendente2,
  "select row_to_json(x) o from public.food_order_transition($1, 'pronto') x",
  [f.id],
);
check('outro atendente marca pronto', pr.ok, pr.error ?? '');
const d2 = await one(null, 'select status from public.orders where id = $1', [deliv.id]);
const offers = (
  await sys(
    'select id, courier_id, expires_at, response from public.order_offers where order_id = $1',
    [deliv.id],
  )
).rows;
check('pronto → busca motoboy na hora', d2.status === 'buscando', d2.status);
check(
  'ofertas enviadas para até 3 motoboys próximos',
  offers.length >= 1 && offers.length <= 3,
  `${offers.length} ofertas`,
);
const longe = offers.some(
  (o) => o.courier_id === ID.motoboy(11) || o.courier_id === ID.motoboy(12),
);
check('nenhuma oferta para motoboy fora do raio', !longe);
const notifOferta = (
  await sys(
    "select count(*)::int n from public.notifications where template = 'nova_entrega' and payload->>'order_id' = $1",
    [deliv.id],
  )
).rows[0].n;
check(
  'cada oferta gera aviso (simulado, não sai da máquina)',
  notifOferta === offers.length,
  `${notifOferta} avisos`,
);

const of = offers[0];
const acc = await as(
  of.courier_id,
  'select row_to_json(x) o from public.respond_offer($1, true) x',
  [of.id],
);
check('motoboy aceita a oferta', acc.ok, acc.error ?? '');
const rest = (
  await sys('select response from public.order_offers where order_id = $1 and id <> $2', [
    deliv.id,
    of.id,
  ])
).rows;
check(
  'demais ofertas expiram',
  rest.every((r) => r.response === 'expirada'),
);

for (const to of ['a_caminho_retirada', 'coletado', 'em_transito']) {
  const t = await as(of.courier_id, `select (public.transition_order($1, '${to}')).status`, [
    deliv.id,
  ]);
  check(`motoboy → ${to}`, t.ok, t.error ?? '');
}
const code = await one(ID.cliente(N), 'select public.get_security_code($1) c', [deliv.id]);
const wrong = await one(of.courier_id, "select public.verify_security_code($1, '0000') r", [
  deliv.id,
]);
check('código errado é recusado', wrong.r.ok === false || code.c === '0000');
const ver = await one(of.courier_id, 'select public.verify_security_code($1, $2) r', [
  deliv.id,
  code.c,
]);
check('código certo do cliente libera a entrega', ver.r.ok === true);
const ent = await as(of.courier_id, "select (public.transition_order($1, 'entregue')).status", [
  deliv.id,
]);
check('motoboy conclui a entrega', ent.ok, ent.error ?? '');

// O que cada um vê no fim.
const viewCli = await one(
  ID.cliente(N),
  'select status, payment_status, delivered_at is not null d from public.food_orders where id = $1',
  [f.id],
);
const evs = (
  await as(
    ID.cliente(N),
    'select status from public.food_order_events where food_order_id = $1 order by created_at, id',
    [f.id],
  )
).rows.map((r) => r.status);
check(
  'cliente vê "entregue" e pagamento "pago"',
  viewCli.status === 'entregue' && viewCli.payment_status === 'pago',
  JSON.stringify(viewCli),
);
check(
  'linha do tempo do cliente completa',
  ['novo', 'aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito', 'entregue'].every((s) =>
    evs.includes(s),
  ),
  evs.join(' → '),
);
p = await painel(ID.atendente1);
check(
  'painel da loja mostra "entregue" com motoboy',
  p.rows[0].l.find((x) => x.id === f.id)?.status === 'entregue' &&
    !!p.rows[0].l.find((x) => x.id === f.id)?.delivery?.courier,
);
const viewMoto = await one(of.courier_id, 'select status from public.orders where id = $1', [
  deliv.id,
]);
check('parceiro vê a entrega concluída', viewMoto?.status === 'entregue');
const wallet = await one(
  null,
  "select amount from public.wallet_entries where order_id = $1 and kind = 'ganho'",
  [deliv.id],
);
check(
  'ganho do motoboy lançado uma vez',
  Number(wallet?.amount) === Number(deliv.courier_amount),
  `R$ ${wallet?.amount}`,
);
const pend = await one(null, 'select count(*)::int n from public.reward_ledger where ref_id = $1', [
  f.id,
]);
log.push({
  etapa: 'fim',
  cliente: viewCli,
  eventos: evs,
  rewards_lancamentos: pend.n,
  delivery_price: deliv.price_total,
});

// Pix/cartão: o checkout aceita, mas sem gateway o pedido nasce "pago" (simulado).
const c2 = await checkout(2, 'pix');
check(
  'Pix simulado: pedido nasce "pago" sem cobrança real (payments_live = false)',
  c2.ok && c2.rows[0].o.payment_status === 'pago',
  c2.error ?? c2.rows[0].o.payment_status,
);

const failed = save('02-pedido-completo.json', { log });
await pool.end();
process.exit(failed ? 1 : 0);
