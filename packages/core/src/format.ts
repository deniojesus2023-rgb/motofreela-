import type { Cents } from './money';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** `1526` → `"R$ 15,26"` (espaço normal, não o NBSP do Intl, para casar com o design). */
export function formatBRL(cents: Cents): string {
  return brl.format(cents / 100).replace(/\u00a0/g, ' ');
}

/** `3.2` → `"3,2 km"` */
export function formatKm(km: number): string {
  return `${km.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

const TZ_DEFAULT = 'America/Sao_Paulo';

/** `29/11/2026 · 14:24` como no comprovante. */
export function formatDateTime(date: Date, timeZone: string = TZ_DEFAULT): string {
  const d = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(date);
  return `${d} · ${formatTime(date, timeZone)}`;
}

export function formatTime(date: Date, timeZone: string = TZ_DEFAULT): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(
    date,
  );
}

export function formatDate(date: Date, timeZone: string = TZ_DEFAULT): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(date);
}

/** "Hoje, 14:08" / "Ontem, 09:30" / "27/11, 18:00". */
export function formatRelativeDay(
  date: Date,
  now: Date = new Date(),
  timeZone: string = TZ_DEFAULT,
): string {
  const key = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(d);
  const today = key(now);
  const yesterday = key(new Date(now.getTime() - 86_400_000));
  const k = key(date);
  const time = formatTime(date, timeZone);
  if (k === today) return `Hoje, ${time}`;
  if (k === yesterday) return `Ontem, ${time}`;
  const dm = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone,
  }).format(date);
  return `${dm}, ${time}`;
}

/** Código público do pedido: `MF-20481`. */
export function formatOrderCode(n: number): string {
  return `MF-${String(n).padStart(5, '0')}`;
}

/** `31998124410` → `(31) 99812-4410` */
export function formatPhone(digits: string): string {
  const d = digits.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return digits;
}

export function formatCPF(digits: string): string {
  const d = digits.replace(/\D/g, '');
  return d.length === 11
    ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
    : digits;
}

export function formatCNPJ(digits: string): string {
  const d = digits.replace(/\D/g, '');
  return d.length === 14
    ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
    : digits;
}

/** Mascara CPF para exibição: `***.456.789-**`. */
export function maskCPF(digits: string): string {
  const d = digits.replace(/\D/g, '');
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : '***';
}
