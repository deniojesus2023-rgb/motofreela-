import type { TabItem } from '@motofreela/ui/native';

export type MotoboyTab = 'index' | 'oportunidades' | 'agenda' | 'ganhos' | 'perfil';

/** Barra 52b do parceiro (pílula): Ofertas, Agenda, [Início], Ganhos, Perfil. */
export const MOTOBOY_TABS: TabItem<MotoboyTab>[] = [
  { key: 'oportunidades', label: 'Ofertas', icon: 'Zap', badge: true },
  { key: 'agenda', label: 'Agenda', icon: 'Calendar' },
  { key: 'index', label: 'Início', icon: 'House' },
  { key: 'ganhos', label: 'Ganhos', icon: 'ChartColumn' },
  { key: 'perfil', label: 'Perfil', icon: 'User' },
];
