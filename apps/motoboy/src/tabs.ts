import type { TabItem } from '@motofreela/ui/native';

export type MotoboyTab = 'index' | 'oportunidades' | 'agenda' | 'ganhos' | 'perfil';

/** Barra 2a do parceiro: Início, Oportunidades, Agenda, Ganhos, Perfil. */
export const MOTOBOY_TABS: TabItem<MotoboyTab>[] = [
  { key: 'index', label: 'Início', icon: 'House' },
  { key: 'oportunidades', label: 'Oportunidades', icon: 'Zap', badge: true },
  { key: 'agenda', label: 'Agenda', icon: 'CalendarDays' },
  { key: 'ganhos', label: 'Ganhos', icon: 'Wallet' },
  { key: 'perfil', label: 'Perfil', icon: 'CircleUser' },
];
