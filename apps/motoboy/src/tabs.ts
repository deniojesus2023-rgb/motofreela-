import type { TabItem } from '@motofreela/ui/native';

export type MotoboyTab = 'index' | 'oportunidades' | 'agenda' | 'ganhos' | 'perfil';

/** Barra do parceiro (50a–d): Ofertas, Agenda, [Início], Ganhos, Perfil. */
export const MOTOBOY_TABS: TabItem<MotoboyTab>[] = [
  { key: 'oportunidades', label: 'Ofertas', icon: 'Tag', badge: true },
  { key: 'agenda', label: 'Agenda', icon: 'CalendarDays' },
  { key: 'index', label: 'Início', icon: 'House' },
  { key: 'ganhos', label: 'Ganhos', icon: 'ChartNoAxesColumnIncreasing' },
  { key: 'perfil', label: 'Perfil', icon: 'User' },
];
