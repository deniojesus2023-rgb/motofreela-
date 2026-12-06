// Meta de ganhos do dia: fica na conta (vale em qualquer aparelho), só o próprio
// parceiro muda a dele e o valor tem limites.
import { ID, as, check, one, pool, save } from '../lib.mjs';

const M = ID.motoboy(6);
const O = ID.motoboy(7);
const goal = (uid) =>
  one(null, 'select daily_goal g from public.couriers where profile_id = $1', [uid]).then((r) =>
    Number(r.g),
  );

check('meta começa em R$ 200', (await goal(M)) === 200);

await as(M, 'update public.couriers set daily_goal = 350 where profile_id = auth.uid()');
check('parceiro salva a própria meta', (await goal(M)) === 350);

const seen = await one(M, 'select daily_goal g from public.couriers where profile_id = auth.uid()');
check('outra sessão do parceiro lê a mesma meta', Number(seen.g) === 350);

await as(O, 'update public.couriers set daily_goal = 999 where profile_id = $1', [M]);
check('outro parceiro não muda a meta dele', (await goal(M)) === 350);

const bad = await as(M, 'update public.couriers set daily_goal = 0 where profile_id = auth.uid()');
check('meta fora do limite é recusada', !bad.ok && (await goal(M)) === 350, bad.error);

const failed = save('11-meta-diaria.json');
await pool.end();
process.exit(failed ? 1 : 0);
