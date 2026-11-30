-- MotoFreela · documentação pendente: documento recusado, vencido ou faltando bloqueia o online.
create or replace function private.refresh_docs_pending(p_courier uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending boolean;
begin
  select exists (
    select 1 from unnest(array['cnh_frente', 'cnh_verso', 'crlv', 'selfie']::public.document_kind[]) k
    left join lateral (
      select d.status, d.expires_at from public.courier_documents d
      where d.courier_id = p_courier and d.kind = k order by d.created_at desc limit 1
    ) last on true
    where last.status is null or last.status = 'recusado'
      or (last.expires_at is not null and last.expires_at < (now() at time zone 'America/Sao_Paulo')::date)
  ) into v_pending;
  perform set_config('mf.trusted', 'on', true);
  update public.couriers set docs_pending = v_pending,
    online = case when v_pending then false else online end
  where profile_id = p_courier and status = 'aprovado' and (docs_pending is distinct from v_pending or (v_pending and online));
  return v_pending;
end $$;
revoke all on function private.refresh_docs_pending(uuid) from public, anon, authenticated;

create or replace function private.on_document_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_docs_pending(new.courier_id);
  return null;
end $$;
drop trigger if exists courier_documents_pending on public.courier_documents;
create trigger courier_documents_pending after insert or update on public.courier_documents
  for each row execute function private.on_document_change();

create or replace function public.refresh_all_docs_pending()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c uuid;
  n int := 0;
begin
  for c in select profile_id from public.couriers where status = 'aprovado' loop
    if private.refresh_docs_pending(c) then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.refresh_all_docs_pending() from public, anon, authenticated;
select cron.schedule('mf-docs-pending', '5 3 * * *', 'select public.refresh_all_docs_pending()');

-- Guarda do parceiro: não fica online com documentação pendente.
create or replace function private.guard_courier_docs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.online and not coalesce(old.online, false) and new.docs_pending then
    raise exception 'Falta um documento para ficar online. Envie em Perfil → Documentação.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists couriers_guard_docs on public.couriers;
create trigger couriers_guard_docs before update on public.couriers
  for each row execute function private.guard_courier_docs();

select public.refresh_all_docs_pending();
