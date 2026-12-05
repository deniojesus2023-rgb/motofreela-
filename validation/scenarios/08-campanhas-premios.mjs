// Campanhas (etapa 2): metas → prêmios, indicação motoboy→motoboy, antifraude, espera de 7 dias,
// carteira, teto e ações do admin. Entregas feitas pelo fluxo real (checkout → loja → motoboy → código).
import { ID, as, check, checkout, one, pool, save, sys } from '../lib.mjs';

const ADMIN = 'aaaaaaaa-0000-4000-a000-000000000099';
let cust = 60;

/** Entrega completa feita pelo motoboy N (os outros ficam offline para a oferta ir para ele). */
async function deliver(m, customer = cust++, self = false) {
  await sys('update public.couriers set online = (profile_id = $1)', [ID.motoboy(m)]);
  const f = self
    ? (
        await one(
          ID.motoboy(m),
          `select row_to_json(x) o from public.food_order_create(p_restaurant => $1, p_items => $2::jsonb,
        p_dropoff => '{"street":"Rua do Motoboy","number":"1","lat":-19.99,"lng":-44.43}'::jsonb, p_payment_method => 'dinheiro') x`,
          [ID.lojaA, JSON.stringify([{ item_id: ID.pizza, qty: 1, options: [], notes: null }])],
        )
      ).o
    : (await checkout(customer)).rows[0].o;
  const payer = self ? ID.motoboy(m) : ID.cliente(customer);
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
  const code = await one(payer, 'select public.get_security_code($1) c', [off.order_id]);
  await as(ID.motoboy(m), 'select public.verify_security_code($1, $2)', [off.order_id, code.c]);
  const r = await as(ID.motoboy(m), "select (public.transition_order($1, 'entregue')).status s", [
    off.order_id,
  ]);
  if (!r.ok) throw new Error(r.error);
}
const save_ = (c) =>
  one(ADMIN, 'select row_to_json(x) c from public.admin_campaign_save($1::jsonb) x', [
    JSON.stringify(c),
  ]).then((r) => r.c);
const activate = (id) => as(ADMIN, "select public.admin_campaign_status($1, 'ativa')", [id]);
const rewards = (m, camp) =>
  sys(
    'select tier, kind, amount, status, related_id from public.campaign_rewards where courier_id = $1 and campaign_id = $2 order by tier, related_id',
    [ID.motoboy(m), camp],
  ).then((r) => r.rows);
const base = { city_id: ID.city, budget: 500, banner_title: 'Teste', rules: null };

// Motoboys 1 e 2 são "novos": aprovados depois do início das campanhas.
const bv = await save_({
  ...base,
  name: 'Boas-vindas',
  kind: 'boas_vindas',
  config: {
    window_days: 90,
    tiers: [
      { deliveries: 2, prize: 'Camiseta', amount: 30 },
      { deliveries: 4, prize: 'Bag', amount: 120 },
    ],
  },
});
const ind = await save_({
  ...base,
  name: 'Indique',
  kind: 'indicacao',
  config: {
    window_days: 60,
    max_per_referrer: 1,
    tiers: [
      { deliveries: 2, amount: 15 },
      { deliveries: 3, amount: 25 },
    ],
  },
});
const des = await save_({
  ...base,
  name: 'Desafio',
  kind: 'desafio',
  budget: 40,
  config: { deliveries: 3, amount: 35 },
});
for (const c of [bv, ind, des]) await activate(c.id);
await new Promise((r) => setTimeout(r, 300));
await sys(
  "update public.couriers set status = 'pendente', online = false, verified_at = null where profile_id = any($1::uuid[])",
  [[ID.motoboy(1), ID.motoboy(2)]],
);
await sys("update public.couriers set status = 'aprovado' where profile_id = any($1::uuid[])", [
  [ID.motoboy(1), ID.motoboy(2)],
]);
const va = await one(
  null,
  'select c.verified_at > k.starts_at ok from public.couriers c, public.campaigns k where c.profile_id = $1 and k.id = $2',
  [ID.motoboy(1), bv.id],
);
check('aprovar o motoboy grava a data de aprovação (depois do início da campanha)', va.ok === true);

// ── Indicação ──
const code = (await one(ID.motoboy(1), 'select (public.my_referral_code()).code c')).c;
const self = await as(ID.motoboy(1), 'select public.courier_claim_referral($1)', [code]);
check('não usa o próprio código', !self.ok, self.error);
const ok = await as(ID.motoboy(2), 'select public.courier_claim_referral($1) r', [code]);
check('motoboy 2 informa o código do 1', ok.ok, ok.error ?? JSON.stringify(ok.rows[0].r));
const again = await as(ID.motoboy(2), 'select public.courier_claim_referral($1)', [code]);
check('não informa duas vezes', !again.ok, again.error);
const code2 = (await one(ID.motoboy(2), 'select (public.my_referral_code()).code c')).c;
const cross = await as(ID.motoboy(1), 'select public.courier_claim_referral($1)', [code2]);
check('indicação cruzada não vale', !cross.ok, cross.error);
const st = (await one(ID.motoboy(3), 'select public.courier_referral_status() s')).s;
check(
  'status da indicação para quem ainda pode informar',
  st.can_claim === true && st.claimed === false,
);

// ── Entregas do motoboy 1: boas-vindas ──
await deliver(1);
check('1 entrega: nenhum prêmio ainda', (await rewards(1, bv.id)).length === 0);
await deliver(1);
let r1 = await rewards(1, bv.id);
check(
  '2 entregas: camiseta aguardando 7 dias',
  r1.length === 1 && r1[0].kind === 'brinde' && r1[0].status === 'aguardando',
);

// Pedido feito pela conta do próprio motoboy e entregue por ele não conta.
await deliver(1, 0, true);
const prog = (await one(ID.motoboy(1), 'select public.courier_campaigns() l')).l.find(
  (x) => x.id === bv.id,
);
check(
  'entrega para a própria conta do motoboy não conta',
  prog.deliveries === 2,
  `contou ${prog.deliveries}`,
);
await deliver(1);
await deliver(1);
r1 = await rewards(1, bv.id);
check('4 entregas válidas: bag', r1.length === 2 && r1[1].tier === 1);

// ── Desafio (teto R$ 40): motoboy 1 ganha R$ 35; motoboy 2 não cabe mais ──
r1 = await rewards(1, des.id);
check(
  'desafio: 3 entregas = R$ 35 aguardando',
  r1.length === 1 && Number(r1[0].amount) === 35 && r1[0].kind === 'pix',
);

// ── Motoboy 2 (indicado): 3 entregas ──
await deliver(2);
await deliver(2);
const i1 = await rewards(1, ind.id);
const i2 = await rewards(2, ind.id);
check(
  'indicado com 2 entregas: os dois ganham R$ 15',
  i1.length === 1 && i2.length === 1 && Number(i1[0].amount) === 15 && Number(i2[0].amount) === 15,
);
await deliver(2);
const d2 = await rewards(2, des.id);
const camp = await one(
  null,
  'select status, budget_alerted_at from public.campaigns where id = $1',
  [des.id],
);
check(
  'teto do desafio atingido: motoboy 2 não ganha e a campanha pausa',
  d2.length === 0 && camp.status === 'pausada' && camp.budget_alerted_at,
);
const alerts = (
  await one(
    null,
    "select count(*)::int n from public.notifications where profile_id = $1 and payload->>'title' like 'Teto atingido%'",
    [ADMIN],
  )
).n;
check('admin avisado uma vez do teto', alerts === 1, `${alerts}`);
const i3 = await rewards(1, ind.id);
check(
  'indicado com 3 entregas: + R$ 25 para os dois',
  i3.length === 2 && (await rewards(2, ind.id)).length === 2,
);

// ── Espera de 7 dias, carteira e brinde ──
const tick0 = await sys('select public.campaigns_tick() n');
check(
  'antes de 7 dias nada é pago',
  (await one(null, "select count(*)::int n from public.campaign_rewards where status = 'pago'"))
    .n === 0,
  `tick ${tick0.rows[0].n}`,
);
await sys("update public.campaign_rewards set release_at = now() - interval '1 minute'");
await sys('select public.campaigns_tick()');
const wallet = await one(
  null,
  "select coalesce(sum(amount), 0)::numeric s from public.wallet_entries where courier_id = $1 and description like 'Campanha ·%'",
  [ID.motoboy(1)],
);
check(
  'motoboy 1: R$ 35 (desafio) + R$ 15 + R$ 25 (indicação) na carteira',
  Number(wallet.s) === 75,
  `R$ ${wallet.s}`,
);
const brindes = (
  await sys(
    "select id, status from public.campaign_rewards where courier_id = $1 and kind = 'brinde' order by tier",
    [ID.motoboy(1)],
  )
).rows;
check(
  'brindes viram "a entregar"',
  brindes.every((b) => b.status === 'a_entregar'),
);

// ── Admin ──
const ent = await as(
  ADMIN,
  "select (public.admin_campaign_reward_action($1, 'entregue')).status s",
  [brindes[0].id],
);
check(
  'admin marca camiseta como entregue',
  ent.ok && ent.rows[0].s === 'entregue',
  ent.error ?? '',
);
const pix = await as(
  ADMIN,
  "select (public.admin_campaign_reward_action($1, 'pagar_pix')).status s",
  [brindes[1].id],
);
check(
  'admin troca a bag por Pix (vai para a carteira)',
  pix.ok && pix.rows[0].s === 'pago',
  pix.error ?? '',
);
const noReason = await as(ADMIN, "select public.admin_campaign_reward_action($1, 'cancelar')", [
  brindes[1].id,
]);
check('cancelar pago não vale', !noReason.ok, noReason.error);
const mine = await as(ID.motoboy(1), "select public.admin_campaign_reward_action($1, 'entregue')", [
  brindes[0].id,
]);
check('motoboy não usa ação do admin', !mine.ok, mine.error);
const list = (await one(ADMIN, 'select public.admin_campaigns() l')).l.find((x) => x.id === bv.id);
// Motoboy 1: camiseta (30) + bag (120); motoboy 2 (indicado, 3 entregas): camiseta (30).
check(
  'lista do admin mostra gasto e ganhadores',
  Number(list.spent) === 180 && list.winners === 2,
  `gasto ${list.spent} · ${list.winners} ganhadores`,
);

// ── App do motoboy ──
const app1 = (await one(ID.motoboy(1), 'select public.courier_campaigns() l')).l;
const indApp = app1.find((x) => x.id === ind.id);
check(
  'app: indicador vê o indicado e as entregas dele',
  indApp.referrals.length === 1 && indApp.referrals[0].deliveries === 3,
);
check(
  'app: prêmios aparecem com a situação',
  app1.find((x) => x.id === bv.id).rewards.length === 2,
);
const app2 = (await one(ID.motoboy(2), 'select public.courier_campaigns() l')).l.find(
  (x) => x.id === ind.id,
);
check('app: indicado vê quem o indicou', app2.referred_by?.name === 'Motoboy');

// ── Análise antifraude: muitas entregas para o mesmo cliente ──
await sys(
  "update public.couriers set status = 'pendente', online = false, verified_at = null where profile_id = $1",
  [ID.motoboy(4)],
);
await sys("update public.couriers set status = 'aprovado' where profile_id = $1", [ID.motoboy(4)]);
await sys(
  "update public.campaigns set config = jsonb_set(config, '{tiers,0,deliveries}', '10') #- '{tiers,1}' #- '{tiers,1}' where id = $1",
  [bv.id],
);
for (let k = 0; k < 10; k++) await deliver(4, 110);
const r4 = await rewards(4, bv.id);
check(
  '10 entregas para o mesmo cliente: prêmio fica em análise',
  r4.length === 1 && r4[0].status === 'em_analise',
  JSON.stringify(r4),
);

const failed = save('08-campanhas-premios.json');
await pool.end();
process.exit(failed ? 1 : 0);
