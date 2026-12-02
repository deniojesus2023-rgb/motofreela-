import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface OrderCustomer {
  order_id: string;
  /** Primeiro nome e inicial do sobrenome (ex.: "Ana P."). */
  name: string;
  avatar_url: string | null;
  /** Nome da empresa quando o pedido é de uma conta empresa. */
  company: string | null;
}

const cache = new Map<string, OrderCustomer | null>();

/** Foto e nome do cliente do pedido (só aparece para o motoboy da oferta ou da entrega). */
export function useOrderCustomer(orderId: string | null | undefined): OrderCustomer | null {
  const [c, setC] = useState<OrderCustomer | null>(orderId ? (cache.get(orderId) ?? null) : null);
  useEffect(() => {
    if (!orderId) return;
    if (cache.has(orderId)) {
      setC(cache.get(orderId) ?? null);
      return;
    }
    let alive = true;
    void supabase.rpc('order_customers', { p_orders: [orderId] }).then(({ data }) => {
      const row = ((data as unknown as OrderCustomer[]) ?? [])[0] ?? null;
      cache.set(orderId, row);
      if (alive) setC(row);
    });
    return () => {
      alive = false;
    };
  }, [orderId]);
  return c;
}
