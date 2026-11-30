'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@motofreela/auth';
import { Skeleton } from '@/components/ui/feedback';

/**
 * Libera o painel só para quem é admin E concluiu o segundo fator (TOTP, nível aal2).
 * A segurança real está no banco (RLS por papel); esta trava cuida da navegação.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const { client, status, profile } = useAuth();
  const router = useRouter();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (status === 'carregando') return;
    if (status === 'deslogado') {
      router.replace('/login');
      return;
    }
    if (!profile) return;
    if (profile.role !== 'admin') {
      void client.auth.signOut().then(() => router.replace('/login?erro=restrito'));
      return;
    }
    client.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (data?.currentLevel === 'aal2') setOk(true);
      else router.replace('/login');
    });
  }, [client, status, profile, router]);

  if (!ok) {
    return (
      <div className="flex max-w-[1128px] flex-col gap-4" aria-busy>
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }
  return <>{children}</>;
}
