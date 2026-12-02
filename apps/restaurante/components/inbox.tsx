'use client';

import type { ReactNode } from 'react';
import { InboxProvider, useAuth } from '@motofreela/auth';

/** Uma assinatura das notificações para o painel todo (sino do menu e a central). */
export function PanelInbox({ children }: { children: ReactNode }) {
  const { client, profile } = useAuth();
  return (
    <InboxProvider client={client} myId={profile?.id}>
      {children}
    </InboxProvider>
  );
}
