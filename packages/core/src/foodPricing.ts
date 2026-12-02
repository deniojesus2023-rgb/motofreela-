/**
 * MotoFreela Food: preço do pedido. Valores em centavos.
 *
 * Espelha as funções do banco (`private.food_*`), que são a fonte da verdade no servidor:
 *   subtotal (itens + opções) + entrega − cupom − pontos = total (nunca abaixo de zero).
 * Ordem dos descontos: primeiro cupom / benefício do nível, depois pontos.
 */
import { roundCents, type Cents } from './money';

export interface FoodOption {
  id: string;
  name: string;
  priceDelta: Cents;
  available: boolean;
}

export interface FoodOptionGroup {
  id: string;
  name: string;
  required: boolean;
  min: number;
  max: number;
  options: FoodOption[];
}

export interface FoodItem {
  id: string;
  name: string;
  price: Cents;
  /** Preço promocional (menor que `price`), se houver. */
  promoPrice?: Cents | null;
  available: boolean;
  groups: FoodOptionGroup[];
}

export interface CartLine {
  itemId: string;
  qty: number;
  optionIds: string[];
  notes?: string;
}

/** Preço vigente do item (promoção só vale se for menor que o preço cheio). */
export const itemBasePrice = (item: Pick<FoodItem, 'price' | 'promoPrice'>): Cents =>
  item.promoPrice != null && item.promoPrice > 0 && item.promoPrice < item.price
    ? item.promoPrice
    : item.price;

/** Confere as escolhas de opções contra os grupos (obrigatório, mínimo e máximo). */
export function validateSelection(item: FoodItem, optionIds: string[]): string[] {
  const errors: string[] = [];
  if (!item.available) errors.push(`${item.name} está esgotado.`);
  const chosen = new Set(optionIds);
  const known = new Set(item.groups.flatMap((g) => g.options.map((o) => o.id)));
  for (const id of chosen) if (!known.has(id)) errors.push('Opção inválida para este produto.');
  if (chosen.size !== optionIds.length) errors.push('Opção repetida.');
  for (const g of item.groups) {
    const picked = g.options.filter((o) => chosen.has(o.id));
    const min = g.required ? Math.max(1, g.min) : g.min;
    if (picked.length < min)
      errors.push(
        min === 1 ? `Escolha ${g.name.toLowerCase()}.` : `Escolha ao menos ${min} em ${g.name}.`,
      );
    if (g.max > 0 && picked.length > g.max) errors.push(`Escolha até ${g.max} em ${g.name}.`);
    for (const o of picked) if (!o.available) errors.push(`${o.name} está esgotado.`);
  }
  return [...new Set(errors)];
}

/** Preço unitário: base + soma das opções escolhidas. */
export function unitPrice(item: FoodItem, optionIds: string[]): Cents {
  const chosen = new Set(optionIds);
  const extras = item.groups
    .flatMap((g) => g.options)
    .filter((o) => chosen.has(o.id))
    .reduce((s, o) => s + o.priceDelta, 0);
  return itemBasePrice(item) + extras;
}

export function lineTotal(item: FoodItem, line: CartLine): Cents {
  if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 50)
    throw new Error('Quantidade inválida.');
  return unitPrice(item, line.optionIds) * line.qty;
}

export function cartSubtotal(
  items: Map<string, FoodItem> | Record<string, FoodItem>,
  lines: CartLine[],
): Cents {
  const get = (id: string) => (items instanceof Map ? items.get(id) : items[id]);
  return lines.reduce((s, l) => {
    const item = get(l.itemId);
    if (!item) throw new Error('Produto não encontrado.');
    return s + lineTotal(item, l);
  }, 0);
}

/** Regra de entrega da loja: taxa padrão por distância (do MotoFreela) ou fixa, com grátis acima de X. */
export interface DeliveryFeeRule {
  mode: 'distancia' | 'fixa';
  /** Taxa fixa (mode = 'fixa'). */
  fixed?: Cents;
  /** Grátis quando o subtotal for maior ou igual a este valor. */
  freeAbove?: Cents | null;
}

/** Taxa de entrega cobrada do cliente. `quoted` = preço do MotoFreela pela distância. */
export function deliveryFee(rule: DeliveryFeeRule, quoted: Cents, subtotal: Cents): Cents {
  if (rule.freeAbove != null && rule.freeAbove > 0 && subtotal >= rule.freeAbove) return 0;
  return rule.mode === 'fixa' ? Math.max(0, rule.fixed ?? 0) : quoted;
}

export type CouponType = 'frete' | 'valor' | 'percentual';

export interface CouponInput {
  type: CouponType;
  /** Centavos para 'valor'; 0–100 para 'percentual'; ignorado para 'frete'. */
  value: number;
  minOrder: Cents;
}

export interface PointsRuleInput {
  /** Valor de 1 ponto em centavos (1 = R$ 0,01). */
  centsPerPoint: number;
  minRedeem: number;
  /** % máximo do subtotal (depois do cupom) que pode ser pago com pontos. */
  maxPctOrder: number;
}

export interface CheckoutInput {
  subtotal: Cents;
  delivery: Cents;
  coupon?: CouponInput | null;
  /** Entrega grátis do nível disponível neste pedido. */
  tierFreeDelivery?: boolean;
  /** Pontos que o cliente quer usar (0 = não usar). */
  pointsWanted?: number;
  pointsBalance?: number;
  pointsRule: PointsRuleInput;
}

export interface CheckoutResult {
  subtotal: Cents;
  delivery: Cents;
  deliveryDiscount: Cents;
  couponDiscount: Cents;
  couponApplied: boolean;
  /** Motivo quando o cupom não vale (ex.: pedido mínimo). */
  couponError?: string;
  pointsUsed: number;
  pointsDiscount: Cents;
  /** Máximo de pontos que este pedido aceita (0 se abaixo do mínimo). */
  pointsMax: number;
  total: Cents;
}

/** Máximo de pontos utilizáveis num pedido, dentro dos limites da regra. */
export function maxPointsForOrder(base: Cents, balance: number, rule: PointsRuleInput): number {
  if (rule.centsPerPoint <= 0 || base <= 0) return 0;
  const cap = Math.floor((base * rule.maxPctOrder) / 100 / rule.centsPerPoint);
  const max = Math.min(Math.floor(balance), cap);
  return max >= rule.minRedeem ? max : 0;
}

/** Resumo do checkout: cupom / nível primeiro, depois pontos; total nunca negativo. */
export function checkout(input: CheckoutInput): CheckoutResult {
  const { subtotal, delivery, coupon, pointsRule } = input;
  let deliveryDiscount = input.tierFreeDelivery ? delivery : 0;
  let couponDiscount = 0;
  let couponApplied = false;
  let couponError: string | undefined;

  if (coupon) {
    if (subtotal < coupon.minOrder) {
      couponError = 'Pedido abaixo do mínimo do cupom.';
    } else if (coupon.type === 'frete') {
      if (deliveryDiscount >= delivery) couponError = 'A entrega já está grátis.';
      else {
        deliveryDiscount = delivery;
        couponApplied = true;
      }
    } else {
      couponDiscount =
        coupon.type === 'valor'
          ? Math.min(Math.max(0, Math.round(coupon.value)), subtotal)
          : Math.min(
              roundCents((subtotal * Math.min(100, Math.max(0, coupon.value))) / 100),
              subtotal,
            );
      couponApplied = couponDiscount > 0;
    }
  }

  const base = subtotal - couponDiscount;
  const pointsMax = maxPointsForOrder(base, input.pointsBalance ?? 0, pointsRule);
  const wanted = Math.max(0, Math.floor(input.pointsWanted ?? 0));
  let pointsUsed = wanted >= pointsRule.minRedeem ? Math.min(wanted, pointsMax) : 0;
  let pointsDiscount = Math.min(pointsUsed * pointsRule.centsPerPoint, base);
  if (pointsRule.centsPerPoint > 0)
    pointsUsed = Math.floor(pointsDiscount / pointsRule.centsPerPoint);
  pointsDiscount = pointsUsed * pointsRule.centsPerPoint;

  const total = Math.max(
    0,
    subtotal + delivery - deliveryDiscount - couponDiscount - pointsDiscount,
  );
  return {
    subtotal,
    delivery,
    deliveryDiscount,
    couponDiscount,
    couponApplied,
    couponError,
    pointsUsed,
    pointsDiscount,
    pointsMax,
    total,
  };
}
