'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@motofreela/auth';

export interface MyCompany {
  id: string;
  trade_name: string;
  cnpj: string;
  role: 'admin' | 'solicitante';
  monthly_limit: number | null;
}

interface CompanyState {
  /** null = carregando. */
  companies: MyCompany[] | null;
  current: MyCompany | null;
  select: (id: string) => void;
  reload: () => Promise<void>;
}

const Ctx = createContext<CompanyState>({
  companies: null,
  current: null,
  select: () => undefined,
  reload: async () => undefined,
});
const KEY = 'mf.empresa';

/** Empresas em que a pessoa é colaboradora e a empresa escolhida (salva no navegador). */
export function CompanyProvider({ children }: { children: ReactNode }) {
  const { client, profile } = useAuth();
  const [companies, setCompanies] = useState<MyCompany[] | null>(null);
  const [selected, setSelected] = useState<string | null>(() => {
    try {
      return typeof window === 'undefined' ? null : localStorage.getItem(KEY);
    } catch {
      return null;
    }
  });

  const reload = useCallback(async () => {
    if (!profile) return;
    const { data } = await client
      .from('company_members')
      .select('role, monthly_limit, company:companies(id, trade_name, cnpj)')
      .eq('profile_id', profile.id)
      .not('accepted_at', 'is', null);
    setCompanies(
      (
        (data ?? []) as unknown as {
          role: MyCompany['role'];
          monthly_limit: number | null;
          company: { id: string; trade_name: string; cnpj: string } | null;
        }[]
      )
        .filter((m) => m.company)
        .map((m) => ({
          id: m.company!.id,
          trade_name: m.company!.trade_name,
          cnpj: m.company!.cnpj,
          role: m.role,
          monthly_limit: m.monthly_limit,
        })),
    );
  }, [client, profile]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const select = (id: string) => {
    setSelected(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // sem armazenamento: vale só nesta aba
    }
  };

  const current = companies?.find((c) => c.id === selected) ?? companies?.[0] ?? null;
  return <Ctx.Provider value={{ companies, current, select, reload }}>{children}</Ctx.Provider>;
}

export const useCompany = () => useContext(Ctx);

/** Empresa atual (só use dentro do painel, depois da trava de acesso). */
export function useCurrentCompany(): MyCompany {
  const { current } = useCompany();
  if (!current) throw new Error('Sem empresa selecionada');
  return current;
}

export const formatCnpj = (c: string) => {
  const d = c.replace(/\D/g, '');
  return d.length === 14
    ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
    : c;
};
