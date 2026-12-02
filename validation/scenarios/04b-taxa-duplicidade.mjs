// Mede com que frequência o clique duplo gera pedido duplicado (clientes novos, 2 envios simultâneos).
import { ID, checkout, one, pool, save, check, sys } from '../lib.mjs';
const T = Number(process.env.TRIALS ?? 30);
let dup = 0,
  dupNoAcct = 0;
for (let i = 0; i < T; i++) {
  const n = 40 + i;
  await Promise.all([checkout(n), checkout(n)]);
  if (
    (
      await one(null, 'select count(*)::int c from public.food_orders where customer_id = $1', [
        ID.cliente(n),
      ])
    ).c > 1
  )
    dup++;
}
for (let i = 0; i < T; i++) {
  const n = 80 + (i % 40);
  await sys('delete from public.food_orders where customer_id = $1', [ID.cliente(n)]);
  await sys('delete from public.reward_accounts where profile_id = $1', [ID.cliente(n)]);
  await Promise.all([checkout(n), checkout(n)]);
  if (
    (
      await one(null, 'select count(*)::int c from public.food_orders where customer_id = $1', [
        ID.cliente(n),
      ])
    ).c > 1
  )
    dupNoAcct++;
}
const acctRow = (
  await one(null, 'select count(*)::int c from public.reward_accounts where profile_id = $1', [
    ID.cliente(40),
  ])
).c;
check(`2 envios simultâneos, cliente com histórico: duplicou ${dup}/${T}`, dup === 0);
check(`2 envios simultâneos, 1º pedido da conta: duplicou ${dupNoAcct}/${T}`, dupNoAcct === 0);
const failed = save('04b-taxa-duplicidade.json', {
  trials: T,
  dup,
  dupNoAcct,
  reward_account_criada_no_pedido: acctRow === 1,
});
await pool.end();
process.exit(failed ? 1 : 0);
