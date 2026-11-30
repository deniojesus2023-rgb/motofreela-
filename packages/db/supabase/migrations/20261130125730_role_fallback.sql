-- MotoFreela · 0011 · papel do usuário: claim do JWT com fallback no banco
-- Se o Custom Access Token Hook estiver desligado (ou o token for antigo), as policies
-- leem o papel direto de profiles. security definer evita recursão com a RLS de profiles.

create or replace function private.jwt_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    nullif(auth.jwt() ->> 'user_role', ''),
    (select p.role::text from public.profiles p where p.id = auth.uid() and p.deleted_at is null),
    ''
  );
$$;

create or replace function private.admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.jwt_role() <> 'admin' then null else coalesce(
    nullif(auth.jwt() ->> 'admin_role', ''),
    (select p.admin_role::text from public.profiles p where p.id = auth.uid())
  ) end;
$$;

create or replace function private.has_admin_role(variadic roles public.admin_role[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_admin() and (
    private.admin_role() = 'super_admin' or private.admin_role() = any (roles::text[])
  );
$$;

revoke all on function private.admin_role() from public;
grant execute on function private.jwt_role() to anon, authenticated, service_role;
grant execute on function private.admin_role() to authenticated, service_role;
grant execute on function private.has_admin_role(public.admin_role[]) to authenticated, service_role;
