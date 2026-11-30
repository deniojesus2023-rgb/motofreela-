-- MotoFreela · 0006 · Custom Access Token Hook
-- Coloca `user_role` e `admin_role` no JWT. As policies de admin leem esses claims.
-- Habilitado em Authentication → Hooks (ou via config `hook_custom_access_token_*`).

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims jsonb := event -> 'claims';
  p record;
begin
  select role, admin_role, deleted_at into p from public.profiles where id = (event ->> 'user_id')::uuid;
  if p.role is not null and p.deleted_at is null then
    claims := jsonb_set(claims, '{user_role}', to_jsonb(p.role::text));
    if p.role = 'admin' and p.admin_role is not null then
      claims := jsonb_set(claims, '{admin_role}', to_jsonb(p.admin_role::text));
    else
      claims := claims - 'admin_role';
    end if;
  else
    claims := claims - 'user_role' - 'admin_role';
  end if;
  return jsonb_set(event, '{claims}', claims);
end $$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;

grant select (id, role, admin_role, deleted_at) on table public.profiles to supabase_auth_admin;
create policy profiles_auth_hook on public.profiles for select to supabase_auth_admin using (true);
