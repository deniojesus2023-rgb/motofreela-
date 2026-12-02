import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Cartão branco sem borda sobre o fundo `#F7F7F5`, raio 20. `tone="ink"` = cartão grafite de KPI. */
export function Card({
  className,
  tone = 'surface',
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: 'surface' | 'ink' }) {
  return (
    <div
      className={cn(
        'rounded-lg p-5',
        tone === 'ink' ? 'bg-graphite text-white' : 'bg-surface text-fg',
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-base font-semibold', className)} {...props} />;
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm text-fg-secondary', className)} {...props} />;
}

/** Rótulo de seção: 13px, 600, caixa alta, 0,06em, secundário. */
export function SectionLabel({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn(
        'text-label font-semibold uppercase tracking-label text-fg-secondary',
        className,
      )}
      {...props}
    />
  );
}
