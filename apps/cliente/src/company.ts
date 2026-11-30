import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@motofreela/auth';

export interface MyCompany {
  id: string;
  trade_name: string;
  role: 'admin' | 'solicitante';
  monthly_limit: number | null;
}

/** Modo do app: pessoal (null) ou o id da empresa. Fica salvo no aparelho. */
let mode: string | null = null;
const listeners = new Set<() => void>();
const KEY = 'mf.mode';
void AsyncStorage.getItem(KEY)
  .then((v) => {
    mode = v || null;
    listeners.forEach((l) => l());
  })
  .catch(() => undefined);

export const modeStore = {
  get: () => mode,
  set(v: string | null) {
    mode = v;
    void AsyncStorage.setItem(KEY, v ?? '').catch(() => undefined);
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** Empresas em que a pessoa é colaboradora e o modo atual (validado contra a lista). */
export function useCompanyMode() {
  const { client, profile } = useAuth();
  const stored = useSyncExternalStore(modeStore.subscribe, modeStore.get, modeStore.get);
  const [companies, setCompanies] = useState<MyCompany[] | null>(null);
  const reload = useCallback(async () => {
    if (!profile) return;
    const { data } = await client
      .from('company_members')
      .select('role, monthly_limit, company:companies(id, trade_name)')
      .eq('profile_id', profile.id)
      .not('accepted_at', 'is', null);
    setCompanies(
      (
        (data ?? []) as unknown as {
          role: MyCompany['role'];
          monthly_limit: number | null;
          company: { id: string; trade_name: string } | null;
        }[]
      )
        .filter((m) => m.company)
        .map((m) => ({
          id: m.company!.id,
          trade_name: m.company!.trade_name,
          role: m.role,
          monthly_limit: m.monthly_limit,
        })),
    );
  }, [client, profile]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const company = companies?.find((c) => c.id === stored) ?? null;
  return {
    companies: companies ?? [],
    company,
    setMode: modeStore.set,
    reload,
    loaded: companies !== null,
  };
}
