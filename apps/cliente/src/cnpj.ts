/** Consulta pública de CNPJ na BrasilAPI (sem chave). */
export interface CnpjInfo {
  legalName: string;
  tradeName: string;
  address: string;
}

export async function lookupCnpj(cnpj: string): Promise<CnpjInfo | null> {
  const d = cnpj.replace(/\D/g, '');
  if (d.length !== 14) return null;
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${d}`);
    if (!res.ok) return null;
    const j = (await res.json()) as Record<string, string | null>;
    const street = [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' ');
    const title = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
    return {
      legalName: title(j.razao_social ?? ''),
      tradeName: title(j.nome_fantasia || j.razao_social || ''),
      address: street ? `${title(street)}, ${j.numero || 's/n'} — ${title(j.bairro ?? '')}` : '',
    };
  } catch {
    return null;
  }
}

/** "R. Coronel Bento, 88 — Centro" → partes. */
export function splitAddress(text: string): { street: string; number: string; district: string } {
  const m = /^(.*?),\s*([^—–-]+?)\s*[—–-]\s*(.+)$/.exec(text.trim());
  if (m) return { street: m[1]!.trim(), number: m[2]!.trim(), district: m[3]!.trim() };
  return { street: text.trim(), number: 's/n', district: 'Centro' };
}
