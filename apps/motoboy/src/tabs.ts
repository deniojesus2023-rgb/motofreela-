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
