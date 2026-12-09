// LGPD pela API: cópia dos dados, exclusão de conta e prazos de guarda. Banco de TESTE local apenas.
// Uso: bash packages/db/tests/api/banco-local.sh && node packages/db/tests/api/lgpd.mjs
import { login, signupUser, sql, step, expect, summary, as, ANON } from './lib.mjs';

const run = Date.now().toString().slice(-6);
const phone = (n) => `+55315${run}${String(n).padStart(2, '0')}`;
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

const cliId = signupUser({ phone: phone(1), role: 'cliente' });
const cli = login(cliId);
await cli.rpc('complete_signup', { p_full_name: 'Titular Teste', p_email: 'titular@example.test' });

console.log('\n# Direito de acesso (cópia dos dados)');
let fav;
await step('Titular baixa a cópia dos próprios dados', async () => {
  fav = {
    id: sql(`insert into public.addresses (owner_profile_id, label, street, number, district, lat, lng, city_id)
    select '${cliId}', 'Casa da mãe', '${CASA.street}', '${CASA.number}', '${CASA.district}', ${CASA.lat}, ${CASA.lng}, city_id
    from public.profiles where id='${cliId}' returning id`).split('\n')[0],
  };
  const o = await cli.rpc('create_express_order', {
    p_pickup: CASA,
    p_dropoff: LOJA,
    p_category: 'documentos',
    p_size: 'P',
    p_recipient_name: 'Terceiro',
    p_recipient_phone: '+5531900000009',
    p_payment_method: 'pix',
  });
  await cli.rpc('transition_order', { p_order_id: o.id, p_to: 'cancelada', p_reason: 't' });
  const d = await cli.rpc('my_data_export');
  expect(d.perfil?.nome === 'Titular Teste', 'sem perfil');
  expect(d.enderecos.length >= 1 && d.entregas.length >= 1, 'faltam endereços/entregas');
  return `${Object.keys(d).length - 1} seções · ${d.entregas.length} entrega(s)`;
});
await step('Ninguém mais consegue a cópia: só a própria pessoa', async () => {
  const r = await as(ANON)
    .rpc('my_data_export')
    .catch(() => null);
  expect(!r, 'anônimo exportou dados');
  return 'só logado, só os próprios dados';
});

console.log('\n# Exclusão de conta');
const motoId = signupUser({ phone: phone(2), role: 'motoboy' });
const moto = login(motoId);
await moto.rpc('complete_signup', { p_full_name: 'Motoboy Titular' });
await step(
  'Cliente exclui a conta: some nome, telefone, e-mail, endereço salvo e avisos',
  async () => {
    await cli.rpc('delete_my_account');
    const p =
      sql(`select full_name||'|'||coalesce(phone,'')||'|'||coalesce(contact_email,'')||'|'||(deleted_at is not null)
                 from public.profiles where id='${cliId}'`);
    expect(p === 'Conta excluída|||true', `perfil: ${p}`);
    const left = sql(`select count(*) from public.addresses where id='${fav.id}'`);
    expect(left === '0', 'endereço salvo (nunca usado) continua');
    const labels = sql(
      `select count(*) from public.addresses where owner_profile_id='${cliId}' and (label is not null or notes is not null)`,
    );
    expect(labels === '0', 'apelidos de endereço continuam');
    const n = sql(`select count(*) from public.notifications where profile_id='${cliId}'`);
    expect(n === '0', `${n} avisos continuam`);
    return 'perfil anônimo · histórico de pedidos mantido (fiscal)';
  },
);
await step('Motoboy exclui a conta: página pública e código de indicação saem do ar', async () => {
  sql(`insert into public.courier_public_pages (courier_id, slug, display_name, services, status)
       values ('${motoId}', 'moto-lgpd-${run}', 'Motoboy Titular', array['avulsa'], 'publicada')`);
  await moto.rpc('delete_my_account');
  const pg = sql(
    `select status||'|'||display_name from public.courier_public_pages where courier_id='${motoId}'`,
  );
  expect(pg === 'pausada|Conta excluída', `página: ${pg}`);
  const pub = await as(ANON)
    .rpc('public_page', { p_slug: `moto-lgpd-${run}` })
    .catch(() => null);
  expect(!pub || !JSON.stringify(pub).includes('Titular'), 'página pública ainda mostra o nome');
  return 'fora do ar';
});

console.log('\n# Prazos de guarda');
await step('Rotina diária apaga/desidentifica o que passou do prazo', async () => {
  const o = sql(
    `select id from public.orders where status in ('entregue','cancelada') and recipient_phone is not null limit 1`,
  );
  sql(`set session_replication_role=replica;
       update public.orders set created_at = now() - interval '400 days', delivered_at = now() - interval '400 days', updated_at = now() - interval '400 days' where id='${o}';
       update public.order_events set created_at = now() - interval '100 days', lat = -20, lng = -44 where order_id='${o}';
       insert into public.notifications (profile_id, channel, template, payload, status, created_at)
         select id, 'push', 'teste', '{}', 'enviada', now() - interval '200 days' from public.profiles limit 1;`);
  const r = JSON.parse(sql(`select private.lgpd_retention()`));
  expect(
    sql(`select recipient_phone is null from public.orders where id='${o}'`) === 't',
    'telefone do destinatário ficou',
  );
  expect(
    sql(`select count(*) from public.order_events where order_id='${o}' and lat is not null`) ===
      '0',
    'GPS antigo ficou',
  );
  expect(r.avisos >= 1, 'aviso antigo ficou');
  return JSON.stringify(r);
});
await step('A rotina está agendada (todo dia de madrugada)', () => {
  const j = sql(`select schedule from cron.job where jobname='mf-lgpd-retention'`);
  expect(j, 'não agendada');
  return j;
});
process.exit(summary() ? 1 : 0);
