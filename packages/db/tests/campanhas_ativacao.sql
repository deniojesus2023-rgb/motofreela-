-- Teste das campanhas com ativação (desafio diário). Roda tudo numa transação e desfaz no fim:
-- nada fica gravado. Use só em banco de teste:  psql -d <banco_de_teste> -f tests/campanhas_ativacao.sql
-- Cobre: aviso do dia, ativação (e segunda ativação recusada), aviso de "falta pouco", meta batida com
-- pagamento na hora (uma vez por dia), relatório por dia, prazo para ativar, meta por valor ganho sem
-- ativação e as validações do admin.
\set ON_ERROR_STOP 1
begin;
set client_min_messages = warning;
-- Base de teste (nada disso existe em produção).
insert into public.cities (id, name, uf, active) values ('00000000-0000-0000-0000-0000000000c1', 'Teste', 'MG', true);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1','adm@teste'), ('00000000-0000-0000-0000-0000000000b1','moto@teste'), ('00000000-0000-0000-0000-0000000000d1','cli@teste');
update public.profiles set city_id = '00000000-0000-0000-0000-0000000000c1' where id in ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000d1');
update public.profiles set role = 'admin', admin_role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'motoboy', full_name = 'Moto Teste', phone = '+5531999990001' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set full_name = 'Cliente Teste', phone = '+5531999990002' where id = '00000000-0000-0000-0000-0000000000d1';
insert into public.couriers (profile_id, status, verified_at) values ('00000000-0000-0000-0000-0000000000b1', 'aprovado', now() - interval '30 days')
  on conflict (profile_id) do update set status = 'aprovado';
select count(*) as perfis from public.profiles;
set client_min_messages = warning;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","admin_role":"super_admin","role":"authenticated"}', false);
select (public.admin_campaign_save('{
  "name":"Bônus de hoje teste","kind":"desafio","city_id":"00000000-0000-0000-0000-0000000000c1",
  "starts_at":"2026-01-01T00:00:00Z","budget":500,
  "config":{"metric":"entregas","deliveries":2,"amount":50,"opt_in":true,"repeat_days":[0,1,2,3,4,5,6],
            "day_start":"00:00","day_end":"23:59","slots":5,"pay_now":true},
  "ui":{"cta_label":"Quero participar","notify_at":"00:00","notify_title":"Bônus de hoje: {meta} = {premio}",
        "notify_body":"Ative até {fim}.","near_left":1,"near_body":"Só mais {faltam}!","done_title":"Bateu! {premio} na carteira"},
  "banner_title":"Faça 2 entregas e ganhe R$ 50","banner_text":"Ative para participar"}'::jsonb)).id \gset camp_
select status from public.admin_campaign_status(:'camp_id', 'ativa');
select template, payload->>'title' t, payload->>'body' b from public.notifications order by created_at;
select * from public.campaign_notices;
-- Entregador
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', false);
select jsonb_pretty(x -> 'round') from jsonb_array_elements(public.courier_campaigns()) x;
select (public.courier_campaign_activate(:'camp_id')) ->> 'activated_at' is not null as ativou;
-- Segunda ativação falha
do $$ begin perform public.courier_campaign_activate((select id from public.campaigns limit 1)); raise exception 'devia falhar';
exception when others then raise notice 'ok: %', sqlerrm; end $$;
set client_min_messages = notice;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', false);
do $$ begin perform public.courier_campaign_activate((select id from public.campaigns limit 1)); raise exception 'devia falhar';
exception when others then raise notice 'segunda ativação: %', sqlerrm; end $$;
select set_config('request.jwt.claims', '', false);
-- Pedidos já concluídos, inseridos sem gatilhos; a conclusão (update) roda os gatilhos de verdade.
set session_replication_role = replica;
insert into public.addresses (id, owner_profile_id, city_id, street, number, district, lat, lng)
values ('00000000-0000-0000-0000-00000000ad01', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'Rua A', '1', 'Centro', -19.9, -44.3);
insert into public.orders (id, status, city_id, customer_id, courier_id, pickup_address_id, dropoff_address_id, category, size,
  recipient_name, distance_km, price_base, price_distance, price_fees, price_total, courier_amount, platform_amount, payment_method)
select ('00000000-0000-0000-0000-0000000000e' || g)::uuid, 'em_transito', '00000000-0000-0000-0000-0000000000c1',
  '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1',
  '00000000-0000-0000-0000-00000000ad01', '00000000-0000-0000-0000-00000000ad01', 'documentos', 'P', 'Fulano', 2,
  10, 2, 0, 12, 9.6, 2.4, 'pix' from generate_series(1, 3) g;
insert into public.order_secrets (order_id, code_encrypted, code_hash, verified_at)
select id, '\x00', 'x', now() from public.orders;
set session_replication_role = origin;
update public.orders set status = 'entregue', delivered_at = now() where id = '00000000-0000-0000-0000-0000000000e1';
select 'depois de 1' etapa, (select count(*) from public.campaign_rewards) premios, (select near_sent_at is not null from public.campaign_activations) aviso_perto;
update public.orders set status = 'entregue', delivered_at = now() where id = '00000000-0000-0000-0000-0000000000e2';
select 'depois de 2' etapa, status, amount, round, release_at <= now() pago_na_hora from public.campaign_rewards;
select kind, amount, description from public.wallet_entries where description like 'Campanha%';
update public.orders set status = 'entregue', delivered_at = now() where id = '00000000-0000-0000-0000-0000000000e3';
select 'depois de 3' etapa, count(*) premios from public.campaign_rewards;
select payload->>'title' t, payload->>'body' b from public.notifications where profile_id = '00000000-0000-0000-0000-0000000000b1' and template in ('campanha','pagamento') order by created_at;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', false);
select x->'round'->>'done' done, x->'round'->>'progress' progresso, x->>'deliveries' entregas, x->'round'->'reward' premio from jsonb_array_elements(public.courier_campaigns()) x;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","admin_role":"super_admin","role":"authenticated"}', false);
select jsonb_pretty(public.admin_campaign_days((select id from public.campaigns limit 1)));
set client_min_messages = notice;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","admin_role":"super_admin","role":"authenticated"}', false);
-- Prazo para ativar às 00:00 (já passou hoje).
select (public.admin_campaign_save('{"name":"Prazo","kind":"desafio","city_id":"00000000-0000-0000-0000-0000000000c1","starts_at":"2026-01-01T00:00:00Z","budget":500,
 "config":{"metric":"ganhos","goal_amount":15,"amount":20,"opt_in":true,"repeat_days":[0,1,2,3,4,5,6],"activate_until":"00:00"},
 "banner_title":"Ganhe R$ 15 e leve R$ 20"}'::jsonb)).id \gset p_
select status from public.admin_campaign_status(:'p_id', 'ativa');
-- Sem ativação, repetindo todo dia, meta por valor ganho: os pedidos de hoje já contam.
select (public.admin_campaign_save('{"name":"Auto","kind":"desafio","city_id":"00000000-0000-0000-0000-0000000000c1","starts_at":"2026-01-01T00:00:00Z","budget":500,
 "config":{"metric":"ganhos","goal_amount":15,"amount":10,"repeat_days":[0,1,2,3,4,5,6]},
 "banner_title":"Ganhe R$ 15 hoje e leve R$ 10"}'::jsonb)).id \gset a_
select status from public.admin_campaign_status(:'a_id', 'ativa');
select public.campaigns_tick() tick;
select c.name, r.amount, r.status, r.round from public.campaign_rewards r join public.campaigns c on c.id = r.campaign_id where c.name in ('Prazo','Auto');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', false);
select x->>'name' nome, x->'round'->>'block' bloqueio, x->'round'->>'can_activate' pode, x->>'earned' ganho from jsonb_array_elements(public.courier_campaigns()) x;
do $$ begin perform public.courier_campaign_activate((select id from public.campaigns where name = 'Prazo')); raise exception 'devia falhar';
exception when others then raise notice 'prazo: %', sqlerrm; end $$;
-- Validações
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","admin_role":"super_admin","role":"authenticated"}', false);
do $$ begin perform public.admin_campaign_save('{"name":"X","kind":"desafio","banner_title":"Teste","config":{"metric":"ganhos","amount":5}}'::jsonb);
exception when others then raise notice 'validação: %', sqlerrm; end $$;
do $$ begin perform public.admin_campaign_save('{"name":"X","kind":"desafio","banner_title":"Teste","config":{"deliveries":3,"amount":5},"ui":{"cta_label":"um texto de botão longo demais aqui"}}'::jsonb);
exception when others then raise notice 'validação: %', sqlerrm; end $$;
rollback;
