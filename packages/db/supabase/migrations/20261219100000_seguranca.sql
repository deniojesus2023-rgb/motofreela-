-- Correções do teste de invasão e fraude (dez/2026).

-- 1) Conversa: quem participa só marca como lida. Antes dava para reescrever o texto
--    da mensagem que a outra pessoa mandou (a regra de UPDATE servia só para read_at).
revoke update on public.messages from authenticated, anon;
grant update (read_at) on public.messages to authenticated;

-- 2) Empresa: o gestor só muda nome fantasia, limite mensal e endereço principal.
--    CNPJ, razão social e período grátis (base da comissão do motoboy que indicou) ficam com a MotoFreela.
--    O cadastro é feito pela função create_company (valida CNPJ e indicação), não por insert direto.
revoke insert, update on public.companies from authenticated, anon;
grant update (trade_name, monthly_limit_default, main_address_id) on public.companies to authenticated;

-- 3) Documentos do motoboy: ele envia e vê os próprios arquivos, mas não troca nem apaga
--    depois de enviados (senão trocaria a foto da CNH depois de aprovada).
drop policy if exists documentos_owner_rw on storage.objects;
drop policy if exists documentos_owner_insert on storage.objects;
drop policy if exists documentos_owner_read on storage.objects;
create policy documentos_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy documentos_owner_read on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4) Limites contra abuso: pedidos em massa chamam motoboys à toa; chamados em massa lotam o suporte.
create or replace function private.guard_order_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_system() or private.trusted() or private.is_admin()
     or new.company_id is not null or new.food_order_id is not null
     or new.parent_order_id is not null or new.recurrence_rule is not null then
    return new;
  end if;
  if (select count(*) from public.orders o
      where o.customer_id = new.customer_id and o.company_id is null and o.food_order_id is null
        and o.status not in ('entregue', 'cancelada', 'sem_profissionais')) >= 10 then
    raise exception 'Você já tem 10 entregas em andamento. Aguarde alguma terminar.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.orders o
      where o.customer_id = new.customer_id and o.company_id is null and o.food_order_id is null
        and o.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Muitos pedidos em pouco tempo. Tente de novo mais tarde.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.guard_order_flood() from public, anon, authenticated;
drop trigger if exists orders_guard_flood on public.orders;
create trigger orders_guard_flood before insert on public.orders
  for each row execute function private.guard_order_flood();

create or replace function private.guard_ticket_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_system() or private.is_admin() or new.category = 'codigo_seguranca' then
    return new;
  end if;
  if (select count(*) from public.support_tickets t
      where t.opener_id = new.opener_id and t.status <> 'resolvido' and t.category <> 'codigo_seguranca') >= 5 then
    raise exception 'Você já tem 5 chamados abertos. Responda os que estão em andamento.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.guard_ticket_flood() from public, anon, authenticated;
drop trigger if exists support_tickets_guard_flood on public.support_tickets;
create trigger support_tickets_guard_flood before insert on public.support_tickets
  for each row execute function private.guard_ticket_flood();

-- 5) Login por SMS sem provedor ligado: o código só aparece na tela para telefones de teste.
--    Antes, sem SMS_LIVE, qualquer pessoa digitava o número de outra e recebia o código na resposta
--    (entrava na conta de qualquer cliente, motoboy ou loja). Os números ficam em private.settings
--    (fora do repositório) e só a função de login (service role) consulta.
insert into private.settings (key, value) values ('otp_test_phones', '[]'::jsonb) on conflict (key) do nothing;

create or replace function public.otp_test_phone(p_phone text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value ? p_phone from private.settings where key = 'otp_test_phones'), false);
$$;
revoke all on function public.otp_test_phone(text) from public, anon, authenticated;
