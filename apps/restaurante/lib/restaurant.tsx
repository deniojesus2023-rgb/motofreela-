'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@motofreela/auth';

export type MemberRole = 'dono' | 'gerente' | 'atendente';

export interface MyRestaurant {
  id: string;
  slug: string;
  name: string;
  status: 'rascunho' | 'ativo' | 'pausado' | 'bloqueado';
  is_open: boolean;
  logo_path: string | null;
  is_demo: boolean;
  role: MemberRole;
}

interface RestaurantState {
  /** null = carregando. */
  restaurants: MyRestaurant[] | null;
  current: MyRestaurant | null;
  select: (id: string) => void;
  reload: () => Promise<void>;
}

const Ctx = createContext<RestaurantState>({
  restaurants: null,
  current: null,
  select: () => undefined,
  reload: async () => undefined,
});
const KEY = 'mf.restaurante';

/** Lojas em que a pessoa trabalha (aceita convites pendentes ao entrar) e a loja escolhida. */
export function RestaurantProvider({ children }: { children: ReactNode }) {
  const { client, profile } = useAuth();
  const [restaurants, setRestaurants] = useState<MyRestaurant[] | null>(null);
  const [selected, setSelected] = useState<string | null>(() => {
    try {
      return typeof window === 'undefined' ? null : localStorage.getItem(KEY);
    } catch {
      return null;
    }
  });

  const reload = useCallback(async () => {
    if (!profile) return;
    await client.rpc('claim_restaurant_invites');
    const { data } = await client.rpc('my_restaurants');
    setRestaurants((data as unknown as MyRestaurant[]) ?? []);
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

  const current = restaurants?.find((r) => r.id === selected) ?? restaurants?.[0] ?? null;
  return <Ctx.Provider value={{ restaurants, current, select, reload }}>{children}</Ctx.Provider>;
}

export const useRestaurant = () => useContext(Ctx);

/** Loja atual (só dentro do painel, depois da trava de acesso). */
export function useCurrentRestaurant(): MyRestaurant {
  const { current } = useRestaurant();
  if (!current) throw new Error('Sem loja selecionada');
  return current;
}

/** Dono e gerente editam cardápio e perfil; atendente só abre/fecha e marca esgotado. */
export const canEdit = (r: Pick<MyRestaurant, 'role'>) => r.role === 'dono' || r.role === 'gerente';

export const ROLE_LABEL: Record<MemberRole, string> = {
  dono: 'Dono',
  gerente: 'Gerente',
  atendente: 'Atendente',
};

/** Link público do cardápio (servido pelo app do cliente). */
export const APP_CLIENTE = 'https://motofreela-cliente.deniojesus2023.workers.dev';
export const menuUrl = (slug: string) => `${APP_CLIENTE}/food/${slug}`;
