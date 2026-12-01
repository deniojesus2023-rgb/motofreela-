import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-[7px] px-2 py-[3px] text-caption font-semibold',
  {
    variants: {
      tone: {
        success: 'bg-success-bg text-success-fg',
        warning: 'bg-warning-bg text-warning-fg',
        error: 'bg-danger-bg text-danger-fg',
        neutral: 'bg-fill text-fg',
        lime: 'bg-lime text-graphite',
        limeSoft: 'bg-lime-soft text-graphite',
        dark: 'bg-graphite text-lime',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, tone, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

/** Contador redondo da barra lateral (pendências). */
export function CountBadge({
  count,
  tone = 'warning',
}: {
  count: number;
  tone?: 'warning' | 'error' | 'neutral';
}) {
  const t = {
    warning: 'bg-warning-bg text-warning-fg',
    error: 'bg-danger-bg text-danger-fg',
    neutral: 'bg-fill text-fg',
  }[tone];
  return (
    <span
      aria-label={`${count} pendentes`}
      className={cn('grid size-5 place-items-center rounded-full text-caption font-semibold', t)}
    >
      {count}
    </span>
  );
}
