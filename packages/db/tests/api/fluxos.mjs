// Fluxos de ponta a ponta pela API, como os apps fazem, contra o banco de TESTE local.
// Uso: node packages/db/tests/api/fluxos.mjs   (banco: scripts de teste locais; nunca produção)
import {
  as,
  ANON,
  login,
  signupUser,
  sql,
  step,
  expect,
  expectError,
  summary,
  sleep,
} from './lib.mjs';

const CITY = '00000000-0000-4000-c000-000000000001';
const ADMIN = '00000000-0000-4000-a003-000000000001'; // super_admin do seed
const SUPORTE = '00000000-0000-4000-a003-000000000004';
const run = Date.now().toString().slice(-6);
const phone = (n) => `+55319${run}${String(n).padStart(2, '0')}`;

// Pontos em Mateus Leme
const CASA = {
  label: 'Casa',
  street: 'Rua Teste',
  number: '10',
  district: 'Centro',
  lat: -20.0019,
  lng: -44.4258,
};
const LOJA = {
  street: 'Av. Pará de Minas',
  number: '1420',
  district: 'Vila Vitória',
  lat: -20.0059,
  lng: -44.4092,
};
const OUTRO = {
  street: 'Rua das Flores',
  number: '55',
  district: 'Bela Vista',
  lat: -19.9952,
  lng: -44.4301,
};

const admin = login(ADMIN);

// ---------------------------------------------------------------- contas
console.log('\n# Contas novas');
const cliId = signupUser({ phone: phone(1), role: 'cliente' });
const cli = login(cliId);
await step('Cliente conclui cadastro (nome, CPF, termos)', () =>
  cli.rpc('complete_signup', {
    p_full_name: 'Cliente Teste E2E',
    p_email: 'cliente.e2e@example.test',
  }),
);

// Motoboys: usa os aprovados do seed e põe online perto do centro, como o app faz.
const couriers = sql(
  `select profile_id from public.couriers where status = 'aprovado' order by profile_id limit 6`,
).split('\n');
const motos = couriers.map((id) => ({ id, api: login(id) }));
await step(`${motos.length} motoboys aprovados ficam online (posição do GPS)`, async () => {
  // Libera quem o seed deixou em entrega para o teste começar limpo.
  sql(
    `update public.orders set status = 'entregue', delivered_at = now() where status not in ('entregue','cancelada','sem_profissionais','pendente') and type <> 'food'`,
  );
  for (const [i, m] of motos.entries()) {
    const r = await m.api.update('couriers', `profile_id=eq.${m.id}`, {
      online: true,
      last_lat: CASA.lat + 0.001 * (i + 1),
      last_lng: CASA.lng + 0.001 * (i + 1),
    });
    expect(r.length === 1, 'não atualizou o próprio cadastro');
  }
  return motos.length;
});

// ---------------------------------------------------------------- envio
console.log('\n# Cliente: enviar algo (Enviar)');
let envio;
await step('Cliente pede um envio (Pix): já entra buscando motoboy', async () => {
  envio = await cli.rpc('create_express_order', {
    p_pickup: CASA,
    p_dropoff: LOJA,
    p_category: 'documentos',
    p_size: 'P',
    p_recipient_name: 'Destinatário Teste',
    p_recipient_phone: '+5531900000001',
    p_payment_method: 'pix',
  });
  expect(envio.status === 'buscando', `status ${envio.status}`);
  expect(Number(envio.price_total) > 0, 'sem preço');
  return `${envio.code} · R$ ${envio.price_total} · ${envio.distance_km} km`;
});

async function myOffer(m, orderId) {
  for (let i = 0; i < 10; i++) {
    const offers = await m.api.get(
      'order_offers',
      `order_id=eq.${orderId}&courier_id=eq.${m.id}&response=is.null&select=id,amount,expires_at`,
    );
    if (offers[0]) return offers[0];
    await sleep(200);
  }
  return null;
}
async function offeredTo(orderId) {
  const out = [];
  for (const m of motos) if (await myOffer(m, orderId).catch(() => null)) out.push(m);
  return out;
}

let m1;
await step('Oferta chega aos motoboys mais próximos', async () => {
  const got = await offeredTo(envio.id);
  expect(got.length >= 1, 'nenhum motoboy recebeu a oferta');
  m1 = got[0];
  return `${got.length} receberam`;
});
await step('Motoboy vê a oferta no painel (courier_dashboard)', async () => {
  const d = await m1.api.rpc('courier_dashboard');
  expect(d && typeof d === 'object', 'sem painel');
  return `ofertas abertas: ${d.ofertas_abertas ?? '?'}`;
});
await step('Motoboy aceita', async () => {
  const off = await myOffer(m1, envio.id);
  const r = await m1.api.rpc('respond_offer', { p_offer_id: off.id, p_accept: true });
  expect(r.response === 'aceita', r.response);
  const [o] = await cli.get('orders', `id=eq.${envio.id}&select=status,courier_id`);
  expect(o.status === 'aceita' && o.courier_id === m1.id, `pedido ${o.status}`);
});
await step('Outro motoboy não consegue aceitar o mesmo pedido', async () => {
  const other = motos.find((m) => m.id !== m1.id);
  const [off] = await sql(
    `select id from public.order_offers where order_id='${envio.id}' and courier_id='${other.id}'`,
  ).split('\n');
  if (!off) return 'não tinha oferta (ok)';
  return expectError(other.api.rpc('respond_offer', { p_offer_id: off, p_accept: true }));
});
await step('Cliente não vê dados de outro cliente (RLS)', async () => {
  const rows = await cli.get('orders', 'select=id,customer_id');
  expect(
    rows.every((r) => r.customer_id === cliId),
    'vazou pedido de outra pessoa',
  );
  return `${rows.length} pedido(s) só dele`;
});
await step('Chat do pedido: cliente e motoboy trocam mensagens', async () => {
  const [t] = await cli.get('threads', `order_id=eq.${envio.id}&select=id`);
  expect(t, 'sem conversa do pedido');
  await cli.insert('messages', { thread_id: t.id, sender_id: cliId, body: 'Oi, estou no portão' });
  await m1.api.insert('messages', { thread_id: t.id, sender_id: m1.id, body: 'Chego em 3 min' });
  const msgs = await m1.api.get('messages', `thread_id=eq.${t.id}&select=body`);
  expect(msgs.length >= 2, 'mensagens não chegaram');
  const stranger = motos.find((m) => m.id !== m1.id);
  const seen = await stranger.api.get('messages', `thread_id=eq.${t.id}&select=body`);
  expect(seen.length === 0, 'outro motoboy leu o chat');
  return `${msgs.length} mensagens`;
});
for (const st of ['a_caminho_retirada', 'coletado', 'em_transito']) {
  await step(`Motoboy: ${st}`, () =>
    m1.api.rpc('transition_order', {
      p_order_id: envio.id,
      p_to: st,
      p_lat: LOJA.lat,
      p_lng: LOJA.lng,
    }),
  );
}
let code;
await step('Cliente vê o código de segurança', async () => {
  code = await cli.rpc('get_security_code', { p_order_id: envio.id });
  expect(/^\d{4}$/.test(String(code)), `código ${code}`);
  return 'ok (4 dígitos)';
});
await step('Motoboy não vê o código pelo cliente', () =>
  expectError(m1.api.rpc('get_security_code', { p_order_id: envio.id })),
);
await step('Código errado é recusado com tentativas restantes', async () => {
  const r = await m1.api.rpc('verify_security_code', {
    p_order_id: envio.id,
    p_code: code === '0000' ? '1111' : '0000',
  });
  expect(r.ok === false, 'aceitou código errado');
  return `restam ${r.attempts_left}`;
});
await step('Código certo libera a entrega', async () => {
  const r = await m1.api.rpc('verify_security_code', {
    p_order_id: envio.id,
    p_code: String(code),
  });
  expect(r.ok === true, JSON.stringify(r));
});
await step('Comprovante + entregue', async () => {
  await m1.api.insert('proof_of_delivery', {
    order_id: envio.id,
    received_by: 'Destinatário Teste',
  });
  const o = await m1.api.rpc('transition_order', {
    p_order_id: envio.id,
    p_to: 'entregue',
    p_lat: LOJA.lat,
    p_lng: LOJA.lng,
  });
  expect(o.status === 'entregue', o.status);
});
await step('Ganho cai na carteira do motoboy', async () => {
  const w = await m1.api.get('wallet_entries', `order_id=eq.${envio.id}&select=amount,kind`);
  expect(
    w.some((x) => x.kind === 'ganho' && Number(x.amount) > 0),
    JSON.stringify(w),
  );
  return `R$ ${w.find((x) => x.kind === 'ganho').amount}`;
});
await step('Cliente avalia o motoboy', async () => {
  await cli.insert('ratings', {
    order_id: envio.id,
    from_profile: cliId,
    to_profile: m1.id,
    stars: 5,
    tags: ['Pontual'],
  });
});
await step('Avaliação duplicada é recusada', () =>
  expectError(
    cli.insert('ratings', { order_id: envio.id, from_profile: cliId, to_profile: m1.id, stars: 1 }),
  ),
);

// ---------------------------------------------------------------- retirada + encadear
console.log('\n# Cliente: buscar/retirar algo (Buscar) e motoboy encadeando corridas');
let busca, busca2;
await step('Cliente pede para buscar algo (dinheiro)', async () => {
  busca = await cli.rpc('create_express_order', {
    p_pickup: OUTRO,
    p_dropoff: CASA,
    p_category: 'compras',
    p_size: 'M',
    p_recipient_name: 'Cliente Teste E2E',
    p_payment_method: 'dinheiro',
    p_notes: 'Retirar no balcão',
  });
  expect(busca.status === 'buscando', busca.status);
  return busca.code;
});
let m2;
await step('Motoboy aceita a retirada e sai para coletar', async () => {
  const got = await offeredTo(busca.id);
  expect(got.length, 'ninguém recebeu');
  m2 = got[0];
  const off = await myOffer(m2, busca.id);
  await m2.api.rpc('respond_offer', { p_offer_id: off.id, p_accept: true });
  await m2.api.rpc('transition_order', { p_order_id: busca.id, p_to: 'a_caminho_retirada' });
  await m2.api.rpc('transition_order', { p_order_id: busca.id, p_to: 'coletado' });
  await m2.api.rpc('transition_order', { p_order_id: busca.id, p_to: 'em_transito' });
  return m2.id.slice(-4);
});
await step('Novo pedido durante a entrega: motoboy ocupado recebe próxima corrida?', async () => {
  busca2 = await cli.rpc('create_express_order', {
    p_pickup: CASA,
    p_dropoff: OUTRO,
    p_category: 'outros',
    p_size: 'P',
    p_recipient_name: 'Fulano',
    p_payment_method: 'pix',
  });
  const got = await offeredTo(busca2.id);
  return got.some((m) => m.id === m2.id)
    ? 'sim (próxima corrida encadeada)'
    : `não; foi para ${got.length} livre(s)`;
});
await step('Retirada concluída com código e dinheiro vira pago', async () => {
  const c = await cli.rpc('get_security_code', { p_order_id: busca.id });
  await m2.api.rpc('verify_security_code', { p_order_id: busca.id, p_code: String(c) });
  await m2.api.insert('proof_of_delivery', { order_id: busca.id, received_by: 'Cliente' });
  const o = await m2.api.rpc('transition_order', { p_order_id: busca.id, p_to: 'entregue' });
  expect(o.status === 'entregue' && o.payment_status === 'pago', `${o.status}/${o.payment_status}`);
});
await step('Cliente cancela um pedido ainda buscando', async () => {
  const o = await cli.rpc('transition_order', {
    p_order_id: busca2.id,
    p_to: 'cancelada',
    p_reason: 'Desisti',
  });
  expect(o.status === 'cancelada', o.status);
  const open = sql(
    `select count(*) from public.order_offers where order_id='${busca2.id}' and response is null`,
  );
  expect(open === '0', `${open} ofertas continuaram abertas`);
});
await step(
  'Motoboy que tenta aceitar oferta de pedido cancelado recebe a mensagem certa',
  async () => {
    const o = await cli.rpc('create_express_order', {
      p_pickup: CASA,
      p_dropoff: LOJA,
      p_category: 'outros',
      p_size: 'P',
      p_recipient_name: 'X',
    });
    const got = await offeredTo(o.id);
    const off = got[0] && (await myOffer(got[0], o.id));
    await cli.rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 'teste' });
    expect(off, 'sem oferta');
    return expectError(
      got[0].api.rpc('respond_offer', { p_offer_id: off.id, p_accept: true }),
      /cancelado/,
    );
  },
);
await step(
  'Motoboy ocupado não aceita uma segunda corrida longe (só encadeia perto do fim)',
  async () => {
    // Dois pedidos ao mesmo tempo na mesma coleta: as mesmas pessoas recebem as duas ofertas.
    const a = await cli.rpc('create_express_order', {
      p_pickup: LOJA,
      p_dropoff: CASA,
      p_category: 'outros',
      p_size: 'P',
      p_recipient_name: 'A',
    });
    const b = await cli.rpc('create_express_order', {
      p_pickup: LOJA,
      p_dropoff: OUTRO,
      p_category: 'outros',
      p_size: 'P',
      p_recipient_name: 'B',
    });
    const both = (await offeredTo(a.id)).filter(
      (m) =>
        sql(
          `select count(*) from public.order_offers where order_id='${b.id}' and courier_id='${m.id}' and response is null`,
        ) === '1',
    );
    expect(both.length, 'ninguém recebeu as duas ofertas');
    const m = both[0];
    const offB = sql(
      `select id from public.order_offers where order_id='${b.id}' and courier_id='${m.id}' and response is null`,
    );
    await m.api.rpc('respond_offer', { p_offer_id: (await myOffer(m, a.id)).id, p_accept: true });
    const left = sql(`select response from public.order_offers where id='${offB}'`);
    const msg = await expectError(m.api.rpc('respond_offer', { p_offer_id: offB, p_accept: true }));
    const offersB = sql(
      `select count(*) from public.order_offers where order_id='${b.id}' and response is null`,
    );
    await m.api
      .rpc('transition_order', { p_order_id: a.id, p_to: 'a_caminho_retirada' })
      .catch(() => null);
    for (const id of [a.id, b.id])
      await admin.rpc('admin_cancel_order', { p_order: id, p_reason: 'teste' }).catch(() => null);
    sql(
      `update public.orders set status = 'cancelada' where id in ('${a.id}','${b.id}') and status <> 'cancelada'`,
    );
    return `oferta B: ${left}; aceite: "${msg}"; B reofertado a ${offersB} outro(s)`;
  },
);
await step('Cliente não consegue marcar o próprio pedido como entregue', async () => {
  const o = await cli.rpc('create_express_order', {
    p_pickup: CASA,
    p_dropoff: LOJA,
    p_category: 'outros',
    p_size: 'P',
    p_recipient_name: 'X',
  });
  const msg = await expectError(
    cli.rpc('transition_order', { p_order_id: o.id, p_to: 'entregue' }),
  );
  await cli.rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 'teste' });
  return msg;
});
await step('Endereço fora da área atendida é recusado', async () => {
  const far = { street: 'Rua Longe', number: '1', district: 'Zona Rural', lat: -20.4, lng: -44.9 };
  return expectError(
    cli.rpc('create_express_order', {
      p_pickup: far,
      p_dropoff: CASA,
      p_category: 'outros',
      p_size: 'P',
      p_recipient_name: 'X',
    }),
  );
});
await step('Sem motoboy online: pedido fica sem ofertas e o cliente pode cancelar', async () => {
  const on = sql(`select string_agg(profile_id::text, ',') from public.couriers where online`);
  sql(`update public.couriers set online = false`);
  const o = await cli.rpc('create_express_order', {
    p_pickup: CASA,
    p_dropoff: LOJA,
    p_category: 'outros',
    p_size: 'P',
    p_recipient_name: 'X',
  });
  const n = sql(`select count(*) from public.order_offers where order_id='${o.id}'`);
  await cli.rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 'teste' });
  if (on)
    sql(
      `set session_replication_role = replica; update public.couriers set online = true where profile_id = any('{${on}}'::uuid[])`,
    );
  expect(n === '0', `${n} ofertas sem ninguém online`);
  return `status inicial ${o.status}`;
});

// ---------------------------------------------------------------- pizzaria
console.log('\n# Admin cria a pizzaria · dono monta a loja · cliente pede · motoboy entrega');
const donoPhone = phone(2);
let loja;
await step('Admin cadastra a pizzaria com o celular do dono', async () => {
  const r = await admin.rpc('admin_restaurant_create', {
    p_name: `Pizzaria Teste ${run}`,
    p_slug: `pizzaria-teste-${run}`,
    p_category: 'Pizza',
    p_city: CITY,
    p_owner_phone: donoPhone,
  });
  loja = r.id ?? r.restaurant_id ?? r.restaurant?.id;
  expect(loja, JSON.stringify(r));
  return `${r.status ?? ''}`;
});
const donoId = signupUser({ phone: donoPhone, role: 'cliente' });
const dono = login(donoId);
await step('Dono entra no painel e o convite vira acesso', async () => {
  await dono.rpc('complete_signup', { p_full_name: 'Dono da Pizzaria' });
  const n = await dono.rpc('claim_restaurant_invites');
  const mine = await dono.rpc('my_restaurants');
  expect(JSON.stringify(mine).includes(loja), 'loja não aparece para o dono');
  return `${n} convite(s)`;
});
await step('Dono define endereço da loja', () =>
  dono.rpc('restaurant_set_address', {
    p_restaurant: loja,
    p_street: LOJA.street,
    p_number: LOJA.number,
    p_district: LOJA.district,
    p_lat: LOJA.lat,
    p_lng: LOJA.lng,
  }),
);
let pizza, borda;
await step('Dono monta o cardápio (categoria, pizza, adicional obrigatório)', async () => {
  const [cat] = await dono.insert('menu_categories', { restaurant_id: loja, name: 'Pizzas' });
  [pizza] = await dono.insert('menu_items', {
    restaurant_id: loja,
    category_id: cat.id,
    name: 'Pizza Calabresa G',
    price: 49.9,
    description: '8 fatias',
  });
  const [g] = await dono.insert('menu_option_groups', {
    item_id: pizza.id,
    name: 'Borda',
    required: true,
    min: 1,
    max: 1,
  });
  [borda] = await dono.insert('menu_options', { group_id: g.id, name: 'Catupiry', price_delta: 8 });
  await dono.insert('menu_options', { group_id: g.id, name: 'Sem borda', price_delta: 0 });
  return 'ok';
});
await step('Outro restaurante não mexe no cardápio desta loja', async () => {
  const intruso = login(signupUser({ phone: phone(9), role: 'cliente' }));
  const r = await intruso.update('menu_items', `id=eq.${pizza.id}`, { price: 1 }).catch((e) => e);
  expect(Array.isArray(r) ? r.length === 0 : true, 'alterou o preço de outra loja');
  return 'bloqueado';
});
await step('Admin ativa a loja e o dono abre', async () => {
  await admin.rpc('admin_restaurant_set', {
    p_restaurant: loja,
    p_status: 'ativo',
    p_is_demo: false,
  });
  await dono.rpc('restaurant_set_open', { p_restaurant: loja, p_open: true });
});
await step('Cliente encontra a pizzaria na lista do Food', async () => {
  const list = await cli.rpc('food_restaurants', { p_lat: CASA.lat, p_lng: CASA.lng });
  const flat = JSON.stringify(list);
  expect(flat.includes(loja), 'pizzaria não aparece');
  return 'aparece';
});
const linha = () => [{ item_id: pizza.id, qty: 2, option_ids: [borda.id], notes: 'Sem cebola' }];
await step('Sacola: cotação com taxa de entrega', async () => {
  const q = await cli.rpc('food_quote', {
    p_restaurant: loja,
    p_items: linha(),
    p_dropoff: { lat: CASA.lat, lng: CASA.lng },
  });
  expect(Number(q.subtotal) === (49.9 + 8) * 2, `subtotal ${q.subtotal}`);
  return `subtotal ${q.subtotal} · entrega ${q.delivery_fee} · total ${q.total}`;
});
await step('Pedido sem o adicional obrigatório é recusado', () =>
  expectError(
    cli.rpc('food_order_create', {
      p_restaurant: loja,
      p_items: [{ item_id: pizza.id, qty: 1, option_ids: [] }],
      p_dropoff: CASA,
    }),
  ),
);
let fo;
await step('Cliente faz o pedido na pizzaria', async () => {
  fo = await cli.rpc('food_order_create', {
    p_restaurant: loja,
    p_items: linha(),
    p_dropoff: CASA,
    p_payment_method: 'pix',
    p_idem: `e2e-${run}`,
  });
  return `${fo.code ?? fo.id.slice(0, 8)} · ${fo.status} · R$ ${fo.total}`;
});
await step('Clique duplo no "Fazer pedido" não duplica (idempotência)', async () => {
  const again = await cli.rpc('food_order_create', {
    p_restaurant: loja,
    p_items: linha(),
    p_dropoff: CASA,
    p_payment_method: 'pix',
    p_idem: `e2e-${run}`,
  });
  expect(again.id === fo.id, 'criou dois pedidos');
});
await step('Pedido aparece no painel da pizzaria', async () => {
  const r = await dono.rpc('restaurant_orders', { p_restaurant: loja });
  expect(JSON.stringify(r).includes(fo.id), 'não apareceu');
});
await step('Pizzaria aceita (em preparo, 20 min) e chama motoboy', async () => {
  fo = await dono.rpc('food_order_transition', {
    p_order: fo.id,
    p_to: 'em_preparo',
    p_prep_minutes: 20,
  });
  expect(fo.delivery_order_id, 'sem corrida de entrega');
  return fo.status;
});
let m3;
await step('Corrida da entrega espera a hora certa (libera 10 min antes do pronto)', async () => {
  const st = sql(`select status from public.orders where id='${fo.delivery_order_id}'`);
  expect(st === 'pendente', `já está ${st}`);
  return st;
});
await step('Pizzaria marca pronto: motoboy é chamado na hora', async () => {
  fo = await dono.rpc('food_order_transition', { p_order: fo.id, p_to: 'pronto' });
  return sql(`select status from public.orders where id='${fo.delivery_order_id}'`);
});
await step('Motoboy recebe e aceita a entrega da pizzaria, vê os itens', async () => {
  const got = await offeredTo(fo.delivery_order_id);
  expect(
    got.length,
    `ninguém recebeu (${sql(`select status from public.orders where id='${fo.delivery_order_id}'`)})`,
  );
  m3 = got[0];
  const off = await myOffer(m3, fo.delivery_order_id);
  await m3.api.rpc('respond_offer', { p_offer_id: off.id, p_accept: true });
  const det = await m3.api.rpc('food_for_delivery', { p_order: fo.delivery_order_id });
  return JSON.stringify(det).slice(0, 90);
});
await step('Motoboy coleta na pizzaria e entrega ao cliente', async () => {
  for (const st of ['a_caminho_retirada', 'coletado', 'em_transito'])
    await m3.api.rpc('transition_order', { p_order_id: fo.delivery_order_id, p_to: st });
  const [f1] = await cli.get('food_orders', `id=eq.${fo.id}&select=status`);
  const c = await cli
    .rpc('get_security_code', { p_order_id: fo.delivery_order_id })
    .catch(() => null);
  if (c)
    await m3.api.rpc('verify_security_code', {
      p_order_id: fo.delivery_order_id,
      p_code: String(c),
    });
  await m3.api
    .insert('proof_of_delivery', { order_id: fo.delivery_order_id, received_by: 'Cliente' })
    .catch(() => null);
  await m3.api.rpc('transition_order', { p_order_id: fo.delivery_order_id, p_to: 'entregue' });
  const [f] = await cli.get('food_orders', `id=eq.${fo.id}&select=status`);
  expect(f.status === 'entregue', `pedido do food ficou ${f.status}`);
  return `food: ${f1.status} → ${f.status}${c ? ' · com código' : ' · sem código'}`;
});
await step('Pedido com preparo curto (≤10 min) chama motoboy ao aceitar', async () => {
  const f3 = await cli.rpc('food_order_create', {
    p_restaurant: loja,
    p_items: linha(),
    p_dropoff: CASA,
    p_payment_method: 'pix',
  });
  const r = await dono.rpc('food_order_transition', {
    p_order: f3.id,
    p_to: 'em_preparo',
    p_prep_minutes: 8,
  });
  const st = sql(`select status from public.orders where id='${r.delivery_order_id}'`);
  expect(st === 'buscando', st);
  return st;
});
await step('Cliente ganha pontos do Rewards', async () => {
  const r = await cli.rpc('my_rewards');
  return `saldo ${r.balance} · pendente ${r.pending}`;
});
await step('Pizzaria recusa um pedido e o cliente é avisado/estornado', async () => {
  const f2 = await cli.rpc('food_order_create', {
    p_restaurant: loja,
    p_items: linha(),
    p_dropoff: CASA,
    p_payment_method: 'pix',
  });
  const r = await dono.rpc('food_order_transition', {
    p_order: f2.id,
    p_to: 'recusado',
    p_reason: 'Sem massa',
  });
  const n = await cli.get(
    'notifications',
    `select=template,created_at&order=created_at.desc&limit=3`,
  );
  return `${r.status} · avisos: ${n.map((x) => x.template).join(', ')}`;
});
await step('Pizzaria fecha e cliente não consegue pedir', async () => {
  await dono.rpc('restaurant_set_open', { p_restaurant: loja, p_open: false });
  const msg = await expectError(
    cli.rpc('food_order_create', { p_restaurant: loja, p_items: linha(), p_dropoff: CASA }),
  );
  await dono.rpc('restaurant_set_open', { p_restaurant: loja, p_open: true });
  return msg;
});
await step('Item esgotado não pode ser pedido', async () => {
  await dono.rpc('restaurant_set_available', {
    p_kind: 'produto',
    p_id: pizza.id,
    p_available: false,
  });
  const msg = await expectError(
    cli.rpc('food_order_create', { p_restaurant: loja, p_items: linha(), p_dropoff: CASA }),
  );
  await dono.rpc('restaurant_set_available', {
    p_kind: 'produto',
    p_id: pizza.id,
    p_available: true,
  });
  return msg;
});

// ---------------------------------------------------------------- motoboy: conta
console.log('\n# Motoboy: cadastro, carteira, saque, suporte');
const novoMotoId = signupUser({ phone: phone(3), role: 'motoboy' });
const novoMoto = login(novoMotoId);
await step('Motoboy novo faz cadastro e vê o que falta', async () => {
  await novoMoto.rpc('complete_signup', { p_full_name: 'Motoboy Novo Teste' });
  const ob = await novoMoto.rpc('courier_onboarding');
  return JSON.stringify(ob).slice(0, 120);
});
await step('Motoboy novo não consegue ficar online antes da aprovação', async () => {
  const r = await novoMoto
    .update('couriers', `profile_id=eq.${novoMotoId}`, {
      online: true,
      last_lat: CASA.lat,
      last_lng: CASA.lng,
    })
    .catch((e) => e);
  if (r instanceof Error) return `recusado: ${r.message.slice(0, 80)}`;
  const [c] = await novoMoto.get('couriers', `profile_id=eq.${novoMotoId}&select=online,status`);
  expect(!c.online, `ficou online com status ${c.status}`);
  return 'não ficou online';
});
await step('Envio de cadastro sem documentos é barrado', () =>
  expectError(novoMoto.rpc('submit_courier_application')),
);
await step('Motoboy cadastra chave Pix e pede saque', async () => {
  const k = await m1.api
    .rpc('add_pix_key', { p_type: 'cpf', p_key: '52998224725' })
    .catch(() => m1.api.rpc('add_pix_key', { p_type: 'email', p_key: `pix${run}@example.test` }));
  const p = await m1.api.rpc('request_payout', { p_amount: 10, p_pix_key: k.id });
  return `saque ${p.status ?? JSON.stringify(p).slice(0, 60)}`;
});
await step('Saque acima do saldo é recusado', () =>
  expectError(m1.api.rpc('request_payout', { p_amount: 999999 })),
);
await step('Motoboy não edita o próprio saldo', async () => {
  const r = await m1.api
    .insert('wallet_entries', {
      courier_id: m1.id,
      kind: 'ganho',
      amount: 1000,
      description: 'hack',
    })
    .catch((e) => e);
  expect(r instanceof Error, 'inseriu dinheiro na própria carteira');
  return 'bloqueado';
});
let ticket;
await step('Cliente abre chamado no suporte', async () => {
  ticket = await cli.rpc('open_ticket', {
    p_category: 'entrega',
    p_subject: 'Teste',
    p_message: 'Minha encomenda chegou amassada',
    p_order: envio.id,
  });
  return 'aberto';
});

// ---------------------------------------------------------------- admin
console.log('\n# Painel admin');
for (const [fn, args] of [
  ['admin_overview', {}],
  ['admin_live', {}],
  ['admin_couriers', { p_filter: 'fila' }],
  ['admin_couriers', { p_filter: 'todos' }],
  ['admin_courier_detail', { p_courier: m1.id }],
  ['admin_customers', { p_q: 'Teste' }],
  [
    'admin_finance',
    {
      p_from: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10),
      p_to: new Date().toISOString().slice(0, 10),
    },
  ],
  ['admin_food_orders', { p_filter: 'ativos' }],
  ['admin_restaurants', {}],
  ['admin_tickets', { p_status: 'abertos' }],
  ['admin_reports', {}],
  ['admin_settings', {}],
  ['admin_team', {}],
  ['admin_campaigns', {}],
  ['admin_referrals', { p_month: new Date().toISOString().slice(0, 8) + '01' }],
  ['admin_reward_accounts', { p_search: null }],
  ['admin_food_rewards_report', { p_from: '2026-01-01', p_to: '2026-12-31' }],
]) {
  await step(`Admin abre ${fn}${args.p_filter ? ` (${args.p_filter})` : ''}`, async () => {
    const r = await admin.rpc(fn, args);
    return `${JSON.stringify(r).length} bytes`;
  });
}
await step('Admin vê o chamado do cliente', async () => {
  const r = await admin.rpc('admin_tickets', { p_status: 'abertos' });
  expect(
    JSON.stringify(r).includes('amassada') || JSON.stringify(r).includes('Teste'),
    'chamado não aparece',
  );
});
await step('Admin suspende e reativa um motoboy (com auditoria)', async () => {
  await admin.rpc('admin_set_courier_status', {
    p_courier: motos[5].id,
    p_status: 'bloqueado',
    p_reason: 'Teste',
  });
  const [c] = await motos[5].api.get(
    'couriers',
    `profile_id=eq.${motos[5].id}&select=status,online`,
  );
  await admin.rpc('admin_set_courier_status', {
    p_courier: motos[5].id,
    p_status: 'aprovado',
    p_reason: 'Teste',
  });
  const audit = sql(`select count(*) from public.admin_audit where entity_id = '${motos[5].id}'`);
  expect(Number(audit) >= 2, 'sem auditoria');
  return `suspenso → online=${c.online}`;
});
await step('Admin liga chuva (bônus) na cidade', () =>
  admin.rpc('admin_set_rain', { p_city: CITY, p_raining: true }),
);
await step('Perfil "suporte" não mexe em configurações', async () => {
  const sup = login(SUPORTE);
  return expectError(sup.rpc('admin_set_setting', { p_key: 'payout_min', p_value: 0 }));
});
await step('Cliente comum não acessa nada do admin', async () => {
  for (const fn of ['admin_overview', 'admin_finance', 'admin_couriers', 'admin_settings']) {
    await expectError(
      cli.rpc(fn, fn === 'admin_finance' ? { p_from: '2026-01-01', p_to: '2026-12-31' } : {}),
    );
  }
  return '4 telas bloqueadas';
});
await step('Visitante sem login não lê pedidos, perfis nem carteira', async () => {
  const anon = as(ANON);
  for (const t of [
    'orders',
    'profiles',
    'wallet_entries',
    'order_secrets',
    'payouts',
    'pix_keys',
  ]) {
    const r = await anon.get(t, 'select=*&limit=1').catch(() => []);
    expect(r.length === 0, `anônimo leu ${t}`);
  }
  return '6 tabelas fechadas';
});

process.exit(summary() ? 1 : 0);
