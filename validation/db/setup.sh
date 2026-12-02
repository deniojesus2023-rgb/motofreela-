#!/usr/bin/env bash
# Sobe um Postgres 16 LOCAL e descartável (porta 54329) com as migrations do projeto.
# Não usa nenhuma credencial nem toca o Supabase de produção.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
DATA="${MF_PGDATA:-/tmp/mf-validation-pg}"
PORT="${MF_PGPORT:-54329}"
BIN=/usr/lib/postgresql/16/bin
RUN="sudo -u postgres"
$RUN $BIN/pg_ctl -D "$DATA" -m immediate stop >/dev/null 2>&1 || true
rm -rf "$DATA"; mkdir -p "$DATA"; chown postgres "$DATA"
$RUN $BIN/initdb -D "$DATA" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN $BIN/pg_ctl -D "$DATA" -o "-p $PORT -k /tmp -c max_connections=300 -c timezone=UTC -c wal_level=logical" -l "$DATA/log" start >/dev/null
export PGHOST=/tmp PGPORT=$PORT PGUSER=postgres
psql -q -v ON_ERROR_STOP=1 -d postgres -c "create database mf" >/dev/null
psql -q -v ON_ERROR_STOP=1 -d mf -f "$HERE/bootstrap.sql" >/dev/null
for f in "$ROOT"/packages/db/supabase/migrations/*.sql; do
  # pg_cron/pg_net não existem aqui: os schemas simulados já estão criados.
  sed -E '/create extension if not exists (pg_cron|pg_net)/d' "$f" \
    | psql -q -v ON_ERROR_STOP=1 -d mf -f - >/dev/null 2>"$DATA/err.txt" \
    || { echo "FALHOU: $(basename "$f")"; cat "$DATA/err.txt"; exit 1; }
done
# Do seed do projeto só a cidade e a tabela de preços (o resto do seed não roda num banco novo; ver RESULTADOS).
{ sed -n '1,9p' "$ROOT/packages/db/supabase/seed.sql"; echo 'commit;'; } | psql -q -v ON_ERROR_STOP=1 -d mf -f - >/dev/null
psql -q -v ON_ERROR_STOP=1 -d mf -f "$HERE/fixtures.sql" >/dev/null 2>"$DATA/err.txt" || { echo "FALHOU: fixtures.sql"; cat "$DATA/err.txt"; exit 1; }
echo "OK: $(ls "$ROOT"/packages/db/supabase/migrations/*.sql | wc -l) migrations em postgres://localhost:$PORT/mf"
