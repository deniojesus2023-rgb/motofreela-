-- MotoFreela · 0008 · permissões do schema private
-- Encontrado pelos testes de RLS: a policy de `cities` (para anon) chama private.is_admin(),
-- mas anon não tinha USAGE no schema. Aproveita para fechar o EXECUTE padrão (PUBLIC) de
-- todas as funções privadas e liberar só o que as policies precisam.

grant usage on schema private to anon;
revoke execute on all functions in schema private from public;
alter default privileges in schema private revoke execute on functions from public;

-- Usadas em policies de visitantes.
grant execute on function private.jwt_role() to anon, authenticated;
grant execute on function private.is_admin() to anon, authenticated;

-- Backend (Edge Functions com service role) pode usar todas.
grant execute on all functions in schema private to service_role;
