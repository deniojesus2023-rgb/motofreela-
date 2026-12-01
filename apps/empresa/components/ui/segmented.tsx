'use client';

import { cn } from '@/lib/utils';

export interface SegmentedProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}

/** Controle segmentado (Hoje / 7 dias / 30 dias; GMV / Receita / Pedidos). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'inline-flex gap-1 rounded-sm-plus border border-hairline bg-surface p-1',
        className,
      )}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'h-9 rounded-[10px] px-3.5 text-sm font-semibold transition-colors',
              on ? 'bg-fill text-fg' : 'text-fg-tertiary hover:text-fg',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
