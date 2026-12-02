import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
  icon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, label, error, helper, icon, id, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error || helper ? `${inputId}-desc` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label htmlFor={inputId} className="text-label font-semibold text-fg-secondary">
          {label}
        </label>
      ) : null}
      <div
        className={cn(
          'flex h-11 items-center gap-2.5 rounded-sm-plus border bg-surface px-3.5 focus-within:border-fg',
          error ? 'border-danger' : 'border-input-border',
          className,
        )}
      >
        {icon ? (
          <span className="text-fg-secondary [&_svg]:size-[18px] [&_svg]:stroke-[1.6]">{icon}</span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          className="h-full w-full bg-transparent text-sm text-fg outline-none"
          {...props}
        />
      </div>
      {error || helper ? (
        <p
          id={describedBy}
          className={cn('text-caption', error ? 'text-danger' : 'text-fg-secondary')}
        >
          {error ?? helper}
        </p>
      ) : null}
    </div>
  );
});
