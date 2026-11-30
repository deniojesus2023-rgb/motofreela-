import { formatBRL, toCents } from '@motofreela/core';

export const brl = (v: number | string | null | undefined) => formatBRL(toCents(Number(v ?? 0)));
export const initials = (n?: string | null) =>
  (n ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
export const firstName = (n?: string | null) => (n ?? '').trim().split(/\s+/)[0] ?? '';

/** Data local (São Paulo) em YYYY-MM-DD, deslocada em dias. */
export function isoDay(offset = 0): string {
  const now = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

/** "qui, 3 dez" a partir de YYYY-MM-DD. */
export function dayLabel(
  iso: string,
  opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { ...opts, timeZone: 'UTC' })
    .format(new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)))
    .replace(/\./g, '');
}

export const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
