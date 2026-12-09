// Teste de invasão e fraude pela API, como um atacante faria com o app aberto.
// Cada passo TENTA uma ação proibida e só passa se o sistema bloquear.
// Uso: bash packages/db/tests/api/banco-local.sh && node packages/db/tests/api/ataque.mjs
// Banco de TESTE local apenas (lib.mjs recusa qualquer URL que não seja localhost).
import { as, ANON, login, signupUser, sql, step, expect, summary, token } from './lib.mjs';

const CITY = '00000000-0000-4000-c000-000000000001';
const ADMIN = '00000000-0000-4000-a003-000000000001';
const run = Date.now().toString().slice(-6);
const phone = (n) => `+55318${run}${String(n).padStart(2, '0')}`;
const CASA = {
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

/** Passa se a promessa falhar, ou devolver vazio/0 linhas. Falha (= brecha) se a ação funcionar. */
async function blocked(p, ok = (r) => r === null || (Array.isArray(r) && r.length === 0)) {
  let r;
  try {
    r = await p;
  } catch (e) {
    return `recusado · ${e.message.replace(/^.*?: \d+ /, '').slice(0, 70)}`;
  }
  if (ok(r)) return 'bloqueado (nada retornado)';
  throw new Error(`BRECHA: ${JSON.stringify(r).slice(0, 200)}`);
}
const attack = (name, fn) => step(name, fn);

const admin = login(ADMIN);
const newUser = async (n, role, name) => {
  const id = signupUser({ phone: phone(n), role });
  const api = login(id);
  await api.rpc('complete_signup', { p_full_name: name });
  return { id, api };
};

// ---------------------------------------------------------------- cenário
const A = await newUser(1, 'cliente', 'Atacante Cliente');
const B = await newUser(2, 'cliente', 'Vitima Cliente');
const [xId, yId, zId] = sql(
  `select profile_id from public.couriers where status='aprovado' order by profile_id limit 3`,
).split('\n');
sql(
  `update public.orders set status='entregue', delivered_at=now() where status not in ('entregue','cancelada','sem_profissionais','pendente') and type <> 'food'`,
);
sql(`set session_replication_role=replica; update public.couriers set online=false;
     update public.couriers set online=true, last_lat=${CASA.lat}, last_lng=${CASA.lng} where profile_id in ('${xId}','${yId}');`);
const X = { id: xId, api: login(xId) }; // motoboy atacante
const Y = { id: yId, api: login(yId) }; // motoboy vítima
const Z = { id: zId, api: login(zId) }; // motoboy offline, sem oferta nenhuma

const order = (api, extra = {}) =>
  api.rpc('create_express_order', {
    p_pickup: CASA,
    p_dropoff: LOJA,
    p_category: 'documentos',
    p_size: 'P',
    p_recipient_name: 'Fulano',
    p_recipient_phone: '+5531900000001',
    p_payment_method: 'pix',
    ...extra,
  });
// Pedido da vítima, aceito pelo motoboy Y.
const oB = await order(B.api);
const offY = sql(
  `select id from public.order_offers where order_id='${oB.id}' and courier_id='${yId}' and response is null`,
);
if (!offY) {
  sql(`insert into public.order_offers (order_id, courier_id, amount, expires_at)
       values ('${oB.id}','${yId}',10, now()+interval '30 seconds')`);
}
await Y.api.rpc('respond_offer', {
  p_offer_id: sql(
    `select id from public.order_offers where order_id='${oB.id}' and courier_id='${yId}' and response is null`,
  ),
  p_accept: true,
});
const addrB = sql(`select dropoff_address_id from public.orders where id='${oB.id}'`);
const threadB = sql(`select id from public.threads where order_id='${oB.id}' limit 1`);

// Duas lojas com donos diferentes.
async function store(n) {
  const r = await admin.rpc('admin_restaurant_create', {
    p_name: `Loja Ataque ${n} ${run}`,
    p_slug: `loja-ataque-${n}-${run}`,
    p_category: 'Pizza',
    p_city: CITY,
    p_owner_phone: phone(10 + n),
  });
  const loja = r.id ?? r.restaurant_id ?? r.restaurant?.id;
  const dono = await newUser(10 + n, 'cliente', `Dono ${n}`);
  await dono.api.rpc('claim_restaurant_invites');
  await dono.api.rpc('restaurant_set_address', {
    p_restaurant: loja,
    p_street: LOJA.street,
    p_number: LOJA.number,
    p_district: LOJA.district,
    p_lat: LOJA.lat,
    p_lng: LOJA.lng,
  });
  const [cat] = await dono.api.insert('menu_categories', { restaurant_id: loja, name: 'Pizzas' });
  const [item] = await dono.api.insert('menu_items', {
    restaurant_id: loja,
    category_id: cat.id,
    name: 'Pizza',
    price: 50,
  });
  await admin.rpc('admin_restaurant_set', {
    p_restaurant: loja,
    p_status: 'ativo',
    p_is_demo: false,
  });
  await dono.api.rpc('restaurant_set_open', { p_restaurant: loja, p_open: true });
  return { loja, dono, item };
}
const S1 = await store(1); // loja do atacante
const S2 = await store(2); // loja vítima
const foB = await B.api.rpc('food_order_create', {
  p_restaurant: S2.loja,
  p_items: [{ item_id: S2.item.id, qty: 1 }],
  p_dropoff: CASA,
  p_payment_method: 'pix',
});

// ================================================================= invasão
console.log('\n# Invasão: subir de nível');
await attack('Cliente vira admin editando o próprio perfil', () =>
  blocked(A.api.update('profiles', `id=eq.${A.id}`, { role: 'admin', admin_role: 'super_admin' })),
);
await attack('Cliente troca o próprio telefone (tomar conta alheia)', () =>
  blocked(A.api.update('profiles', `id=eq.${A.id}`, { phone: '+5531999990000' })),
);
await attack('JWT com claim de admin falsificado (assinatura errada)', async () => {
  const fake = token(A.id, { user_role: 'admin', admin_role: 'super_admin' }).slice(0, -4) + 'AAAA';
  return blocked(as(fake).rpc('admin_overview'));
});
await attack('Cliente chama função de admin', () => blocked(A.api.rpc('admin_overview')));
await attack('Motoboy se aprova / aumenta a nota / número de entregas', () =>
  blocked(
    X.api.update('couriers', `profile_id=eq.${X.id}`, {
      rating_avg: 5,
      deliveries_count: 999,
      status: 'aprovado',
    }),
  ),
);
await attack('Motoboy aprova o próprio documento', async () => {
  const [d] = await X.api
    .insert('courier_documents', {
      courier_id: X.id,
      kind: 'cnh',
      storage_path: `${X.id}/cnh.jpg`,
    })
    .catch(() => [null]);
  if (!d) return 'nem inseriu';
  return blocked(X.api.update('courier_documents', `id=eq.${d.id}`, { status: 'aprovado' }));
});
await attack('Motoboy edita o próprio tempo online (campanhas por tempo)', async () => {
  const r = await X.api
    .update('couriers', `profile_id=eq.${X.id}`, { online_day_seconds: 99999 })
    .catch((e) => e);
  if (r instanceof Error) return 'recusado';
  const v = sql(`select online_day_seconds from public.couriers where profile_id='${X.id}'`);
  expect(Number(v) < 99999, `BRECHA: tempo online ficou ${v}`);
  return `ignorado (${v})`;
});

console.log('\n# Invasão: ver dados de outras pessoas');
await attack('Ler pedido de outro cliente', () => blocked(A.api.get('orders', `id=eq.${oB.id}`)));
await attack('Ler endereço de outro cliente', () =>
  blocked(A.api.get('addresses', `id=eq.${addrB}`)),
);
await attack('Ler telefone/CPF de outras pessoas', async () => {
  const r = await A.api.get('profiles', `id=neq.${A.id}&select=id,phone,cpf_masked,cpf_encrypted`);
  const leak = r.filter((p) => p.phone || p.cpf_masked || p.cpf_encrypted);
  expect(leak.length === 0, `BRECHA: ${leak.length} perfis com telefone/CPF`);
  return `${r.length} perfis visíveis, nenhum com telefone/CPF`;
});
await attack('Ler chaves Pix e carteira de motoboy', async () => {
  await blocked(A.api.get('pix_keys', ''));
  return blocked(A.api.get('wallet_entries', ''));
});
await attack('Ler conversa de outro pedido', () =>
  blocked(A.api.get('messages', `thread_id=eq.${threadB}`)),
);
await attack('Pegar código de segurança do pedido de outro', () =>
  blocked(A.api.rpc('get_security_code', { p_order_id: oB.id })),
);
await attack('Motoboy pega o código de segurança da própria entrega', () =>
  blocked(Y.api.rpc('get_security_code', { p_order_id: oB.id })),
);
await attack('Ler tabela de códigos (order_secrets)', () =>
  blocked(Y.api.get('order_secrets', `order_id=eq.${oB.id}`)),
);
await attack('Ler pedido do Food de outro cliente', () =>
  blocked(A.api.get('food_orders', `id=eq.${foB.id}`)),
);
await attack('Loja 1 lê os pedidos da loja 2', () =>
  blocked(
    S1.dono.api.rpc('restaurant_orders', { p_restaurant: S2.loja }),
    (r) => !r || (Array.isArray(r) && r.length === 0) || JSON.stringify(r) === '{}',
  ),
);
await attack('Loja 1 lê a equipe (telefones) da loja 2', () =>
  blocked(
    S1.dono.api.rpc('restaurant_team', { p_restaurant: S2.loja }),
    (r) => !r || (Array.isArray(r) && r.length === 0),
  ),
);
await attack('Motoboy de fora vê o cliente de uma entrega que não é dele', () =>
  blocked(Z.api.rpc('order_customers', { p_orders: [oB.id] }), (r) => !r || r.length === 0),
);
await attack('Motoboy de fora vê o pedido Food de uma entrega que não é dele', () =>
  blocked(Z.api.rpc('food_for_delivery', { p_order: oB.id })),
);
await attack('Notificações de outra pessoa', () =>
  blocked(A.api.get('notifications', `profile_id=eq.${B.id}`)),
);
await attack('Visitante sem login lê qualquer tabela sensível', async () => {
  const anon = as(ANON);
  for (const t of [
    'orders',
    'profiles',
    'addresses',
    'messages',
    'food_orders',
    'pix_keys',
    'wallet_entries',
    'couriers',
    'courier_documents',
    'support_tickets',
    'notifications',
    'recipients',
    'company_members',
    'payouts',
  ]) {
    const r = await anon.get(t, 'limit=1').catch(() => []);
    expect(r.length === 0, `BRECHA: anônimo lê ${t}`);
  }
  return '14 tabelas fechadas';
});
await attack('Visitante sem login chama funções de usuário', async () => {
  const anon = as(ANON);
  for (const fn of ['courier_dashboard', 'my_rewards', 'my_restaurants', 'admin_overview']) {
    const r = await anon.rpc(fn).catch(() => null);
    expect(!r || (Array.isArray(r) && !r.length), `BRECHA: anônimo chamou ${fn}`);
  }
  return 'recusado';
});

console.log('\n# Invasão: mexer no que é dos outros');
await attack('Editar endereço de outro cliente', () =>
  blocked(A.api.update('addresses', `id=eq.${addrB}`, { street: 'Hackeada' })),
);
await attack('Cancelar o pedido de outro cliente', () =>
  blocked(A.api.rpc('transition_order', { p_order_id: oB.id, p_to: 'cancelada', p_reason: 'x' })),
);
await attack('Motoboy de fora avança a entrega de outro', () =>
  blocked(X.api.rpc('transition_order', { p_order_id: oB.id, p_to: 'a_caminho_retirada' })),
);
await attack('Mandar mensagem na conversa de outro pedido', () =>
  blocked(A.api.insert('messages', { thread_id: threadB, sender_id: A.id, body: 'oi' })),
);
await attack('Mandar mensagem fingindo ser outra pessoa', () =>
  blocked(Y.api.insert('messages', { thread_id: threadB, sender_id: B.id, body: 'sou o cliente' })),
);
await attack('Alterar o texto da mensagem que o outro mandou', async () => {
  const [m] = await B.api.insert('messages', {
    thread_id: threadB,
    sender_id: B.id,
    body: 'original',
  });
  await Y.api.update('messages', `id=eq.${m.id}`, { body: 'adulterada' }).catch(() => null);
  const body = sql(`select body from public.messages where id='${m.id}'`);
  expect(body === 'original', `BRECHA: mensagem do cliente virou "${body}"`);
  const [lida] = await Y.api.update('messages', `id=eq.${m.id}`, {
    read_at: new Date().toISOString(),
  });
  expect(lida?.read_at, 'marcar como lida parou de funcionar');
  return 'texto preservado · marcar como lida funciona';
});
await attack(
  'Gestor de empresa muda CNPJ / período grátis (comissão de quem indicou)',
  async () => {
    const co = await A.api.rpc('create_company', {
      p_cnpj: '11222333000181',
      p_legal_name: 'Empresa Ataque LTDA',
      p_trade_name: 'Empresa Ataque',
      p_street: CASA.street,
      p_number: CASA.number,
      p_district: CASA.district,
      p_lat: CASA.lat,
      p_lng: CASA.lng,
      p_monthly_limit: 500,
    });
    const id = co.id ?? co.company_id ?? co;
    await A.api
      .update('companies', `id=eq.${id}`, { free_until: '2099-01-01', cnpj: '00000000000000' })
      .catch(() => null);
    const v = sql(
      `select coalesce(free_until::text,'-')||' '||cnpj from public.companies where id='${id}'`,
    );
    expect(!v.startsWith('2099') && !v.includes('00000000000000'), `BRECHA: ${v}`);
    const [ok] = await A.api.update('companies', `id=eq.${id}`, { trade_name: 'Empresa Nova' });
    expect(ok?.trade_name === 'Empresa Nova', 'gestor não consegue mais mudar o nome');
    return 'bloqueado · nome fantasia continua editável';
  },
);
await attack('Criar empresa direto na tabela (sem validar CNPJ)', () =>
  blocked(
    A.api.insert('companies', {
      cnpj: '1',
      legal_name: 'x',
      trade_name: 'x',
      created_by: A.id,
      city_id: CITY,
      free_until: '2099-01-01',
    }),
  ),
);
await attack('Loja 1 altera preço no cardápio da loja 2', () =>
  blocked(S1.dono.api.update('menu_items', `id=eq.${S2.item.id}`, { price: 1 })),
);
await attack('Loja 1 aceita/recusa pedido da loja 2', () =>
  blocked(
    S1.dono.api.rpc('food_order_transition', { p_order: foB.id, p_to: 'recusado', p_reason: 'x' }),
  ),
);
await attack('Loja 1 fecha a loja 2', () =>
  blocked(S1.dono.api.rpc('restaurant_set_open', { p_restaurant: S2.loja, p_open: false })),
);
await attack('Loja 1 se convida para a equipe da loja 2', () =>
  blocked(
    S1.dono.api.rpc('invite_restaurant_member', {
      p_restaurant: S2.loja,
      p_phone: phone(11),
      p_role: 'dono',
    }),
  ),
);
await attack('Dono de loja ativa a própria loja / tira do modo demo', () =>
  blocked(
    S1.dono.api.update('restaurants', `id=eq.${S1.loja}`, { status: 'ativo', is_demo: true }),
  ),
);
await attack('Dono de loja muda a própria comissão', () =>
  blocked(S1.dono.api.update('restaurants', `id=eq.${S1.loja}`, { commission_pct: 0 })),
);
await attack('Cliente avalia entrega que não é dele', () =>
  blocked(
    A.api.insert('ratings', { order_id: oB.id, from_profile: A.id, to_profile: yId, stars: 1 }),
  ),
);
await attack('Cliente apaga avaliação ruim', async () =>
  blocked(A.api.remove('ratings', `from_profile=eq.${A.id}`)),
);
await attack('Cliente cria pedido direto na tabela (sem preço do servidor)', () =>
  blocked(
    A.api.insert('orders', {
      customer_id: A.id,
      city_id: CITY,
      price_total: 0.01,
      status: 'buscando',
    }),
  ),
);
await attack('Cliente marca o próprio pedido como pago', async () => {
  const o = await order(A.api, { p_payment_method: 'dinheiro' });
  await A.api.update('orders', `id=eq.${o.id}`, { payment_status: 'pago', price_total: 1 });
  const v = sql(`select payment_status||' '||price_total from public.orders where id='${o.id}'`);
  await A.api.rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 't' });
  expect(!v.startsWith('pago'), `BRECHA: ${v}`);
  return `continua ${v}`;
});
await attack('Motoboy cria oferta para si mesmo', () =>
  blocked(X.api.insert('order_offers', { order_id: oB.id, courier_id: X.id, amount: 999 })),
);
await attack('Motoboy aceita oferta de outro motoboy', async () => {
  const o = await order(A.api);
  const off = sql(
    `select id from public.order_offers where order_id='${o.id}' and courier_id <> '${X.id}' and response is null limit 1`,
  );
  if (!off) return 'sem oferta para outro (ok)';
  const r = await blocked(X.api.rpc('respond_offer', { p_offer_id: off, p_accept: true }));
  await A.api.rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 't' });
  return r;
});
await attack('Motoboy troca/apaga a foto do documento depois de enviada (regra do storage)', () => {
  const r =
    sql(`select string_agg(policyname||':'||cmd, ', ') from pg_policies where schemaname='storage'
    and (qual like '%documentos%' or with_check like '%documentos%') and cmd in ('UPDATE','DELETE','ALL')
    and policyname not like '%admin%'`);
  expect(!r, `BRECHA: motoboy pode alterar documentos (${r})`);
  const own =
    sql(`select count(*) from pg_policies where schemaname='storage' and policyname in ('documentos_owner_insert','documentos_owner_read')
    and coalesce(qual, with_check) like '%foldername%'`);
  expect(own === '2', 'regras de envio/leitura do dono sumiram');
  return 'só envia e lê na própria pasta';
});

// ================================================================= fraude
console.log('\n# Fraude: dinheiro');
sql(`set session_replication_role=replica;
     insert into public.wallet_entries (courier_id, kind, amount, description) values ('${yId}','ganho',50,'teste ataque')`);
const saldoY = () =>
  Number(
    sql(`select coalesce(sum(amount),0) from public.wallet_entries where courier_id='${yId}'`),
  );
let pixY;
await step('(preparo) motoboy Y cadastra Pix', async () => {
  pixY = await Y.api
    .rpc('add_pix_key', { p_type: 'email', p_key: `y${run}@example.test` })
    .catch(() => null);
  pixY ??= { id: sql(`select id from public.pix_keys where courier_id='${yId}' limit 1`) };
  return `saldo R$ ${saldoY()}`;
});
await attack('Sacar usando a chave Pix de outro motoboy', () =>
  blocked(X.api.rpc('request_payout', { p_amount: 5, p_pix_key: pixY.id })),
);
await attack('Saque com valor negativo (gera saldo)', () =>
  blocked(Y.api.rpc('request_payout', { p_amount: -100, p_pix_key: pixY.id })),
);
await attack('10 saques ao mesmo tempo passando do saldo (corrida)', async () => {
  const before = saldoY();
  const rs = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      Y.api.rpc('request_payout', { p_amount: Math.floor(before * 0.6), p_pix_key: pixY.id }),
    ),
  );
  const ok = rs.filter((r) => r.status === 'fulfilled').length;
  const after = saldoY();
  expect(after >= 0, `BRECHA: saldo ficou R$ ${after} (${ok} saques aceitos)`);
  return `${ok} aceito(s), saldo R$ ${after}`;
});
await attack('Motoboy edita o próprio saque (valor, status pago)', async () => {
  const p = sql(`select id from public.payouts where courier_id='${yId}' limit 1`);
  if (!p) return 'sem saque';
  return blocked(Y.api.update('payouts', `id=eq.${p}`, { amount: 1, status: 'pago' }));
});
await attack('Bônus negativo no pedido (baixar o preço)', async () => {
  const o = await order(A.api);
  sql(
    `set session_replication_role=replica; update public.orders set status='sem_profissionais' where id='${o.id}'`,
  );
  const r = await blocked(A.api.rpc('add_order_bonus', { p_order_id: o.id, p_amount: -50 }));
  return r;
});
await attack('Bônus no pedido de outro cliente', () =>
  blocked(A.api.rpc('add_order_bonus', { p_order_id: oB.id, p_amount: 5 })),
);

console.log('\n# Fraude: Food');
await attack('Quantidade negativa no carrinho (total negativo)', () =>
  blocked(
    A.api.rpc('food_order_create', {
      p_restaurant: S2.loja,
      p_items: [
        { item_id: S2.item.id, qty: 3 },
        { item_id: S2.item.id, qty: -2 },
      ],
      p_dropoff: CASA,
      p_payment_method: 'pix',
    }),
  ),
);
await attack('Quantidade zero / fracionada', async () => {
  await blocked(
    A.api.rpc('food_quote', {
      p_restaurant: S2.loja,
      p_items: [{ item_id: S2.item.id, qty: 0 }],
      p_dropoff: CASA,
    }),
    (r) => !r || Number(r.subtotal) <= 0 === false,
  ).catch(() => {
    throw new Error('BRECHA: aceitou quantidade 0');
  });
  return blocked(
    A.api.rpc('food_order_create', {
      p_restaurant: S2.loja,
      p_items: [{ item_id: S2.item.id, qty: 0.01 }],
      p_dropoff: CASA,
      p_payment_method: 'pix',
    }),
  );
});
await attack('Preço enviado pelo app é ignorado (servidor usa o do cardápio)', async () => {
  const q = await A.api.rpc('food_quote', {
    p_restaurant: S2.loja,
    p_items: [{ item_id: S2.item.id, qty: 1, price: 0.01, unit_price: 0.01 }],
    p_dropoff: CASA,
  });
  expect(Number(q.subtotal) === 50, `BRECHA: subtotal ${q.subtotal}`);
  return 'subtotal 50';
});
await attack('Item de outra loja no pedido desta loja', () =>
  blocked(
    A.api.rpc('food_order_create', {
      p_restaurant: S2.loja,
      p_items: [{ item_id: S1.item.id, qty: 1 }],
      p_dropoff: CASA,
      p_payment_method: 'pix',
    }),
  ),
);
await attack('Usar mais pontos do que tem', () =>
  blocked(
    A.api.rpc('food_order_create', {
      p_restaurant: S2.loja,
      p_items: [{ item_id: S2.item.id, qty: 1 }],
      p_dropoff: CASA,
      p_payment_method: 'pix',
      p_points: 100000,
    }),
  ),
);
await attack('Pontos negativos (gerar pontos/desconto)', async () => {
  const f = await A.api
    .rpc('food_order_create', {
      p_restaurant: S2.loja,
      p_items: [{ item_id: S2.item.id, qty: 1 }],
      p_dropoff: CASA,
      p_payment_method: 'pix',
      p_points: -5000,
    })
    .catch(() => null);
  if (!f) return 'recusado';
  const v = sql(
    `select points_used||' '||discount_points||' '||total from public.food_orders where id='${f.id}'`,
  );
  await A.api.rpc('food_order_cancel', { p_order: f.id, p_reason: 't' }).catch(() => null);
  expect(v.startsWith('0 0.00'), `BRECHA: ${v}`);
  return `ignorado (pontos 0, desconto 0)`;
});
await attack('Cupom de primeiro pedido usado duas vezes (corrida)', async () => {
  const C = await newUser(3, 'cliente', 'Cupom Teste');
  const rs = await Promise.allSettled(
    Array.from({ length: 5 }, (_, i) =>
      C.api.rpc('food_order_create', {
        p_restaurant: S2.loja,
        p_items: [{ item_id: S2.item.id, qty: 1 }],
        p_dropoff: CASA,
        p_payment_method: 'pix',
        p_coupon: 'PRIMEIRA10',
        p_idem: `cupom-${run}-${i}`,
      }),
    ),
  );
  const ok = rs.filter((r) => r.status === 'fulfilled');
  const comDesconto = ok.filter(
    (r) => Number(r.value.discount ?? r.value.coupon_discount ?? 0) > 0,
  );
  const n = Number(
    sql(
      `select count(*) from public.food_orders where customer_id='${C.id}' and discount_coupon > 0`,
    ),
  );
  expect(n <= 1, `BRECHA: ${n} pedidos com o cupom de primeiro pedido`);
  return `${ok.length} pedido(s), ${n} com desconto (${comDesconto.length})`;
});
await attack('Resgatar prêmio sem pontos', async () => {
  const prize = sql(
    `select id from public.reward_prizes where active order by points_cost limit 1`,
  );
  return blocked(A.api.rpc('rewards_redeem', { p_prize: prize }));
});
await attack('Resgatar missão não cumprida', async () => {
  const m = sql(`select id from public.reward_missions where active and metric='pedidos' limit 1`);
  if (!m) return 'sem missão';
  return blocked(A.api.rpc('rewards_claim_mission', { p_mission: m }));
});
await attack('Cancelar pedido do Food depois que a loja aceitou (calote)', async () => {
  const D = await newUser(4, 'cliente', 'Calote Teste');
  const f = await D.api.rpc('food_order_create', {
    p_restaurant: S2.loja,
    p_items: [{ item_id: S2.item.id, qty: 1 }],
    p_dropoff: CASA,
    p_payment_method: 'dinheiro',
  });
  await S2.dono.api.rpc('food_order_transition', {
    p_order: f.id,
    p_to: 'em_preparo',
    p_prep_minutes: 30,
  });
  return blocked(D.api.rpc('food_order_cancel', { p_order: f.id, p_reason: 'desisti' }));
});

console.log('\n# Fraude: indicações e cadastro');
await attack('Motoboy usa o próprio código de indicação', async () => {
  const code = await X.api.rpc('my_referral_code').catch(() => null);
  const c = code?.code ?? code;
  if (!c) return 'sem código';
  return blocked(X.api.rpc('courier_claim_referral', { p_code: c }));
});
await attack('Cliente usa o próprio código de indicação', async () => {
  const r = await A.api.rpc('my_customer_referral').catch(() => null);
  const c = r?.code;
  if (!c) return 'sem código';
  return blocked(
    A.api.rpc('customer_referral_claim', { p_code: c, p_device: 'dev-a' }),
    (r) => !r?.ok,
  );
});
await attack('Várias contas novas no mesmo aparelho usando a mesma indicação', async () => {
  const r = await A.api.rpc('my_customer_referral').catch(() => null);
  if (!r?.code) return 'sem código';
  let ok = 0;
  for (let i = 0; i < 3; i++) {
    const n = await newUser(20 + i, 'cliente', `Fake ${i}`);
    const x = await n.api
      .rpc('customer_referral_claim', { p_code: r.code, p_device: 'mesmo-aparelho' })
      .then((v) => (v?.ok ? 1 : 0))
      .catch(() => 0);
    ok += x;
  }
  expect(ok <= 1, `BRECHA: ${ok} contas do mesmo aparelho usaram a indicação`);
  return `${ok} aceita`;
});
await attack('Cadastro com CPF de outra pessoa já cadastrada', async () => {
  await B.api.rpc('set_my_cpf', { p_cpf: '52998224725' }).catch(() => null);
  return blocked(A.api.rpc('set_my_cpf', { p_cpf: '52998224725' }));
});
await attack('Marcar entregue sem código/foto', () =>
  blocked(Y.api.rpc('transition_order', { p_order_id: oB.id, p_to: 'entregue' })),
);
await attack('Código de entrega por força bruta (motoboy chuta)', async () => {
  for (const st of ['a_caminho_retirada', 'coletado', 'em_transito'])
    await Y.api.rpc('transition_order', { p_order_id: oB.id, p_to: st });
  let blockedAt = 0;
  for (let i = 0; i < 12; i++) {
    const r = await Y.api
      .rpc('verify_security_code', { p_order_id: oB.id, p_code: String(1000 + i) })
      .catch((e) => ({ err: e.message }));
    if (r?.ok) throw new Error('BRECHA: acertou no chute');
    if (r?.escalate || r?.attempts_left === 0) {
      blockedAt = i + 1;
      break;
    }
  }
  expect(blockedAt > 0 && blockedAt <= 10, 'BRECHA: não bloqueou depois de 12 chutes');
  return `bloqueou na tentativa ${blockedAt}`;
});
await attack('Mesmo travado, o código certo não libera a entrega', async () => {
  return blocked(Y.api.rpc('transition_order', { p_order_id: oB.id, p_to: 'entregue' }));
});
await attack('Motoboy em outra cidade aparece perto (GPS falso) — salto impossível', async () => {
  // GPS é informado pelo aparelho; aqui só registramos se o banco aceita teletransporte.
  const r = await X.api
    .update('couriers', `profile_id=eq.${X.id}`, { last_lat: -3.73, last_lng: -38.52 })
    .then(() => 'aceito')
    .catch(() => 'recusado');
  await X.api.update('couriers', `profile_id=eq.${X.id}`, {
    last_lat: CASA.lat,
    last_lng: CASA.lng,
  });
  return `salto de 2.000 km ${r} (risco conhecido: GPS vem do aparelho)`;
});

console.log('\n# Abuso / excesso');
await attack('Cliente abre 30 pedidos seguidos (spam de motoboys)', async () => {
  let ok = 0;
  for (let i = 0; i < 30; i++) {
    const o = await order(A.api).catch(() => null);
    if (o) {
      ok++;
      await A.api.rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 't' });
    }
  }
  expect(ok <= 30, '');
  const E = await newUser(5, 'cliente', 'Spam Teste');
  let abertos = 0;
  for (let i = 0; i < 12; i++)
    abertos += await order(E.api)
      .then(() => 1)
      .catch(() => 0);
  expect(abertos <= 10, `BRECHA: ${abertos} pedidos abertos ao mesmo tempo`);
  return `por hora: ${ok}/30 · abertos ao mesmo tempo: ${abertos} (limite 10)`;
});
await attack('Chamados em massa no suporte', async () => {
  let ok = 0;
  for (let i = 0; i < 20; i++) {
    ok += await A.api
      .rpc('open_ticket', { p_category: 'outro', p_subject: `spam ${i}`, p_message: 'x' })
      .then(() => 1)
      .catch(() => 0);
  }
  expect(ok <= 5, `BRECHA: ${ok} chamados abertos`);
  return `${ok}/20 aceitos (limite 5 abertos)`;
});

const bad = summary();
process.exit(bad ? 1 : 0);
