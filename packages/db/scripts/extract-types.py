"""Extrai o campo `types` da resposta JSON do gerador de tipos do Supabase (MCP) para src/types.ts."""
import json, pathlib, sys

raw = json.loads(pathlib.Path(sys.argv[1]).read_text())
header = (
    "// GERADO a partir do projeto Supabase motofreela-dev (generate_typescript_types). Não edite à mão.\n"
    "// Regenerar: pnpm --filter @motofreela/db gen:types (ver README).\n\n"
)
out = pathlib.Path(__file__).resolve().parent.parent / "src" / "types.ts"
out.write_text(header + raw["types"].strip() + "\n")
print(f"{out} atualizado")
