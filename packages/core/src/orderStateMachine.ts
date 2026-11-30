export const ORDER_STATUSES = [
  'pendente',
  'buscando',
  'aceita',
  'a_caminho_retirada',
  'coletado',
  'em_transito',
  'entregue',
  'cancelada',
  'sem_profissionais',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Actor = 'cliente' | 'motoboy' | 'admin' | 'sistema';

export const TERMINAL_STATUSES: readonly OrderStatus[] = ['entregue', 'cancelada'];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pendente: 'Pendente',
  buscando: 'Buscando motoboy',
  aceita: 'Pedido aceito',
  a_caminho_retirada: 'A caminho da retirada',
  coletado: 'Objeto coletado',
  em_transito: 'Em trânsito',
  entregue: 'Entrega concluída',
  cancelada: 'Cancelada',
  sem_profissionais: 'Sem profissionais',
};

interface Transition {
  to: OrderStatus;
  actors: readonly Actor[];
  /** Exige motivo (cancelamentos). */
  requiresReason?: boolean;
}

const CANCEL: Transition = {
  to: 'cancelada',
  actors: ['cliente', 'motoboy', 'admin'],
  requiresReason: true,
};

const TRANSITIONS: Record<OrderStatus, readonly Transition[]> = {
  pendente: [
    { to: 'buscando', actors: ['sistema'] },
    { ...CANCEL, actors: ['cliente', 'admin'] },
  ],
  buscando: [
    { to: 'aceita', actors: ['motoboy', 'sistema'] },
    { to: 'sem_profissionais', actors: ['sistema'] },
    { ...CANCEL, actors: ['cliente', 'admin'] },
  ],
  sem_profissionais: [
    // Tentar de novo / aumentar valor / agendar voltam para a busca.
    { to: 'buscando', actors: ['cliente', 'sistema', 'admin'] },
    { ...CANCEL, actors: ['cliente', 'admin', 'sistema'] },
  ],
  aceita: [{ to: 'a_caminho_retirada', actors: ['motoboy'] }, CANCEL],
  a_caminho_retirada: [{ to: 'coletado', actors: ['motoboy'] }, CANCEL],
  coletado: [
    { to: 'em_transito', actors: ['motoboy'] },
    { ...CANCEL, actors: ['motoboy', 'admin'] },
  ],
  // `entregue` só depois do código de segurança validado (ver `canComplete`).
  em_transito: [
    { to: 'entregue', actors: ['motoboy', 'admin'] },
    { ...CANCEL, actors: ['motoboy', 'admin'] },
  ],
  entregue: [],
  cancelada: [],
};

export class InvalidTransitionError extends Error {
  constructor(
    public readonly from: OrderStatus,
    public readonly to: OrderStatus,
    public readonly actor: Actor,
    reason: string,
  ) {
    super(`Transição inválida ${from} → ${to} por ${actor}: ${reason}`);
    this.name = 'InvalidTransitionError';
  }
}

export function nextStatuses(from: OrderStatus, actor?: Actor): OrderStatus[] {
  return TRANSITIONS[from].filter((t) => !actor || t.actors.includes(actor)).map((t) => t.to);
}

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  return TRANSITIONS[from].some((t) => t.to === to && t.actors.includes(actor));
}

export interface TransitionInput {
  from: OrderStatus;
  to: OrderStatus;
  actor: Actor;
  reason?: string;
  /** Para `em_transito → entregue` pelo motoboy: o código já foi validado. */
  securityCodeVerified?: boolean;
}

/** Valida a transição e lança `InvalidTransitionError` se não for permitida. */
export function assertTransition({
  from,
  to,
  actor,
  reason,
  securityCodeVerified,
}: TransitionInput): void {
  const t = TRANSITIONS[from].find((x) => x.to === to);
  if (!t) throw new InvalidTransitionError(from, to, actor, 'não existe');
  if (!t.actors.includes(actor))
    throw new InvalidTransitionError(from, to, actor, 'ator sem permissão');
  if (t.requiresReason && !reason?.trim())
    throw new InvalidTransitionError(from, to, actor, 'motivo obrigatório');
  if (to === 'entregue' && actor === 'motoboy' && !securityCodeVerified)
    throw new InvalidTransitionError(from, to, actor, 'código de segurança não validado');
}

/** Etapas mostradas na barra de progresso do acompanhamento. */
export const TRACKING_STEPS: readonly OrderStatus[] = [
  'aceita',
  'a_caminho_retirada',
  'coletado',
  'em_transito',
  'entregue',
];

export function trackingProgress(status: OrderStatus): number {
  const i = TRACKING_STEPS.indexOf(status);
  return i < 0 ? 0 : (i + 1) / TRACKING_STEPS.length;
}

/** Ofertas: 30s para entrega e 10 min para turno. */
export const OFFER_TTL_SECONDS = { entrega: 30, turno: 600 } as const;
/** Depois de N ofertas expiradas o pedido vai para `sem_profissionais`. */
export const MAX_EXPIRED_OFFERS = 5;
/** Tentativas do código de segurança antes de acionar o suporte. */
export const MAX_SECURITY_CODE_ATTEMPTS = 5;
