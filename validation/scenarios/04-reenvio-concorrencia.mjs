// Cenário 4 · Reenvio e concorrência: clique duplo, resposta perdida, dois atendentes, dois motoboys.
import { randomUUID } from 'node:crypto';
import { ID, as, check, checkout, ITENS_PIZZA, one, pool, save, sys } from '../lib.mjs';

const attempt = (n, key, items = ITENS_PIZZA) =>
  checkout(n, 'dinheiro', ID.lojaA, items, undefined, key);

const countOrders = async (n) =>
  (
    await one(null, 'select count(*)::int c from public.food_orders where customer_id = $1', [
      ID.cliente(n),
    ])
  ).c;

// a) Clique duplo: 2 e 10 envios simultâneos do mesmo cliente (conexões separadas, como 2 requisições HTTP).
for (const [n, k] of [
  [10, 2],
  [11, 10],
]) {
  const key = randomUUID();
  const rs = await Promise.all(Array.from({ length: k }, () => attempt(n, key)));
  const ok = rs.filter((r) => r.ok).length;
  const errs = [...new Set(rs.filter((r) => !r.ok).map((r) => r.error))];
  check(
    `clique duplo (${k} envios simultâneos) gera 1 pedido`,
    (await countOrders(n)) === 1 &&
      ok === k &&
      new Set(rs.map((r) => r.rows?.[0]?.o?.id)).size === 1,
    `${ok} ok · erros: ${errs.join(' | ')}`,
  );
}
// Cliente sem conta de pontos criada ainda (primeiro pedido da vida).
await sys('delete from public.reward_accounts where profile_id = $1', [ID.cliente(12)]);
{
  const rs = await Promise.all(Array.from({ length: 5 }, () => checkout(12)));
  check(
    'clique duplo no 1º pedido da conta (5 simultâneos) gera 1 pedido',
    (await countOrders(12)) === 1,
    `${rs.filter((r) => r.ok).length} ok`,
  );
}

// b) Resposta perdida: o banco salvou, o app não soube e o cliente toca de novo.
{
  const key = randomUUID();
  const first = await attempt(13, key);
  const retry = await attempt(13, key);
  check(
    'reenvio logo após resposta perdida não duplica',
    (await countOrders(13)) === 1,
    `reenvio: ${retry.ok ? 'retornou um pedido' : retry.error}`,
  );
  check(
    'reenvio devolve o pedido já criado (idempotente)',
    retry.ok && retry.rows?.[0]?.o?.id === first.rows[0].o.id,
    retry.error ?? retry.rows?.[0]?.o?.id,
  );
  // Mesmo reenvio 3 minutos depois (ex.: app reabriu e reenviou o rascunho).
  await sys(
    "update public.food_orders set created_at = now() - interval '3 minutes' where customer_id = $1",
    [ID.cliente(13)],
  );
  const late = await attempt(13, key);
  check(
    'reenvio do mesmo carrinho após 2 min não duplica',
    (await countOrders(13)) === 1 && late.rows?.[0]?.o?.id === first.rows[0].o.id,
    `${await countOrders(13)} pedido(s) no banco`,
  );
  const conflict = await attempt(13, key, [{ ...ITENS_PIZZA[0], qty: 2 }]);
  check('mesma chave com carrinho alterado é recusada', !conflict.ok);
  const second = await attempt(13, randomUUID());
  check(
    'uma compra nova e igual, com chave nova, é permitida',
    second.ok && second.rows[0].o.id !== first.rows[0].o.id && (await countOrders(13)) === 2,
  );
  const other = await attempt(14, key);
  check(
    'a chave não dá acesso ao pedido de outro cliente',
    other.ok && other.rows[0].o.customer_id === ID.cliente(14),
  );
}

// c) Dois atendentes aceitam o mesmo pedido ao mesmo tempo.
const f = (await checkout(20)).rows[0].o;
{
  const [a, b] = await Promise.all([
    as(ID.atendente1, "select (public.food_order_transition($1, 'em_preparo', 20)).status s", [
      f.id,
    ]),
    as(ID.atendente2, "select (public.food_order_transition($1, 'em_preparo', 30)).status s", [
      f.id,
    ]),
  ]);
  const deliveries = (
    await one(null, 'select count(*)::int c from public.orders where food_order_id = $1', [f.id])
  ).c;
  const events = (
    await one(
      null,
      "select count(*)::int c from public.food_order_events where food_order_id = $1 and status = 'aceito'",
      [f.id],
    )
  ).c;
  check(
    'dois atendentes: só um aceite vale',
    [a.ok, b.ok].filter(Boolean).length === 1,
    `A:${a.ok ? 'ok' : a.error} · B:${b.ok ? 'ok' : b.error}`,
  );
  check('dois atendentes: 1 entrega criada', deliveries === 1, `${deliveries}`);
  check('dois atendentes: 1 evento "aceito"', events === 1, `${events}`);
}
// d) Dois atendentes marcam pronto ao mesmo tempo (dispara o despacho).
{
  const [a, b] = await Promise.all([
    as(ID.atendente1, "select (public.food_order_transition($1, 'pronto')).status s", [f.id]),
    as(ID.atendente2, "select (public.food_order_transition($1, 'pronto')).status s", [f.id]),
  ]);
  const d = await one(null, 'select id from public.orders where food_order_id = $1', [f.id]);
  const offers = await one(
    null,
    'select count(*)::int c, count(distinct courier_id)::int u from public.order_offers where order_id = $1',
    [d.id],
  );
  check(
    'pronto duplo: só um vale',
    [a.ok, b.ok].filter(Boolean).length === 1,
    `A:${a.ok ? 'ok' : a.error} · B:${b.ok ? 'ok' : b.error}`,
  );
  check(
    'pronto duplo: sem oferta duplicada',
    offers.c === offers.u && offers.c <= 3,
    `${offers.c} ofertas / ${offers.u} motoboys`,
  );

  // e) Dois motoboys aceitam a mesma entrega ao mesmo tempo.
  const offs = (
    await sys(
      'select id, courier_id from public.order_offers where order_id = $1 and response is null',
      [d.id],
    )
  ).rows;
  const rs = await Promise.all(
    offs.map((o) => as(o.courier_id, 'select (public.respond_offer($1, true)).response r', [o.id])),
  );
  const final = await one(null, 'select status, courier_id from public.orders where id = $1', [
    d.id,
  ]);
  const aceitas = (
    await one(
      null,
      "select count(*)::int c from public.order_offers where order_id = $1 and response = 'aceita'",
      [d.id],
    )
  ).c;
  check(
    `${offs.length} motoboys aceitam juntos: 1 vence`,
    rs.filter((r) => r.ok).length === 1 && aceitas === 1,
    rs.map((r) => (r.ok ? 'ok' : r.error)).join(' | '),
  );
  check(
    'entrega fica com o motoboy vencedor',
    final.status === 'aceita' && offs.some((o) => o.courier_id === final.courier_id),
  );
}

// f) Cliente cancela enquanto a loja aceita.
{
  const g = (await checkout(21)).rows[0].o;
  const [x, y] = await Promise.all([
    as(ID.cliente(21), 'select (public.food_order_cancel($1)).status s', [g.id]),
    as(ID.atendente1, "select (public.food_order_transition($1, 'em_preparo', 20)).status s", [
      g.id,
    ]),
  ]);
  const st = await one(
    null,
    "select status, (select count(*)::int from public.orders o where o.food_order_id = f.id and o.status not in ('cancelada')) d from public.food_orders f where id = $1",
    [g.id],
  );
  check(
    'cancelar × aceitar ao mesmo tempo: estado final coerente',
    (st.status === 'cancelado' && st.d === 0) || (st.status === 'em_preparo' && st.d === 1),
    `cliente:${x.ok ? 'ok' : x.error} · loja:${y.ok ? 'ok' : y.error} → ${st.status}, entregas ativas ${st.d}`,
  );
}

const failed = save('04-reenvio-concorrencia.json');
await pool.end();
process.exit(failed ? 1 : 0);
