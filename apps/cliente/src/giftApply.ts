import { useEffect } from 'react';
import { giftStore, useGift } from './customerRef';
import { bagStore, type Bag, type FoodQuote } from './food';

/**
 * Coloca sozinho o cupom do presente de indicação na sacola (sem cupom nem prêmio escolhidos)
 * e o descarta quando o servidor diz que não vale mais (já usado / não é o primeiro pedido).
 */
export function useGiftAutoApply(
  bag: Bag,
  logged: boolean,
  quote: FoodQuote | null,
  suspended = false,
) {
  const gift = useGift();
  useEffect(() => {
    if (suspended || !logged || !gift || gift.dismissed || !bag.lines.length) return;
    if (!bag.coupon && !bag.redemption) bagStore.set({ coupon: gift.code });
  }, [suspended, logged, gift, bag.lines.length, bag.coupon, bag.redemption]);

  useEffect(() => {
    if (suspended || !gift || bag.coupon !== gift.code || !quote?.coupon?.error) return;
    bagStore.set({ coupon: '' });
    void giftStore.set(null);
  }, [suspended, gift, bag.coupon, quote?.coupon?.error]);
}

/** A pessoa trocou ou tirou o cupom do presente: não reaplicar. */
export function giftChanged(newCoupon: string) {
  const g = giftStore.get();
  if (g && newCoupon !== g.code) giftStore.patch({ dismissed: true });
}

/** Pedido feito com o cupom do presente: some o presente. */
export function giftUsed(coupon: string) {
  const g = giftStore.get();
  if (g && coupon === g.code) void giftStore.set(null);
}
