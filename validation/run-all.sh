#!/usr/bin/env bash
# Roda toda a validação do piloto num Postgres LOCAL isolado (ver README.md).
set -uo pipefail
cd "$(dirname "$0")"
[ -d node_modules/pg ] || npm install --no-audit --no-fund --silent
mkdir -p evidence
status=0
run() { ./db/setup.sh >/dev/null 2>&1 || { echo "setup falhou"; exit 2; }; echo "── $*"; "$@" || status=1; }
run node scenarios/02-pedido-completo.mjs
run node scenarios/04-reenvio-concorrencia.mjs
run node scenarios/04b-taxa-duplicidade.mjs
run node scenarios/05-06-falhas-isolamento.mjs
run node scenarios/07-campanhas.mjs
run node scenarios/08-campanhas-premios.mjs
run node scenarios/09-campanhas-bonus.mjs
run node scenarios/10-tempo-online.mjs
run node scenarios/11-meta-diaria.mjs
for N in ${PICOS:-10 25 50}; do ORDERS=$N WINDOW_S=${WINDOW_S:-90} run node scenarios/03-pico.mjs; done
exit $status
