import type { TabItem } from '@motofreela/ui/native';

export type MotoboyTab = 'index' | 'oportunidades' | 'agenda' | 'ganhos' | 'perfil';

/** Telas das abas do parceiro (a Agenda abre pelo Perfil e pelo Início). */
export const MOTOBOY_TABS: TabItem<MotoboyTab>[] = [
  { key: 'index', label: 'Início', icon: 'House' },
  { key: 'oportunidades', label: 'Ofertas', icon: 'Tag', badge: true },
  { key: 'agenda', label: 'Agenda', icon: 'CalendarDays' },
  { key: 'ganhos', label: 'Ganhos', icon: 'ChartNoAxesColumnIncreasing' },
  { key: 'perfil', label: 'Perfil', icon: 'User' },
];

/** Barra do parceiro: Início, Ofertas, [liga/desliga], Ganhos, Perfil. */
export const MOTOBOY_BAR = MOTOBOY_TABS.filter((t) => t.key !== 'agenda');
