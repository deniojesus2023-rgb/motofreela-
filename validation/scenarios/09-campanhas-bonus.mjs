// Campanhas (etapa 3): bônus por entrega com chuva (Open-Meteo simulado), horário e alta demanda.
// Cliente paga embutido no frete (sem linha própria); motoboy recebe na carteira até o limite semanal;
// parte paga pela plataforma respeita o teto. Entregas feitas pelo fluxo real.
import { ID, ITENS_PIZZA, as, check, checkout, one, pool, save, sys } from '../lib.mjs';

const ADMIN = 'aaaaaaaa-0000-4000-a000-000000000099';
let cust = 30;

async function deliver(m, customer = cust++) {
  await sys('update public.couriers set online = (profile_id = $1)', [ID.motoboy(m)]);
  const f = (await checkout(customer)).rows[0].o;
  await as(ID.atendente1, "select public.food_order_transition($1, 'em_preparo', 5)", [f.id]);
  await as(ID.atendente1, "select public.food_order_transition($1, 'pronto')", [f.id]);
  const off = await one(
    null,
    'select f.id, f.order_id from public.order_offers f join public.orders o on o.id = f.order_id where o.food_order_id = $1 and f.response is null',
    [f.id],
  );
  await as(ID.motoboy(m), 'select public.respond_offer($1, true)', [off.id]);
  for (const to of ['a_caminho_retirada', 'coletado', 'em_transito'])
    await as(ID.motoboy(m), `select public.transition_order($1, '${to}')`, [off.order_id]);
  const code = await one(ID.cliente(customer), 'select public.get_security_code($1) c', [
    off.order_id,
  ]);
  await as(ID.motoboy(m), 'select public.verify_security_code($1, $2)', [off.order_id, code.c]);
  const r = await as(ID.motoboy(m), "select (public.transition_order($1, 'entregue')).status s", [
    off.order_id,
  ]);
  if (!r.ok) throw new Error(r.error);
  return { food: f, order: off.order_id };
}
const quote = (n) =>
  one(ID.cliente(n), 'select public.food_quote($1, $2::jsonb, $3::jsonb) q', [
    ID.lojaA,
    JSON.stringify(ITENS_PIZZA),
    JSON.stringify({ address_id: ID.endereco(n) }),
  ]).then((r) => r.q);
const save_ = (c) =>
  one(ADMIN, 'select row_to_json(x) c from public.admin_campaign_save($1::jsonb) x', [
    JSON.stringify(c),
  ]).then((r) => r.c);
const status = (id, s) => as(ADMIN, 'select public.admin_campaign_status($1, $2)', [id, s]);
const wallet = (m, like) =>
  one(
    null,
    'select coalesce(sum(amount), 0)::float s from public.wallet_entries where courier_id = $1 and description like $2',
    [ID.motoboy(m), like],
  ).then((r) => r.s);
const base = { city_id: ID.city, banner_title: 'Bônus', rules: null };

// ── Chuva, pago pelo cliente, limite semanal R$ 5 ──
await sys('update public.cities set center_lat = -19.97, center_lng = -44.43 where id = $1', [
  ID.city,
]);
const chuva = await save_({
  ...base,
  name: 'Bônus chuva',
  kind: 'bonus_entrega',
  budget: 500,
  config: {
    amount: 2,
    paid_by: 'cliente',
    weekly_cap: 5,
    triggers: { rain: true, demand: false, schedule: [] },
  },
});
check('admin cria o bônus de chuva', !!chuva?.id);
await status(chuva.id, 'ativa');

const q0 = await quote(1);
const fee0 = Number(q0.delivery?.fee ?? q0.delivery_fee);
check('sem chuva: frete normal', Number.isFinite(fee0) && fee0 > 0, `frete ${fee0}`);

await sys('select public.weather_tick()');
const req = await one(
  null,
  "select id, url from net.http_requests where url like 'https://api.open-meteo.com/%' order by id desc limit 1",
);
check(
  'consulta o Open-Meteo com as coordenadas da cidade',
  !!req && req.url.includes('latitude=-19.97') && req.url.includes('current=precipitation'),
  req?.url,
);
await sys('insert into net._http_response (id, status_code, content) values ($1, 200, $2)', [
  req.id,
  JSON.stringify({ current: { precipitation: 1.4, rain: 1.4, weather_code: 61 } }),
]);
await sys('select public.weather_tick()');
const w = await one(ADMIN, 'select public.admin_city_weather($1) w', [ID.city]);
check(
  'resposta lida: está chovendo',
  w.w.raining === true && Number(w.w.precip_mm) === 1.4,
  JSON.stringify(w.w),
);

const q1 = await quote(1);
const fee1 = Number(q1.delivery?.fee ?? q1.delivery_fee);
check('com chuva: frete sobe R$ 2,00', Math.abs(fee1 - fee0 - 2) < 0.001, `${fee0} → ${fee1}`);
check(
  'cotação não mostra o bônus como linha',
  !/b[oô]nus|campanha|chuva/i.test(JSON.stringify(q1)),
);

const d1 = await deliver(3);
const o1 = await one(
  null,
  'select campaign_id, campaign_bonus::float b, courier_amount::float c, platform_amount::float p, price_total::float t from public.orders where id = $1',
  [d1.order],
);
check(
  'entrega guarda o bônus da campanha',
  o1.campaign_id === chuva.id && o1.b === 2,
  JSON.stringify(o1),
);
check(
  'valores da entrega fecham (motoboy + plataforma = total)',
  Math.abs(o1.c + o1.p - o1.t) < 0.001,
);
check(
  'motoboy recebe R$ 2,00 na carteira ao entregar',
  (await wallet(3, 'Bônus · Bônus chuva')) === 2,
);

await deliver(3);
await deliver(3);
await deliver(3);
const wk = await one(
  null,
  'select sum(amount)::float paid, sum(capped)::float capped, count(*)::int n from public.campaign_bonus_payouts where campaign_id = $1 and courier_id = $2',
  [chuva.id, ID.motoboy(3)],
);
check(
  'limite semanal: 4 entregas pagam R$ 5 (2 + 2 + 1 + 0)',
  wk.paid === 5 && wk.capped === 3 && wk.n === 4,
  JSON.stringify(wk),
);
check('carteira bate com o limite', (await wallet(3, 'Bônus · Bônus chuva')) === 5);

const app = (await one(ID.motoboy(3), 'select public.courier_campaigns() l')).l.find(
  (x) => x.id === chuva.id,
);
check(
  'app: bônus ativo agora por chuva e ganho da semana',
  app.bonus_now === 'chuva' && Number(app.week_earned) === 5,
  JSON.stringify({ n: app.bonus_now, w: app.week_earned }),
);
const adm = (await one(ADMIN, 'select public.admin_campaigns() l')).l.find(
  (x) => x.id === chuva.id,
);
check(
  'admin: resumo do bônus e "no ar agora"',
  adm.bonus.orders === 4 && Number(adm.bonus.paid) === 5 && adm.active_now === 'chuva',
  JSON.stringify(adm.bonus),
);
check('pago pelo cliente não consome o teto', Number(adm.spent) === 0);

// Admin desliga a chuva manualmente.
await as(ADMIN, 'select public.admin_set_rain($1, false)', [ID.city]);
const q2 = await quote(1);
check(
  'chuva desligada pelo admin: frete volta ao normal',
  Number(q2.delivery?.fee ?? q2.delivery_fee) === fee0,
);
const mot = await as(ID.motoboy(3), 'select public.admin_set_rain($1, true)', [ID.city]);
check('motoboy não controla a chuva', !mot.ok);
await as(ADMIN, 'select public.admin_set_rain($1, null)', [ID.city]);
await status(chuva.id, 'encerrada');

// ── Horário, pago pela plataforma, teto R$ 4 ──
const plat = await save_({
  ...base,
  name: 'Pico plataforma',
  kind: 'bonus_entrega',
  budget: 4,
  config: {
    amount: 3,
    paid_by: 'plataforma',
    weekly_cap: 0,
    triggers: {
      rain: false,
      demand: false,
      schedule: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '00:00', end: '23:59' }],
    },
  },
});
await status(plat.id, 'ativa');
const q3 = await quote(1);
check(
  'pago pela plataforma: cliente paga o frete normal',
  Number(q3.delivery?.fee ?? q3.delivery_fee) === fee0,
);
await deliver(4);
check('horário de pico: motoboy recebe R$ 3', (await wallet(4, 'Bônus · Pico plataforma')) === 3);
await deliver(4);
const pz = await one(
  null,
  'select status, budget_alerted_at is not null alerted from public.campaigns where id = $1',
  [plat.id],
);
check(
  'teto: 2º bônus não é pago e a campanha pausa',
  (await wallet(4, 'Bônus · Pico plataforma')) === 3 && pz.status === 'pausada' && pz.alerted,
);
const spent = (await one(ADMIN, 'select public.admin_campaigns() l')).l.find(
  (x) => x.id === plat.id,
).spent;
check('gasto da plataforma = R$ 3', Number(spent) === 3, String(spent));

// ── Alta demanda ──
const dem = await save_({
  ...base,
  name: 'Demanda',
  kind: 'bonus_entrega',
  budget: 500,
  config: {
    amount: 1.5,
    paid_by: 'cliente',
    weekly_cap: 0,
    triggers: { rain: false, demand: true, schedule: [] },
  },
});
await status(dem.id, 'ativa');
const qd0 = await quote(1);
check('sem fila: sem bônus de demanda', Number(qd0.delivery?.fee ?? qd0.delivery_fee) === fee0);
await sys('update public.couriers set online = false');
for (let k = 0; k < 3; k++) {
  const f = (await checkout(cust++)).rows[0].o;
  await as(ID.atendente1, "select public.food_order_transition($1, 'em_preparo', 5)", [f.id]);
  await as(ID.atendente1, "select public.food_order_transition($1, 'pronto')", [f.id]);
}
const busc = await one(null, "select count(*)::int n from public.orders where status = 'buscando'");
const qd1 = await quote(1);
check(
  '3 pedidos esperando motoboy e ninguém livre: bônus de demanda entra',
  Number(qd1.delivery?.fee ?? qd1.delivery_fee) === fee0 + 1.5,
  `buscando ${busc.n} · ${qd1.delivery?.fee ?? qd1.delivery_fee}`,
);

const failed = save('09-campanhas-bonus.json');
await pool.end();
process.exit(failed ? 1 : 0);
