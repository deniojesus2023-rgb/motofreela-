// Campanhas (etapa 1): admin cria/ativa/pausa/duplica; Parceiro vê as ativas da sua cidade com progresso.
import { ID, as, check, one, pool, save, sys } from '../lib.mjs';

const ADMIN = 'aaaaaaaa-0000-4000-a000-000000000099';
const welcome = {
  name: 'Boas-vindas piloto',
  kind: 'boas_vindas',
  city_id: ID.city,
  budget: 500,
  banner_title: 'Rodou, ganhou!',
  banner_text: 'Faça 25 entregas e escolha camiseta ou capa de chuva.',
  rules: 'Só entregas concluídas com o código do cliente.',
  config: {
    window_days: 60,
    tiers: [
      { deliveries: 25, prize: 'Camiseta ou capa de chuva', amount: 30 },
      { deliveries: 130, prize: 'Bag MotoFreela', amount: 120 },
      { deliveries: 300, prize: 'Capacete MotoFreela ou R$ 200 no Pix', amount: 200 },
    ],
  },
};

const notAdmin = await as(ID.motoboy(1), 'select public.admin_campaign_save($1::jsonb)', [
  JSON.stringify(welcome),
]);
check('motoboy não cria campanha', !notAdmin.ok, notAdmin.error);
const bad = await as(ADMIN, 'select public.admin_campaign_save($1::jsonb)', [
  JSON.stringify({
    ...welcome,
    config: {
      window_days: 60,
      tiers: [
        { deliveries: 50, prize: 'x', amount: 1 },
        { deliveries: 20, prize: 'y', amount: 1 },
      ],
    },
  }),
]);
check('metas fora de ordem são recusadas', !bad.ok, bad.error);

const c = (
  await one(ADMIN, 'select row_to_json(x) c from public.admin_campaign_save($1::jsonb) x', [
    JSON.stringify(welcome),
  ])
).c;
check('admin cria em rascunho', c.status === 'rascunho');
let list = (await one(ID.motoboy(1), 'select public.courier_campaigns() l')).l;
check('rascunho não aparece para o motoboy', list.length === 0);

const n0 = (
  await one(null, "select count(*)::int n from public.notifications where template = 'campanha'")
).n;
const act = await as(ADMIN, "select (public.admin_campaign_status($1, 'ativa')).status s", [c.id]);
const n1 = (
  await one(null, "select count(*)::int n from public.notifications where template = 'campanha'")
).n;
check(
  'ativar avisa os motoboys aprovados da cidade',
  act.ok && n1 - n0 === 12,
  `${n1 - n0} avisos`,
);
await as(ADMIN, "select public.admin_campaign_status($1, 'pausada')", [c.id]);
await as(ADMIN, "select public.admin_campaign_status($1, 'ativa')", [c.id]);
const n2 = (
  await one(null, "select count(*)::int n from public.notifications where template = 'campanha'")
).n;
check('reativar não repete o aviso', n2 === n1);

// Motoboy aprovado depois do início é elegível às boas-vindas; antigo não.
await sys(
  "update public.couriers set verified_at = now() + interval '1 second' where profile_id = $1",
  [ID.motoboy(1)],
);
await sys(
  "update public.couriers set verified_at = now() - interval '30 days' where profile_id = $1",
  [ID.motoboy(2)],
);
await new Promise((r) => setTimeout(r, 1200));
list = (await one(ID.motoboy(1), 'select public.courier_campaigns() l')).l;
check(
  'motoboy novo vê a campanha e é elegível',
  list.length === 1 && list[0].eligible === true && list[0].deliveries === 0,
);
const old = (await one(ID.motoboy(2), 'select public.courier_campaigns() l')).l;
check(
  'motoboy antigo vê, mas não é elegível às boas-vindas',
  old.length === 1 && old[0].eligible === false,
);

// Outra cidade não vê.
await sys(
  "insert into public.cities (id, name, uf, active) values ('00000000-0000-4000-c000-0000000000ff', 'Outra', 'MG', true)",
);
await sys(
  "update public.profiles set city_id = '00000000-0000-4000-c000-0000000000ff' where id = $1",
  [ID.motoboy(3)],
);
const other = (await one(ID.motoboy(3), 'select public.courier_campaigns() l')).l;
check('motoboy de outra cidade não vê', other.length === 0);

// Ativa não muda regra; pausada muda.
const edit = await as(ADMIN, 'select public.admin_campaign_save($1::jsonb)', [
  JSON.stringify({ ...welcome, id: c.id, config: { ...welcome.config, window_days: 30 } }),
]);
check('regra de campanha ativa não muda', !edit.ok, edit.error);
const txt = await as(ADMIN, 'select (public.admin_campaign_save($1::jsonb)).banner_title t', [
  JSON.stringify({ ...welcome, id: c.id, banner_title: 'Rodou, ganhou! 🏍' }),
]);
check(
  'texto do banner muda com a campanha ativa',
  txt.ok && txt.rows[0].t === 'Rodou, ganhou! 🏍',
  txt.error ?? '',
);

await as(ADMIN, "select public.admin_campaign_status($1, 'pausada')", [c.id]);
list = (await one(ID.motoboy(1), 'select public.courier_campaigns() l')).l;
check('pausada some do app', list.length === 0);
const dup = await one(ADMIN, 'select row_to_json(x) c from public.admin_campaign_duplicate($1) x', [
  c.id,
]);
check(
  'duplicar cria rascunho novo',
  dup.c.status === 'rascunho' && dup.c.id !== c.id && dup.c.name.endsWith('(cópia)'),
);

// Período: ativa com fim passado é recusada; vencida vira encerrada.
await sys(
  "update public.campaigns set ends_at = now() - interval '1 minute', starts_at = now() - interval '1 day' where id = $1",
  [c.id],
);
const late = await as(ADMIN, "select public.admin_campaign_status($1, 'ativa')", [c.id]);
check('não ativa campanha com período encerrado', !late.ok, late.error);
await sys('select public.campaigns_close_expired()');
check(
  'campanha vencida vira encerrada',
  (await one(null, 'select status from public.campaigns where id = $1', [c.id])).status ===
    'encerrada',
);
const adm = (await one(ADMIN, 'select public.admin_campaigns() l')).l;
check('lista do admin traz as 2 campanhas', adm.length === 2);
const vis = (await one(ID.motoboy(1), 'select public.admin_campaigns() l')).l;
check('lista do admin vazia para motoboy', vis.length === 0);

const failed = save('07-campanhas.json');
await pool.end();
process.exit(failed ? 1 : 0);
