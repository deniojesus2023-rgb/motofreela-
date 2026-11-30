import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';

const header =
  '// GERADO a partir do projeto Supabase motofreela-dev (generate_typescript_types). Não edite à mão.\n' +
  '// Regenerar: pnpm --filter @motofreela/db gen:types (ver README).\n\n';
const body = readFileSync('src/types.ts.tmp', 'utf8');
writeFileSync('src/types.ts', header + body);
unlinkSync('src/types.ts.tmp');
