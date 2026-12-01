'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@motofreela/auth';
import { Building2 } from 'lucide-react';
import { useCompany } from '@/lib/company';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';

const APP_CLIENTE = 'https://motofreela-cliente.deniojesus2023.workers.dev';

/**
 * Libera o painel só para quem faz parte de uma empresa.
 * A segurança real está no banco (RLS por empresa); esta trava cuida da navegação.
 */
export function CompanyGate({ children }: { children: ReactNode }) {
  const { client, status, profile } = useAuth();
  const { companies } = useCompany();
  const router = useRouter();

  useEffect(() => {
    if (status === 'deslogado') router.replace('/login');
  }, [status, router]);

  if (status !== 'logado' || !profile || companies === null) {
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

  if (companies.length === 0) {
    return (
      <div className="mx-auto mt-16 flex max-w-md flex-col items-center gap-4 rounded-2xl bg-surface p-8 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-lime">
          <Building2 className="size-7" strokeWidth={1.6} />
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Sua conta não está ligada a uma empresa
        </h1>
        <p className="text-sm text-fg-secondary">
          Para usar o painel, cadastre sua empresa no app MotoFreela (Criar conta → Empresa) ou peça
          para o responsável te convidar pelo seu número de celular.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild>
            <a href={APP_CLIENTE}>Abrir o app MotoFreela</a>
          </Button>
          <Button
            variant="secondary"
            onClick={() => void client.auth.signOut().then(() => router.replace('/login'))}
          >
            Sair
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
