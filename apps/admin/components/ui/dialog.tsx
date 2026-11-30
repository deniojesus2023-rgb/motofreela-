'use client';

import type { ReactNode } from 'react';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BaseProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}

const overlay = 'fixed inset-0 z-40 bg-graphite/45 data-[state=open]:animate-in';

/** Modal centralizado (confirmações, recusa de documento com motivo). */
export function Dialog({ open, onOpenChange, title, description, children, footer }: BaseProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={overlay} />
        <D.Content className="fixed left-1/2 top-1/2 z-50 flex w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-2xl bg-surface p-6 text-fg">
          <D.Title className="font-display text-xl font-bold tracking-tight">{title}</D.Title>
          {description ? (
            <D.Description className="text-base text-fg-tertiary">{description}</D.Description>
          ) : null}
          {children}
          {footer ? <div className="mt-2 flex justify-end gap-2">{footer}</div> : null}
          <D.Close
            aria-label="Fechar"
            className="absolute right-4 top-4 grid size-9 place-items-center rounded-xl text-fg-secondary hover:bg-fill"
          >
            <X className="size-[18px]" strokeWidth={1.6} />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Painel lateral (detalhe de pedido, visualizador de documento). */
export function Sheet({ open, onOpenChange, title, description, children, footer }: BaseProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={overlay} />
        <D.Content
          className={cn(
            'fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col gap-4 bg-surface p-6 text-fg',
          )}
        >
          <D.Title className="font-display text-xl font-bold tracking-tight">{title}</D.Title>
          {description ? (
            <D.Description className="text-base text-fg-tertiary">{description}</D.Description>
          ) : null}
          <div className="flex-1 overflow-y-auto">{children}</div>
          {footer ? <div className="flex gap-2">{footer}</div> : null}
          <D.Close
            aria-label="Fechar"
            className="absolute right-4 top-4 grid size-9 place-items-center rounded-xl text-fg-secondary hover:bg-fill"
          >
            <X className="size-[18px]" strokeWidth={1.6} />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
