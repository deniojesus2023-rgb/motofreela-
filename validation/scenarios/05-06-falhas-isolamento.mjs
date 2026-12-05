// Cenários 5 e 6 (parte de banco) · falhas/recuperação e separação entre lojas.
import { ID, as, check, checkout, one, painel, pool, save, sys } from '../lib.mjs';

const status = async (id) =>
  await one(null, 'select status, payment_status from public.food_orders where id = $1', [id]);
const deliveryOf = async (id) =>
  one(
    null,
    "select id, status, courier_id from public.orders where food_order_id = $1 and status <> 'cancelada' order by created_at desc limit 1",
    [id],
  );

// ── 5. Falhas e recuperação ────────────────────────────────────────────────
// Pedido salvo "durante a queda" aparece na próxima busca do painel (o que o polling de 15 s faz).
{
  const before = (await painel(ID.atendente1)).rows[0].l.length;
  const f = (await checkout(30)).rows[0].o;
  const after = (await painel(ID.atendente1)).rows[0].l;
  check(
    'pedido feito com o painel "offline" aparece na busca seguinte',
    after.length === before + 1 && after.some((x) => x.id === f.id),
  );
  check(
    'recarregar a página não relança pedido',
    (
      await one(null, 'select count(*)::int c from public.food_orders where customer_id = $1', [
        ID.cliente(30),
      ])
    ).c === 1,
  );
}
// Loja recusa (Pix simulado pago → estornado).
{
  const f = (await checkout(31, 'pix')).rows[0].o;
  const r = await as(
    ID.atendente1,
    "select (public.food_order_transition($1, 'recusado', null, 'Acabou a massa')).status",
    [f.id],
  );
  const s = await status(f.id);
  check(
    'loja recusa com motivo → cliente vê "recusado" e pagamento estornado',
    r.ok && s.status === 'recusado' && s.payment_status === 'estornado',
    JSON.stringify(s),
  );
  const sem = await as(
    ID.atendente1,
    "select (public.food_order_transition($1, 'recusado', null, '')).status",
    [(await checkout(32)).rows[0].o.id],
  );
  check('recusa sem motivo é bloqueada', !sem.ok, sem.error);
}
// Ninguém aceita dentro do prazo (3 min) → recusado automático.
{
  const f = (await checkout(33)).rows[0].o;
  await sys(
    "update public.food_orders set accept_deadline = now() - interval '1 second' where id = $1",
    [f.id],
  );
  await sys('select public.food_accept_timeout()');
  const s = await status(f.id);
  check(
    'prazo de aceite vencido → recusado automático',
    s.status === 'recusado',
    JSON.stringify(s),
  );
  const late = await as(
    ID.atendente1,
    "select (public.food_order_transition($1, 'em_preparo', 20)).status",
    [f.id],
  );
  check('aceite depois do prazo é bloqueado', !late.ok, late.error);
  const deadline = await one(
    null,
    "select value #>> '{}' v from private.settings where key = 'food_accept_deadline_min'",
  );
  check(`prazo de aceite configurado: ${deadline.v} min`, Number(deadline.v) === 10);
}
// Prazo de 10 min com lembretes: loja aos 3 e 6 min, admin aos 8 min, recusa só aos 10.
{
  const f = (await checkout(40)).rows[0].o;
  const dl = (new Date(f.accept_deadline) - new Date(f.created_at)) / 60000;
  check(
    'prazo de aceite do pedido novo é de 10 min',
    Math.round(dl) === 10,
    `${dl.toFixed(1)} min`,
  );
  const count = async (tpl, extra = '') =>
    (
      await one(
        null,
        `select count(*)::int c from public.notifications where template = $1 and payload->>'order_id' = $2 ${extra}`,
        [tpl, f.id],
      )
    ).c;
  const base = await count('food_novo_pedido');
  const age = async (m) => {
    await sys(
      `update public.food_orders set created_at = now() - interval '${m} minutes' where id = $1`,
      [f.id],
    );
    await sys('select public.food_accept_reminders()');
  };
  await age(2);
  check('antes de 3 min: sem lembrete', (await count('food_novo_pedido')) === base);
  await age(4);
  check(
    'aos 3 min: lembrete para a equipe da loja (3 pessoas)',
    (await count('food_novo_pedido')) === base + 3,
  );
  await age(4);
  check('o mesmo lembrete não repete', (await count('food_novo_pedido')) === base + 3);
  await age(7);
  check('aos 6 min: 2º lembrete', (await count('food_novo_pedido')) === base + 6);
  await age(9);
  check('aos 8 min: admin é avisado', (await count('food_alerta_admin')) === 1);
  await sys('select public.food_accept_timeout()');
  check('aos 9 min o pedido continua esperando a loja', (await status(f.id)).status === 'novo');
  const ok = await as(
    ID.atendente1,
    "select (public.food_order_transition($1, 'em_preparo', 25)).status",
    [f.id],
  );
  check('a loja ainda consegue aceitar aos 9 min', ok.ok, ok.error ?? '');
}

// Cliente cancela antes do aceite.
{
  const f = (await checkout(34)).rows[0].o;
  const r = await as(ID.cliente(34), 'select (public.food_order_cancel($1)).status', [f.id]);
  check(
    'cliente cancela antes do aceite',
    r.ok && (await status(f.id)).status === 'cancelado',
    r.error ?? '',
  );
}
// Sem motoboy livre: todos offline → "sem motoboy"; volta 1 online → "Procurar de novo" despacha.
{
  await sys('update public.couriers set online = false');
  const f = (await checkout(35)).rows[0].o;
  await as(ID.atendente1, "select public.food_order_transition($1, 'em_preparo', 5)", [f.id]);
  await as(ID.atendente1, "select public.food_order_transition($1, 'pronto')", [f.id]);
  let d = await deliveryOf(f.id);
  check(
    'sem motoboy online → entrega fica "sem_profissionais"',
    d.status === 'sem_profissionais',
    d.status,
  );
  await sys('update public.couriers set online = true where profile_id = $1', [ID.motoboy(1)]);
  await sys('select public.expire_offers()');
  d = await deliveryOf(f.id);
  check(
    'motoboy volta a ficar livre: o sistema procura sozinho',
    d.status === 'buscando',
    `entrega: ${d.status}`,
  );
  // Se a busca automática já destravou, o botão responde que já está procurando (sem duplicar).
  const auto = d.status === 'buscando';
  const rd = await as(ID.atendente1, 'select (public.food_redispatch($1)).status s', [f.id]);
  d = await deliveryOf(f.id);
  const offers = (
    await one(
      null,
      'select count(*)::int c from public.order_offers where order_id = $1 and response is null',
      [d.id],
    )
  ).c;
  check(
    '"Procurar de novo" da loja despacha de novo',
    (rd.ok || auto) && d.status === 'buscando' && offers === 1,
    `${rd.error ?? 'ok'} · ${offers} oferta`,
  );
  // Motoboy aceita e desiste antes de coletar → nova busca automática, sem pedido novo.
  const off = await one(
    null,
    'select id from public.order_offers where order_id = $1 and response is null',
    [d.id],
  );
  await as(ID.motoboy(1), 'select public.respond_offer($1, true)', [off.id]);
  await sys('update public.couriers set online = true');
  const gv = await as(
    ID.motoboy(1),
    "select (public.transition_order($1, 'cancelada', 'Pneu furado')).status",
    [d.id],
  );
  const d2 = await deliveryOf(f.id);
  const total = (
    await one(null, 'select count(*)::int c from public.orders where food_order_id = $1', [f.id])
  ).c;
  check(
    'motoboy desiste → nova entrega procurada sozinha, mesmo pedido',
    gv.ok && d2 && d2.id !== d.id && d2.status === 'buscando',
    `${gv.error ?? 'desistência aceita'} · entregas do pedido: ${total}, ativa: ${d2?.status ?? 'nenhuma'}`,
  );
  if (!d2) {
    const fx = await status(f.id);
    const rd2 = await as(ID.atendente1, 'select (public.food_redispatch($1)).status', [f.id]);
    const sd2 = await as(ID.atendente1, 'select (public.food_store_delivers($1)).status', [f.id]);
    check(
      'loja consegue destravar o pedido sozinha',
      rd2.ok || sd2.ok,
      `pedido "${fx.status}" · Procurar de novo: ${rd2.error ?? 'ok'} · A loja entrega: ${sd2.error ?? 'ok'}`,
    );
  }
  check(
    'pedido do Food continua 1 só',
    (
      await one(null, 'select count(*)::int c from public.food_orders where customer_id = $1', [
        ID.cliente(35),
      ])
    ).c === 1,
  );
  await sys('update public.couriers set online = true');
}

// ── 6. Separação entre lojas ──────────────────────────────────────────────
{
  const a = (await checkout(36)).rows[0].o;
  const b = (
    await checkout(37, 'dinheiro', ID.lojaB, [
      { item_id: ID.xburger, qty: 2, options: [], notes: null },
    ])
  ).rows[0].o;
  const listaA = (await painel(ID.atendente1, ID.lojaA)).rows[0].l;
  const listaAvendoB = (await painel(ID.atendente1, ID.lojaB)).rows[0].l;
  const listaB = (await painel(ID.donoB, ID.lojaB)).rows[0].l;
  check(
    'loja A não vê pedidos da loja B (painel)',
    !listaA.some((x) => x.id === b.id) && listaAvendoB.length === 0,
  );
  check('loja B vê só os seus', listaB.length >= 1 && listaB.every((x) => x.id !== a.id));
  const selB = await as(
    ID.atendente1,
    'select count(*)::int c from public.food_orders where id = $1',
    [b.id],
  );
  check('loja A não lê o pedido da loja B direto na tabela', selB.ok && selB.rows[0].c === 0);
  const altB = await as(
    ID.atendente1,
    "select (public.food_order_transition($1, 'em_preparo', 20)).status",
    [b.id],
  );
  check('loja A não consegue aceitar pedido da loja B', !altB.ok, altB.error);
  const upd = await as(
    ID.atendente1,
    "update public.food_orders set status = 'cancelado' where id = $1 returning id",
    [b.id],
  );
  check(
    'loja A não altera pedido da B por update direto',
    !upd.ok || upd.rows.length === 0,
    upd.error ?? `${upd.rows.length} linhas`,
  );
  const msgB = await as(
    ID.atendente1,
    'select count(*)::int c from public.threads where food_order_id = $1',
    [b.id],
  );
  check('loja A não vê a conversa do pedido da B', msgB.ok && msgB.rows[0].c === 0);
  const cli = await as(
    ID.cliente(36),
    'select count(*)::int c from public.food_orders where id = $1',
    [b.id],
  );
  check('cliente não vê pedido de outro cliente', cli.ok && cli.rows[0].c === 0);

  // Oferta chega ao parceiro certo e só ele responde.
  await as(ID.donoB, "select public.food_order_transition($1, 'em_preparo', 5)", [b.id]);
  await as(ID.donoB, "select public.food_order_transition($1, 'pronto')", [b.id]);
  const db = await deliveryOf(b.id);
  const offs = (
    await sys(
      'select id, courier_id from public.order_offers where order_id = $1 and response is null',
      [db.id],
    )
  ).rows;
  const target = offs[0];
  const outro = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    .map(ID.motoboy)
    .find((m) => !offs.some((o) => o.courier_id === m));
  const vis = await as(outro, 'select count(*)::int c from public.order_offers where id = $1', [
    target.id,
  ]);
  check('outro motoboy não vê a oferta', vis.ok && vis.rows[0].c === 0);
  const steal = await as(outro, 'select public.respond_offer($1, true)', [target.id]);
  check('outro motoboy não aceita a oferta alheia', !steal.ok, steal.error);
  const ok = await as(target.courier_id, 'select (public.respond_offer($1, true)).response', [
    target.id,
  ]);
  check('o motoboy da oferta aceita', ok.ok, ok.error ?? '');
  const notif = (
    await one(
      null,
      "select count(*)::int c from public.notifications where template = 'nova_entrega' and payload->>'order_id' = $1 and profile_id <> all($2::uuid[])",
      [db.id, offs.map((o) => o.courier_id)],
    )
  ).c;
  check('aviso de oferta só para quem recebeu a oferta', notif === 0);
  const pedLojaB = (
    await one(
      null,
      "select count(*)::int c from public.notifications where template = 'food_novo_pedido' and payload->>'order_id' = $1 and profile_id <> $2",
      [b.id, ID.donoB],
    )
  ).c;
  check('aviso de pedido novo da loja B só para a equipe da B', pedLojaB === 0);
}

const failed = save('05-06-falhas-isolamento.json');
await pool.end();
process.exit(failed ? 1 : 0);
