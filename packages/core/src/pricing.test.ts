import { describe, expect, it } from 'vitest';
import {
  MATEUS_LEME_RULE,
  clientSeesPrice,
  isNightHour,
  quoteExpress,
  quoteShift,
  type CourierPricing,
} from './pricing';
import { formatBRL } from './format';

describe('quoteExpress', () => {
  it('reproduz o exemplo da tela "Revisar e pagar" (3,2 km, médio) = R$ 15,26', () => {
    const q = quoteExpress({ distanceKm: 3.2, size: 'M', hour: 14 });
    expect(q.base).toBe(600);
    expect(q.distance).toBe(576);
    expect(q.sizeFee).toBe(200);
    expect(q.serviceFee).toBe(150);
    expect(q.total).toBe(1526);
    expect(formatBRL(q.total)).toBe('R$ 15,26');
    expect(q.lines.map((l) => l.label)).toEqual([
      'Tarifa base',
      'Distância · 3,2 km × R$ 1,80',
      'Tamanho médio',
      'Taxa de serviço',
    ]);
    expect(q.lines.reduce((s, l) => s + l.amount, 0)).toBe(q.total);
  });

  it('aplica a tarifa mínima', () => {
    const q = quoteExpress({ distanceKm: 0.3, size: 'P', hour: 10 });
    expect(q.freight).toBe(MATEUS_LEME_RULE.minFare);
    expect(q.minFareAdjustment).toBe(900 - 600 - 54);
    expect(q.lines.reduce((s, l) => s + l.amount, 0)).toBe(q.total);
  });

  it('aplica o multiplicador noturno sobre o frete, não sobre a taxa de serviço', () => {
    const day = quoteExpress({ distanceKm: 5, size: 'G', hour: 15 });
    const night = quoteExpress({ distanceKm: 5, size: 'G', hour: 23 });
    expect(night.isNight).toBe(true);
    expect(night.freight).toBe(Math.round(day.freight * 1.2));
    expect(night.total - night.serviceFee).toBe(night.freight);
    expect(night.lines.reduce((s, l) => s + l.amount, 0)).toBe(night.total);
  });

  it('divide o valor entre motoboy e plataforma sem perder centavos', () => {
    const q = quoteExpress({ distanceKm: 7.4, size: 'M', hour: 2 });
    expect(q.courierAmount + q.platformAmount).toBe(q.total);
    expect(q.courierAmount).toBeGreaterThan(0);
  });

  it('rejeita distância inválida', () => {
    expect(() => quoteExpress({ distanceKm: -1, size: 'P', hour: 10 })).toThrow(RangeError);
    expect(() => quoteExpress({ distanceKm: Number.NaN, size: 'P', hour: 10 })).toThrow(RangeError);
  });
});

describe('isNightHour', () => {
  it('lida com janela que atravessa a meia-noite', () => {
    expect(isNightHour(22, MATEUS_LEME_RULE)).toBe(true);
    expect(isNightHour(5, MATEUS_LEME_RULE)).toBe(true);
    expect(isNightHour(6, MATEUS_LEME_RULE)).toBe(false);
    expect(isNightHour(21, MATEUS_LEME_RULE)).toBe(false);
  });
});

describe('quoteShift', () => {
  const pricing: CourierPricing = {
    shiftPrice: 14000,
    shiftHours: 5,
    extraHour: 3500,
    minDelivery: 990,
    perKm: 180,
    fuelRule: 'incluso',
    fuelAllowance: 2000,
    perDeliveryPackage: 3000,
  };

  it('reproduz a tela de contratação por turno (5h × R$ 28,00 + 8%)', () => {
    const q = quoteShift({ pricing, hours: 5, includePerDelivery: false });
    expect(q.hourlyRate).toBe(2800);
    expect(q.courierAmount).toBe(14000);
    expect(q.platformFee).toBe(1120);
    expect(q.total).toBe(15120);
    expect(q.lines[2]?.value).toBe('Inclusa');
    expect(q.lines[3]?.value).toBe('À parte');
  });

  it('soma horas adicionais, combustível à parte e taxa por entrega', () => {
    const q = quoteShift({
      pricing: { ...pricing, fuelRule: 'parte' },
      hours: 7,
      includePerDelivery: true,
    });
    expect(q.extraHours).toBe(2);
    expect(q.extraAmount).toBe(7000);
    expect(q.subtotal).toBe(14000 + 7000 + 2000 + 3000);
    expect(q.total).toBe(q.subtotal + Math.round(q.subtotal * 0.08));
  });

  it('valida a duração', () => {
    expect(() => quoteShift({ pricing, hours: 0, includePerDelivery: false })).toThrow();
  });
});

describe('clientSeesPrice', () => {
  it('soma a taxa da plataforma', () => {
    expect(clientSeesPrice(14000)).toBe(15120);
  });
});
