import type { MotoFreelaClient } from './client';
import type { Enums, Tables } from './types';

/** Consultas de pedido compartilhadas pelos apps do cliente e do parceiro. */

const ADDR = 'street, number, complement, district, lat, lng';
export const ORDER_SELECT = `*, pickup:addresses!orders_pickup_address_id_fkey(${ADDR}), dropoff:addresses!orders_dropoff_address_id_fkey(${ADDR})`;

export type OrderAddress = Pick<
  Tables<'addresses'>,
  'street' | 'number' | 'complement' | 'district' | 'lat' | 'lng'
>;
export type OrderRow = Tables<'orders'> & {
  pickup: OrderAddress | null;
  dropoff: OrderAddress | null;
};

export async function fetchOrder(client: MotoFreelaClient, id: string): Promise<OrderRow | null> {
  const { data } = await client.from('orders').select(ORDER_SELECT).eq('id', id).maybeSingle();
  return (data as unknown as OrderRow | null) ?? null;
}

/** "R. Coronel Bento, 88 — Centro" */
export const formatPoint = (
  p: { street: string; number?: string | null; district: string } | null | undefined,
): string =>
  p ? `${p.street}${p.number && p.number !== 's/n' ? `, ${p.number}` : ''} — ${p.district}` : '';

export const CATEGORY_LABEL: Record<Enums<'delivery_category'>, string> = {
  documentos: 'Documentos',
  compras: 'Compras',
  pecas: 'Peças',
  presente: 'Presente',
  outros: 'Outros',
};

export const SIZE_LABEL: Record<Enums<'package_size'>, string> = {
  P: 'Pequeno',
  M: 'Médio',
  G: 'Grande',
};

export const PAYMENT_LABEL: Record<Enums<'payment_method'>, string> = {
  faturado: 'Faturado na empresa',
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
};

/** Tipos de conversa: entrega, turno, chamado do suporte e pedido do Food (com a loja). */
export type ChatKind = 'order' | 'shift' | 'ticket' | 'food';

/** Conversa (thread) do pedido, criada junto com ele. */
export async function fetchThreadId(
  client: MotoFreelaClient,
  refId: string,
  kind: ChatKind = 'order',
): Promise<string | null> {
  const col =
    kind === 'shift'
      ? 'shift_id'
      : kind === 'ticket'
        ? 'ticket_id'
        : kind === 'food'
          ? 'food_order_id'
          : 'order_id';
  const { data } = await client.from('threads').select('id').eq(col, refId).maybeSingle();
  return data?.id ?? null;
}

// ─── Turnos ─────────────────────────────────────────────────────────────────
export const SHIFT_SELECT = `*, address:addresses!shifts_address_id_fkey(${ADDR})`;
export type ShiftRow = Tables<'shifts'> & { address: OrderAddress | null };

export async function fetchShift(client: MotoFreelaClient, id: string): Promise<ShiftRow | null> {
  const { data } = await client.from('shifts').select(SHIFT_SELECT).eq('id', id).maybeSingle();
  return (data as unknown as ShiftRow) ?? null;
}

/** "18h–23h", "8h30–12h". */
export const formatHourRange = (start: string, end: string) => {
  const f = (t: string) => {
    const [h, m] = t.split(':');
    return `${Number(h)}h${m && m !== '00' ? m : ''}`;
  };
  return `${f(start)}–${f(end)}`;
};

export interface ShiftQuoteResult {
  hours: number;
  hourly_rate: number;
  base_hours: number;
  extra_hours: number;
  courier_amount: number;
  extra_amount: number;
  fuel_amount: number;
  fuel_included: boolean;
  per_delivery_amount: number;
  per_delivery_package: number;
  subtotal: number;
  fees: number;
  platform_fee_pct: number;
  total: number;
}

export interface CatalogCourier {
  courier_id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  years_exp: number;
  rating_avg: number;
  rating_count: number;
  deliveries_count: number;
  show_rate: number;
  online: boolean;
  distance_km: number | null;
  shift_price: number | null;
  shift_hours: number | null;
  extra_hour: number | null;
  fuel_rule: 'incluso' | 'parte' | null;
  vehicle_model: string | null;
  equipment: string[];
}
