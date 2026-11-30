import { useSyncExternalStore } from 'react';
import {
  estimateRouteKm,
  quoteExpress,
  type DeliveryCategory,
  type PackageSize,
  type PaymentMethod,
} from '@motofreela/core';
import type { MotoFreelaClient, Tables } from '@motofreela/db';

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

export const formatPoint = (
  p: Pick<Point, 'street' | 'number' | 'district'> | null | undefined,
): string =>
  p ? `${p.street}${p.number && p.number !== 's/n' ? `, ${p.number}` : ''} — ${p.district}` : '';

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
});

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

// ─── Leitura de pedidos ─────────────────────────────────────────────────────

const ADDR = 'street, number, district, lat, lng';
export const ORDER_SELECT = `*, pickup:addresses!orders_pickup_address_id_fkey(${ADDR}), dropoff:addresses!orders_dropoff_address_id_fkey(${ADDR})`;

type Addr = Pick<Tables<'addresses'>, 'street' | 'number' | 'district' | 'lat' | 'lng'>;
export type OrderRow = Tables<'orders'> & { pickup: Addr | null; dropoff: Addr | null };

export interface CourierInfo {
  name: string;
  phone: string | null;
  rating: number;
  deliveries: number;
  lat: number | null;
  lng: number | null;
  vehicle: string | null;
  plate: string | null;
}

export async function fetchOrder(client: MotoFreelaClient, id: string): Promise<OrderRow | null> {
  const { data } = await client.from('orders').select(ORDER_SELECT).eq('id', id).maybeSingle();
  return (data as unknown as OrderRow | null) ?? null;
}

export async function fetchCourier(
  client: MotoFreelaClient,
  courierId: string,
): Promise<CourierInfo | null> {
  const [p, c, v] = await Promise.all([
    client.from('profiles').select('full_name, phone').eq('id', courierId).maybeSingle(),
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
    rating: Number(c.data?.rating_avg ?? 0),
    deliveries: c.data?.deliveries_count ?? 0,
    lat: c.data?.last_lat ?? null,
    lng: c.data?.last_lng ?? null,
    vehicle: v.data ? [v.data.model, v.data.color?.toLowerCase()].filter(Boolean).join(' ') : null,
    plate: v.data?.plate ?? null,
  };
}

export const CATEGORY_LABEL: Record<DeliveryCategory, string> = {
  documentos: 'Documentos',
  compras: 'Compras',
  pecas: 'Peças',
  presente: 'Presente',
  outros: 'Outros',
};

export const SIZE_LABEL: Record<PackageSize, string> = { P: 'Pequeno', M: 'Médio', G: 'Grande' };

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
};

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
