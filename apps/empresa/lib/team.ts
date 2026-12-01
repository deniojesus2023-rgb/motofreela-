'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@motofreela/auth';

export interface TeamMember {
  profile_id: string;
  name: string;
  phone: string | null;
  role: 'admin' | 'solicitante';
  monthly_limit: number | null;
  spent: number;
}

export interface Team {
  members: TeamMember[];
  invites: { id: string; phone: string; monthly_limit: number | null; created_at: string }[];
}

/** Nome de cada colaborador pelo id (para mostrar quem pediu). */
export function useTeamNames(companyId: string): Record<string, string> {
  const { client } = useAuth();
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    void client.rpc('company_team', { p_company: companyId }).then(({ data }) => {
      const t = data as unknown as Team | null;
      setNames(Object.fromEntries((t?.members ?? []).map((m) => [m.profile_id, m.name])));
    });
  }, [client, companyId]);
  return names;
}
