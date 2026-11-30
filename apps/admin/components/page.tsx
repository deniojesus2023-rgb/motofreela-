import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight">{title}</h1>
        {subtitle ? <p className="text-sm text-fg-secondary">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-6', wide ? 'max-w-[1400px]' : 'max-w-[1128px]')}>
      {children}
    </div>
  );
}

export function Kpi({
  label,
  value,
  sub,
  tone = 'surface',
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'surface' | 'ink' | 'lime';
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-lg p-5',
        tone === 'ink'
          ? 'bg-graphite text-white'
          : tone === 'lime'
            ? 'bg-lime text-graphite'
            : 'bg-surface text-fg',
      )}
    >
      <span className={cn('text-sm', tone === 'ink' ? 'text-white/70' : 'text-fg-secondary')}>
        {label}
      </span>
      <span className="font-display text-[28px] font-bold tracking-tight">{value}</span>
      {sub ? (
        <span className={cn('text-sm', tone === 'ink' ? 'text-white/60' : 'text-fg-secondary')}>
          {sub}
        </span>
      ) : null}
    </div>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  className?: string;
}

/** Tabela simples: cabeçalho fixo, linhas clicáveis, estado vazio. */
export function DataTable<T>({
  rows,
  columns,
  onRow,
  selected,
  rowKey,
  empty = 'Nada por aqui.',
}: {
  rows: T[] | null;
  columns: Column<T>[];
  onRow?: (row: T) => void;
  selected?: string | null;
  rowKey: (row: T) => string;
  empty?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg bg-surface">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-hairline text-label uppercase tracking-label text-fg-secondary">
            {columns.map((c) => (
              <th key={c.key} className={cn('px-4 py-3 font-semibold', c.className)}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows === null ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-fg-secondary">
                Carregando…
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-fg-secondary">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr
                key={rowKey(r)}
                onClick={onRow ? () => onRow(r) : undefined}
                className={cn(
                  'border-b border-hairline last:border-0',
                  onRow && 'cursor-pointer hover:bg-fill',
                  selected === rowKey(r) && 'bg-lime-soft',
                )}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 align-middle', c.className)}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  return message ? (
    <p className="rounded-xl bg-danger-bg px-4 py-3 text-sm text-danger-fg">{message}</p>
  ) : null;
}
