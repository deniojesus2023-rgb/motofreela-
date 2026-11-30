'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@motofreela/auth';
import { formatBRL, toCents } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';

/** Chama uma RPC do painel e devolve dados, erro e recarregar. */
export function useRpc<T>(
  fn: string,
  args: Record<string, unknown> = {},
  opts: { refreshMs?: number } = {},
) {
  const { client } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(args);
  const load = useCallback(async () => {
    const { data: d, error: e } = await client.rpc(fn as never, JSON.parse(key) as never);
    if (e) setError(rpcMessage(e));
    else {
      setError(null);
      setData(d as T);
    }
  }, [client, fn, key]);
  useEffect(() => {
    void load();
    if (!opts.refreshMs) return;
    const t = setInterval(() => void load(), opts.refreshMs);
    return () => clearInterval(t);
  }, [load, opts.refreshMs]);
  return { data, error, reload: load };
}

export const brl = (v: number | string | null | undefined) => formatBRL(toCents(Number(v ?? 0)));
export const dt = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      }).format(new Date(iso))
    : '—';
export const day = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
export const phone = (p: string | null | undefined) => {
  const d = (p ?? '').replace(/\D/g, '').replace(/^55/, '');
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : (p ?? '—');
};
export const isoDate = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

/** Baixa um CSV (separador ;, com BOM para abrir certo no Excel). */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  pendente: 'Agendado',
  buscando: 'Buscando',
  aceita: 'Aceito',
  a_caminho_retirada: 'A caminho',
  coletado: 'Coletado',
  em_transito: 'Em trânsito',
  entregue: 'Entregue',
  cancelada: 'Cancelado',
  sem_profissionais: 'Sem profissionais',
};
