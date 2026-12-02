import { describe, expect, it } from 'vitest';
import {
  cartSubtotal,
  checkout,
  deliveryFee,
  itemBasePrice,
  maxPointsForOrder,
  unitPrice,
  validateSelection,
  type FoodItem,
} from './foodPricing';

const rule = { centsPerPoint: 1, minRedeem: 500, maxPctOrder: 50 };

const brasa: FoodItem = {
  id: 'brasa',
  name: 'Brasa Clássico',
  price: 3290,
  available: true,
  groups: [
    {
      id: 'ponto',
      name: 'Ponto da carne',
      required: true,
      min: 1,
      max: 1,
      options: [
        { id: 'ao-ponto', name: 'Ao ponto', priceDelta: 0, available: true },
        { id: 'bem', name: 'Bem passado', priceDelta: 0, available: true },
      ],
    },
    {
      id: 'add',
      name: 'Adicionais',
      required: false,
      min: 0,
      max: 3,
      options: [
        { id: 'bacon', name: 'Bacon', priceDelta: 500, available: true },
        { id: 'cheddar', name: 'Cheddar extra', priceDelta: 400, available: true },
        { id: 'ovo', name: 'Ovo', priceDelta: 300, available: false },
        { id: 'cebola', name: 'Cebola', priceDelta: 200, available: true },
      ],
    },
  ],
};
const batata: FoodItem = {
  id: 'batata',
  name: 'Batata rústica',
  price: 1890,
  available: true,
  groups: [],
};
const guarana: FoodItem = {
  id: 'guarana',
  name: 'Guaraná lata',
  price: 600,
  available: true,
  groups: [],
};

describe('preço dos itens', () => {
  it('usa a promoção só quando é menor que o preço cheio', () => {
    expect(itemBasePrice({ price: 3290, promoPrice: 2990 })).toBe(2990);
    expect(itemBasePrice({ price: 3290, promoPrice: 3490 })).toBe(3290);
    expect(itemBasePrice({ price: 3290, promoPrice: null })).toBe(3290);
  });

  it('soma as opções ao preço base (referência 23a: R$ 32,90 + bacon = R$ 37,90)', () => {
    expect(unitPrice(brasa, ['ao-ponto', 'bacon'])).toBe(3790);
  });

  it('confere obrigatório, máximo, esgotado e opção estranha', () => {
    expect(validateSelection(brasa, ['ao-ponto', 'bacon'])).toEqual([]);
    expect(validateSelection(brasa, ['bacon'])).toContain('Escolha ponto da carne.');
    expect(validateSelection(brasa, ['ao-ponto', 'bem'])).toContain(
      'Escolha até 1 em Ponto da carne.',
    );
    expect(validateSelection(brasa, ['ao-ponto', 'ovo'])).toContain('Ovo está esgotado.');
    expect(validateSelection(brasa, ['ao-ponto', 'xxx'])).toContain(
      'Opção inválida para este produto.',
    );
    expect(
      validateSelection(brasa, ['ao-ponto', 'bacon', 'cheddar', 'cebola', 'ovo']).some((e) =>
        e.startsWith('Escolha até 3'),
      ),
    ).toBe(true);
    expect(validateSelection({ ...batata, available: false }, [])).toContain(
      'Batata rústica está esgotado.',
    );
  });

  it('subtotal da sacola da referência 23b = R$ 68,80', () => {
    const items = { brasa, batata, guarana };
    expect(
      cartSubtotal(items, [
        { itemId: 'brasa', qty: 1, optionIds: ['ao-ponto', 'bacon'] },
        { itemId: 'batata', qty: 1, optionIds: [] },
        { itemId: 'guarana', qty: 2, optionIds: [] },
      ]),
    ).toBe(6880);
  });

  it('rejeita quantidade inválida e produto inexistente', () => {
    expect(() => cartSubtotal({ batata }, [{ itemId: 'batata', qty: 0, optionIds: [] }])).toThrow();
    expect(() => cartSubtotal({ batata }, [{ itemId: 'x', qty: 1, optionIds: [] }])).toThrow();
  });
});

describe('taxa de entrega', () => {
  it('usa a cotação por distância ou a taxa fixa, e zera acima do mínimo', () => {
    expect(deliveryFee({ mode: 'distancia' }, 600, 3000)).toBe(600);
    expect(deliveryFee({ mode: 'fixa', fixed: 500 }, 900, 3000)).toBe(500);
    expect(deliveryFee({ mode: 'distancia', freeAbove: 4000 }, 600, 4000)).toBe(0);
    expect(deliveryFee({ mode: 'distancia', freeAbove: 4000 }, 600, 3999)).toBe(600);
  });
});

describe('checkout', () => {
  it('cupom percentual da referência 23b (PRIMEIRA10): 68,80 + 6,00 − 6,88 = 67,92', () => {
    const r = checkout({
      subtotal: 6880,
      delivery: 600,
      coupon: { type: 'percentual', value: 10, minOrder: 0 },
      pointsRule: rule,
    });
    expect(r.couponDiscount).toBe(688);
    expect(r.total).toBe(6792);
  });

  it('entrega grátis do nível e pontos depois do cupom', () => {
    const r = checkout({
      subtotal: 6880,
      delivery: 600,
      tierFreeDelivery: true,
      pointsWanted: 500,
      pointsBalance: 2480,
      pointsRule: rule,
    });
    expect(r.deliveryDiscount).toBe(600);
    expect(r.pointsUsed).toBe(500);
    expect(r.pointsDiscount).toBe(500);
    expect(r.total).toBe(6380);
  });

  it('limita os pontos a 50% do subtotal depois do cupom e exige o mínimo', () => {
    expect(maxPointsForOrder(2000, 5000, rule)).toBe(1000);
    expect(maxPointsForOrder(800, 5000, rule)).toBe(0); // 50% = 400 < mínimo de 500
    expect(maxPointsForOrder(6880, 300, rule)).toBe(0); // saldo abaixo do mínimo
    const r = checkout({
      subtotal: 2000,
      delivery: 600,
      pointsWanted: 5000,
      pointsBalance: 5000,
      pointsRule: rule,
    });
    expect(r.pointsUsed).toBe(1000);
    expect(r.total).toBe(1600);
    expect(
      checkout({
        subtotal: 2000,
        delivery: 0,
        pointsWanted: 400,
        pointsBalance: 5000,
        pointsRule: rule,
      }).pointsUsed,
    ).toBe(0);
  });

  it('cupom de valor abaixo do mínimo não vale; cupom de frete não soma com o nível', () => {
    const a = checkout({
      subtotal: 3000,
      delivery: 600,
      coupon: { type: 'valor', value: 1500, minOrder: 5000 },
      pointsRule: rule,
    });
    expect(a.couponApplied).toBe(false);
    expect(a.couponError).toBeDefined();
    expect(a.total).toBe(3600);
    const b = checkout({
      subtotal: 3000,
      delivery: 600,
      tierFreeDelivery: true,
      coupon: { type: 'frete', value: 0, minOrder: 0 },
      pointsRule: rule,
    });
    expect(b.couponApplied).toBe(false);
    expect(b.total).toBe(3000);
  });

  it('total nunca fica negativo', () => {
    const r = checkout({
      subtotal: 1000,
      delivery: 0,
      coupon: { type: 'valor', value: 5000, minOrder: 0 },
      pointsWanted: 9999,
      pointsBalance: 9999,
      pointsRule: { centsPerPoint: 1, minRedeem: 0, maxPctOrder: 100 },
    });
    expect(r.couponDiscount).toBe(1000);
    expect(r.pointsUsed).toBe(0);
    expect(r.total).toBe(0);
  });
});
