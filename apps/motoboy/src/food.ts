import { useEffect, useState } from 'react';
import type { OrderRow } from '@motofreela/db';
import { supabase } from './supabase';

export interface FoodInfo {
  food_order_id: string;
  code: string;
  status: string;
  ready_at: string | null;
  restaurant: string;
  payment_method: 'pix' | 'cartao' | 'dinheiro';
  total: number;
  items: { qty: string; name: string }[] | null;
}

export const isFood = (o: Pick<OrderRow, 'type'> | null | undefined) => o?.type === 'food';

/** Nome da loja a partir da observação da entrega ("Pedido Food FD-… · Loja · …"). */
export function foodStore(o: Pick<OrderRow, 'type' | 'notes'> | null | undefined) {
  if (!isFood(o)) return null;
  return o?.notes?.split(' · ')[1] ?? null;
}

/** Situação do pedido do Food ligado à entrega; confere de novo a cada 10 s até ficar pronto. */
export function useFoodInfo(order: Pick<OrderRow, 'id' | 'type' | 'status'> | null | undefined) {
  const [info, setInfo] = useState<FoodInfo | null>(null);
  const id = isFood(order) ? order!.id : null;
  const ready = info && info.status !== 'em_preparo' && info.status !== 'aceito';
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const load = async () => {
      const { data } = await supabase.rpc('food_for_delivery', { p_order: id });
      if (alive && data) setInfo(data as unknown as FoodInfo);
    };
    void load();
    const t = ready ? undefined : setInterval(() => void load(), 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id, ready, order?.status]);
  return info;
}
