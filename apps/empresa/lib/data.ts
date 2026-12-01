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

/** "2026-12" → início e fim do mês no horário de Brasília (ISO). */
export function monthRange(ym: string): { from: string; to: string } {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { from: `${ym}-01T00:00:00-03:00`, to: `${next}-01T00:00:00-03:00` };
}
export const currentMonth = () => isoDate().slice(0, 7);
/** Últimos N meses, do atual para trás ("2026-12", "2026-11"…). */
export function lastMonths(n: number): string[] {
  const [y, m] = currentMonth().split('-').map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}
export const monthLabel = (ym: string) => {
  const s = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${ym}-15T12:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const ORDER_TONE: Record<string, 'success' | 'warning' | 'error' | 'neutral' | 'limeSoft'> =
  {
    pendente: 'neutral',
    buscando: 'warning',
    aceita: 'limeSoft',
    a_caminho_retirada: 'limeSoft',
    coletado: 'limeSoft',
    em_transito: 'limeSoft',
    entregue: 'success',
    cancelada: 'error',
    sem_profissionais: 'error',
  };
