'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@motofreela/auth';
import { Store } from 'lucide-react';
import { useRestaurant } from '@/lib/restaurant';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';

/**
 * Libera o painel só para quem faz parte de uma loja.
 * A segurança real está no banco (RLS por loja); esta trava cuida da navegação.
 */
export function RestaurantGate({ children }: { children: ReactNode }) {
  const { client, status, profile } = useAuth();
  const { restaurants } = useRestaurant();
  const router = useRouter();

  useEffect(() => {
    if (status === 'deslogado') router.replace('/login');
  }, [status, router]);

  if (status !== 'logado' || !profile || restaurants === null) {
    return (
      <div className="flex max-w-[1128px] flex-col gap-4" aria-busy>
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (restaurants.length === 0) {
    return (
      <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-4 rounded-2xl bg-surface p-8 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-lime">
          <Store className="size-7" strokeWidth={1.6} />
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Sua conta ainda não está ligada a uma loja
        </h1>
        <p className="text-sm text-fg-secondary">
          O cadastro de restaurantes é feito pela equipe MotoFreela. Peça para te convidarem pelo
          número de celular desta conta e entre de novo.
        </p>
        <Button
          variant="secondary"
          onClick={() => void client.auth.signOut().then(() => router.replace('/login'))}
        >
          Sair
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
