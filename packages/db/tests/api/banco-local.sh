#!/bin/bash
# Banco de TESTE local e descartável (Docker): Postgres do Supabase + PostgREST, todas as migrations e o seed.
# Nada aqui fala com produção: as notificações apontam para um endereço inexistente.
# Uso: bash packages/db/tests/api/banco-local.sh   (depois: node packages/db/tests/api/fluxos.mjs)
set -e
export PGPASSWORD=postgres
cd "$(dirname "$0")/../../supabase"
docker network create mfnet >/dev/null 2>&1 || true
docker ps -a --format "{{.Names}}" | grep -qx mfrest || docker run -d --name mfrest --network mfnet -p 55433:3000 -e PGRST_DB_URI="postgres://authenticator:postgres@mfdb:5432/postgres" -e PGRST_DB_SCHEMAS="public,graphql_public" -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="super-secret-jwt-token-with-at-least-32-characters-long" -e PGRST_DB_EXTRA_SEARCH_PATH="public,extensions" -e PGRST_DB_MAX_ROWS=1000 -e PGRST_DB_POOL=40 postgrest/postgrest:v16.6 >/dev/null
docker rm -f mfdb >/dev/null 2>&1 || true
docker run -d --name mfdb -e POSTGRES_PASSWORD=postgres -p 55432:5432 supabase/postgres:17.12.0.006 postgres -c config_file=/etc/postgresql/postgresql.conf -c max_connections=300 >/dev/null
for i in $(seq 1 90); do psql -h localhost -p 55432 -U postgres -c "select 1" >/dev/null 2>&1 && break; sleep 1; done
sleep 8; for i in $(seq 1 60); do psql -h localhost -p 55432 -U supabase_admin -d postgres -Atc "select count(*) from auth.users" >/dev/null 2>&1 && break; sleep 1; done
SU="psql -h localhost -p 55432 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q"
$SU <<'SQL' >/dev/null
alter table auth.users add column if not exists phone text unique, add column if not exists phone_confirmed_at timestamptz, add column if not exists email_confirmed_at timestamptz, add column if not exists deleted_at timestamptz, add column if not exists is_anonymous boolean default false, add column if not exists is_sso_user boolean default false, add column if not exists banned_until timestamptz,
 add column if not exists email_change_token_new text, add column if not exists email_change_token_current text, add column if not exists reauthentication_token text, add column if not exists phone_change text, add column if not exists phone_change_token text, add column if not exists email_change_confirm_status text;
alter table auth.users alter column id set default gen_random_uuid();
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim',true),''),nullif(current_setting('request.jwt.claims',true),''))::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role'))::text $$;
grant usage on schema auth to postgres, anon, authenticated, service_role;
grant execute on all functions in schema auth to postgres, anon, authenticated, service_role;
grant all on auth.users to postgres;
create table if not exists storage.buckets (id text primary key, name text unique not null, owner uuid, public boolean default false, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now(), last_accessed_at timestamptz default now());
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant usage on schema storage to postgres, anon, authenticated, service_role;
grant all on all tables in schema storage to postgres, anon, authenticated, service_role;
alter table storage.objects owner to postgres; alter table storage.buckets owner to postgres;
SQL
for f in migrations/*.sql; do psql -h localhost -p 55432 -U postgres -v ON_ERROR_STOP=1 -q -f "$f" >/tmp/mf-mig.log 2>&1 || { echo "FAIL $f"; grep -v NOTICE /tmp/mf-mig.log | head; exit 1; }; done
echo "update private.settings set value = to_jsonb('http://127.0.0.1:9/functions/v1'::text) where key = 'functions_url';" | $SU
$SU -f seed.sql 2>&1 | grep -v NOTICE | grep -i error || true
$SU -f migrations/20261203100200_food_rewards_seed.sql 2>&1 | grep -i error || true
$SU -c "create extension if not exists plpgsql_check" >/dev/null
$SU -c "alter role authenticator with password 'postgres'" >/dev/null
docker network connect mfnet mfdb 2>/dev/null || true
docker restart mfrest >/dev/null 2>&1 || true
for i in $(seq 1 30); do curl -sf localhost:55433/ >/dev/null && break; sleep 1; done
echo "banco pronto"
