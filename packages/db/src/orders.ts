import type { MotoFreelaClient } from './client';
import type { Enums, Tables } from './types';

/** Consultas de pedido compartilhadas pelos apps do cliente e do parceiro. */

const ADDR = 'street, number, district, lat, lng';
export const ORDER_SELECT = `*, pickup:addresses!orders_pickup_address_id_fkey(${ADDR}), dropoff:addresses!orders_dropoff_address_id_fkey(${ADDR})`;

export type OrderAddress = Pick<
  Tables<'addresses'>,
  'street' | 'number' | 'district' | 'lat' | 'lng'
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
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
};

/** Conversa (thread) do pedido, criada junto com ele. */
export async function fetchThreadId(
  client: MotoFreelaClient,
  orderId: string,
): Promise<string | null> {
  const { data } = await client.from('threads').select('id').eq('order_id', orderId).maybeSingle();
  return data?.id ?? null;
}
