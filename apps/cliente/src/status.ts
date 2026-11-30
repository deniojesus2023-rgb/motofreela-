import type { OrderStatus } from '@motofreela/core';
import type { StatusTone } from '@motofreela/ui';

export const ACTIVE: OrderStatus[] = [
  'pendente',
  'buscando',
  'aceita',
  'a_caminho_retirada',
  'coletado',
  'em_transito',
  'sem_profissionais',
];

export const STATUS_CHIP: Record<OrderStatus, { label: string; tone: StatusTone }> = {
  pendente: { label: 'Pendente', tone: 'warning' },
  buscando: { label: 'Buscando', tone: 'warning' },
  aceita: { label: 'Em andamento', tone: 'warning' },
  a_caminho_retirada: { label: 'Em andamento', tone: 'warning' },
  coletado: { label: 'Em andamento', tone: 'warning' },
  em_transito: { label: 'Em andamento', tone: 'warning' },
  entregue: { label: 'Concluída', tone: 'success' },
  cancelada: { label: 'Cancelada', tone: 'error' },
  sem_profissionais: { label: 'Sem profissionais', tone: 'error' },
};
