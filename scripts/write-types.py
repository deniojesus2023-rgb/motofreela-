"""Grava packages/db/src/types.ts a partir da saída do generate_typescript_types (JSON com "types")."""
import json, sys
src = sys.argv[1]
t = json.load(open(src))['types']
hdr = ('// GERADO a partir do projeto Supabase motofreela-dev (generate_typescript_types). Não edite à mão.\n'
       '// Regenerar: pnpm --filter @motofreela/db gen:types (ver README).\n\n')
open('packages/db/src/types.ts', 'w').write(hdr + t)
