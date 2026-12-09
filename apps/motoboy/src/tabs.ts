import { useSyncExternalStore } from 'react';
import type { TabItem } from '@motofreela/ui/native';

export type MotoboyTab = 'index' | 'oportunidades' | 'agenda' | 'ganhos' | 'perfil';

/** Abas do parceiro, na ordem da barra inferior (modelo A). */
export const MOTOBOY_TABS: TabItem<MotoboyTab>[] = [
  { key: 'index', label: 'Início', icon: 'House' },
  { key: 'oportunidades', label: 'Ofertas', icon: 'Zap', badge: true },
  { key: 'agenda', label: 'Agenda', icon: 'Calendar' },
  { key: 'ganhos', label: 'Ganhos', icon: 'ChartColumn' },
  { key: 'perfil', label: 'Perfil', icon: 'User' },
];

/** O Início em mapa cheio esconde a barra de abas (o menu do topo leva às outras telas). */
let barHidden = false;
const barSubs = new Set<() => void>();
export function setTabBarHidden(v: boolean) {
  if (barHidden === v) return;
  barHidden = v;
  barSubs.forEach((f) => f());
}
export function useTabBarHidden() {
  return useSyncExternalStore(
    (f) => {
      barSubs.add(f);
      return () => barSubs.delete(f);
    },
    () => barHidden,
    () => barHidden,
  );
}
