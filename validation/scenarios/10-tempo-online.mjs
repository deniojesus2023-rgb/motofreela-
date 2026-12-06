// Tempo online do parceiro no dia (Início 41a/41b): só o gatilho grava, soma ao ficar offline,
// e o painel mostra o somado + a sessão aberta.
import { ID, as, check, one, pool, save, sys } from '../lib.mjs';

const M = ID.motoboy(5);
const dash = () =>
  one(M, 'select public.courier_dashboard() d').then((r) => Number(r.d.online_min));

await sys('update public.couriers set online = false where profile_id = $1', [M]);
await as(
  M,
  "update public.couriers set online_since = now() - interval '5 hours', online_day_seconds = 99999 where profile_id = auth.uid()",
);
const forged = await one(
  null,
  'select online_since, online_day_seconds s from public.couriers where profile_id = $1',
  [M],
);
check(
  'parceiro não consegue forjar o tempo online',
  forged.online_since === null && forged.s === 0,
  JSON.stringify(forged),
);

await as(M, 'update public.couriers set online = true where profile_id = auth.uid()');
const on = await one(null, 'select online_since from public.couriers where profile_id = $1', [M]);
check('ficar online marca o início', !!on.online_since);

// Simula 50 min online (ajuste direto, sem o gatilho).
await sys('alter table public.couriers disable trigger couriers_online_clock');
await sys(
  "update public.couriers set online_since = now() - interval '50 min' where profile_id = $1",
  [M],
);
await sys('alter table public.couriers enable trigger couriers_online_clock');
check('sessão aberta conta no painel (50 min)', (await dash()) === 50);

await as(M, 'update public.couriers set online = false where profile_id = auth.uid()');
check('ao pausar, soma no dia (50 min)', (await dash()) === 50);

await as(M, 'update public.couriers set online = true where profile_id = auth.uid()');
await sys('alter table public.couriers disable trigger couriers_online_clock');
await sys(
  "update public.couriers set online_since = now() - interval '22 min' where profile_id = $1",
  [M],
);
await sys('alter table public.couriers enable trigger couriers_online_clock');
check('segunda sessão soma com a primeira (72 min)', (await dash()) === 72);

const failed = save('10-tempo-online.json');
await pool.end();
process.exit(failed ? 1 : 0);
