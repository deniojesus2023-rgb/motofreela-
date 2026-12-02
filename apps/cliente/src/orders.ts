import { useSyncExternalStore } from 'react';
import {
  estimateRouteKm,
  quoteExpress,
  type DeliveryCategory,
  type PackageSize,
  type PaymentMethod,
} from '@motofreela/core';
import type { MotoFreelaClient } from '@motofreela/db';
export {
  CATEGORY_LABEL,
  fetchOrder,
  formatPoint,
  ORDER_SELECT,
  PAYMENT_LABEL,
  SIZE_LABEL,
  type OrderRow,
} from '@motofreela/db';

/** Ponto do pedido: endereço salvo (address_id) ou escolhido na busca. */
export interface Point {
  address_id?: string | null;
  label?: string | null;
  street: string;
  number?: string | null;
  district: string;
  lat: number;
  lng: number;
}

export interface DirectPro {
  courierId: string;
  slug: string;
  name: string;
  rating: number | null;
  photo: string | null;
}

// ─── Rascunho do pedido (compartilhado entre as telas da solicitação) ───────

export interface OrderDraft {
  pickup: Point | null;
  dropoff: Point | null;
  category: DeliveryCategory;
  size: PackageSize;
  notes: string;
  recipientSelf: boolean;
  recipientName: string;
  recipientPhone: string;
  payment: PaymentMethod;
  /** Pedido em nome da empresa (pagamento faturado e endereços dela). */
  companyId: string | null;
  companyName: string | null;
  when: 'agora' | 'agendar' | 'repetir';
  /** Contratação pelo perfil: o pedido vai só para este profissional (0% de comissão). */
  direct: DirectPro | null;
  /** YYYY-MM-DD e hora cheia (horário de Brasília). */
  scheduledDay: string | null;
  scheduledHour: number;
  repeatDays: string[];
}

const initial = (): OrderDraft => ({
  pickup: null,
  dropoff: null,
  category: 'documentos',
  size: 'M',
  notes: '',
  recipientSelf: false,
  recipientName: '',
  recipientPhone: '',
  payment: 'pix',
  companyId: null,
  companyName: null,
  when: 'agora',
  direct: null,
  scheduledDay: null,
  scheduledHour: 9,
  repeatDays: ['MO', 'WE', 'FR'],
});

/** Data/hora local de Brasília → ISO com fuso. */
export const scheduledIso = (day: string, hour: number) =>
  `${day}T${String(hour).padStart(2, '0')}:00:00-03:00`;
export const WEEKDAYS: [string, string][] = [
  ['MO', 'Seg'],
  ['TU', 'Ter'],
  ['WE', 'Qua'],
  ['TH', 'Qui'],
  ['FR', 'Sex'],
  ['SA', 'Sáb'],
  ['SU', 'Dom'],
];
export const rruleLabel = (r: string) => {
  const days = /BYDAY=([A-Z,]+)/.exec(r)?.[1]?.split(',') ?? [];
  if (r.startsWith('FREQ=DAILY') || days.length === 7) return 'Todos os dias';
  return WEEKDAYS.filter(([k]) => days.includes(k))
    .map(([, l]) => l)
    .join(', ');
};

let draft = initial();
const listeners = new Set<() => void>();

export const draftStore = {
  get: () => draft,
  set(patch: Partial<OrderDraft>) {
    draft = { ...draft, ...patch };
    listeners.forEach((l) => l());
  },
  reset(patch: Partial<OrderDraft> = {}) {
    draft = { ...initial(), ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useDraft(): OrderDraft {
  return useSyncExternalStore(draftStore.subscribe, draftStore.get, draftStore.get);
}

export interface CourierInfo {
  name: string;
  phone: string | null;
  avatar: string | null;
  rating: number;
  deliveries: number;
  lat: number | null;
  lng: number | null;
  vehicle: string | null;
  plate: string | null;
}

export async function fetchCourier(
  client: MotoFreelaClient,
  courierId: string,
): Promise<CourierInfo | null> {
  const [p, c, v] = await Promise.all([
    client
      .from('profiles')
      .select('full_name, phone, avatar_url')
      .eq('id', courierId)
      .maybeSingle(),
    client
      .from('couriers')
      .select('rating_avg, deliveries_count, last_lat, last_lng')
      .eq('profile_id', courierId)
      .maybeSingle(),
    client
      .from('courier_vehicles')
      .select('model, color, plate')
      .eq('courier_id', courierId)
      .order('created_at')
      .limit(1)
      .maybeSingle(),
  ]);
  if (!p.data) return null;
  return {
    name: p.data.full_name,
    phone: p.data.phone,
    avatar: p.data.avatar_url ?? null,
    rating: Number(c.data?.rating_avg ?? 0),
    deliveries: c.data?.deliveries_count ?? 0,
    lat: c.data?.last_lat ?? null,
    lng: c.data?.last_lng ?? null,
    vehicle: v.data ? [v.data.model, v.data.color?.toLowerCase()].filter(Boolean).join(' ') : null,
    plate: v.data?.plate ?? null,
  };
}

/** Saudação pelo horário de Mateus Leme. */
export function greeting(now = new Date()): string {
  const h = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'America/Sao_Paulo',
    }).format(now),
  );
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Prévia do preço no app (o servidor recalcula ao criar o pedido). */
export function useQuote() {
  const d = useDraft();
  if (!d.pickup || !d.dropoff) return null;
  return quoteExpress({
    distanceKm: estimateRouteKm(d.pickup, d.dropoff),
    size: d.size,
    hour: new Date().getHours(),
  });
}
