import type { TabItem } from '@motofreela/ui/native';

export type ClienteTab = 'index' | 'food' | 'atividade' | 'mensagens' | 'perfil';

/** Barra 2a do cliente: Início, Food, Atividade, Mensagens, Perfil. */
export const CLIENTE_TABS: TabItem<ClienteTab>[] = [
  { key: 'index', label: 'Início', icon: 'House' },
  { key: 'food', label: 'Food', icon: 'UtensilsCrossed' },
  { key: 'atividade', label: 'Atividade', icon: 'ClipboardList' },
  { key: 'mensagens', label: 'Mensagens', icon: 'MessageCircle', badge: true },
  { key: 'perfil', label: 'Perfil', icon: 'CircleUser' },
];
