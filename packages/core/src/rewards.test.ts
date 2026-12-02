import { describe, expect, it } from 'vitest';
import {
  REWARD_RULE_V1,
  REWARD_TIERS_V1,
  balances,
  checkCustomerReferral,
  expiresAt,
  expiringPoints,
  isWeekendBR,
  missionPeriodKey,
  nextTier,
  points12m,
  pointsForOrder,
  redemptionCode,
  tierFor,
  type LedgerEntry,
  type RewardTier,
} from './rewards';

const d = (s: string) => new Date(s);
const [bronze, prata, ouro, black] = REWARD_TIERS_V1 as [
  RewardTier,
  RewardTier,
  RewardTier,
  RewardTier,
];

describe('pontos do pedido', () => {
  it('floor(subtotal × pontos/real × multiplicador)', () => {
    expect(pointsForOrder(6880, REWARD_RULE_V1, bronze)).toBe(68);
    expect(pointsForOrder(6880, REWARD_RULE_V1, prata)).toBe(86); // 68,80 × 1,25 = 86
    expect(pointsForOrder(6880, REWARD_RULE_V1, black)).toBe(137);
    expect(pointsForOrder(0, REWARD_RULE_V1, black)).toBe(0);
  });
});

describe('níveis', () => {
  it('escolhe pelo acumulado de 12 meses', () => {
    expect(tierFor(0).name).toBe('Bronze');
    expect(tierFor(999).name).toBe('Bronze');
    expect(tierFor(2480).name).toBe('Prata');
    expect(tierFor(3000).name).toBe('Ouro');
    expect(tierFor(9000).name).toBe('Black');
    expect(nextTier(2480)?.name).toBe('Ouro');
    expect(nextTier(9000)).toBeNull();
  });

  it('Black não expira pontos', () => {
    expect(expiresAt(d('2026-12-02T12:00:00Z'), REWARD_RULE_V1, black)).toBeNull();
    expect(expiresAt(d('2026-12-02T12:00:00Z'), REWARD_RULE_V1, ouro)?.toISOString()).toBe(
      '2027-12-02T12:00:00.000Z',
    );
  });
});

describe('extrato', () => {
  const ledger: LedgerEntry[] = [
    { kind: 'recebido', amount: 300, createdAt: d('2025-11-01'), expiresAt: d('2026-11-01') },
    { kind: 'recebido', amount: 500, createdAt: d('2026-01-10'), expiresAt: d('2027-01-10') },
    { kind: 'usado', amount: -400, createdAt: d('2026-02-01') },
    { kind: 'pendente', amount: 120, createdAt: d('2026-12-01') },
    { kind: 'pendente', amount: 86, createdAt: d('2026-11-27') },
    { kind: 'pendente', amount: -86, createdAt: d('2026-11-28') },
    { kind: 'recebido', amount: 86, createdAt: d('2026-11-28'), expiresAt: d('2027-11-28') },
  ];

  it('saldo e pendente batem com o extrato', () => {
    expect(balances(ledger)).toEqual({ balance: 486, pending: 120 });
  });

  it('vencimento por lotes: o uso consome o que vence antes', () => {
    // 300 vencendo em 01/11/2026 foram todos usados pelos 400 → nada a expirar.
    expect(expiringPoints(ledger, d('2026-11-02'))).toBe(0);
    // Dos 500 de jan/2026, sobraram 400 (100 usados): vencem em 10/01/2027.
    expect(expiringPoints(ledger, d('2027-01-11'))).toBe(400);
    expect(
      expiringPoints(
        [{ kind: 'recebido', amount: 150, createdAt: d('2025-11-01'), expiresAt: d('2026-11-01') }],
        d('2026-11-01'),
      ),
    ).toBe(150);
  });

  it('créditos sem validade não vencem e só são usados depois dos que vencem', () => {
    const l: LedgerEntry[] = [
      { kind: 'recebido', amount: 100, createdAt: d('2026-01-01'), expiresAt: null },
      { kind: 'recebido', amount: 100, createdAt: d('2026-02-01'), expiresAt: d('2027-02-01') },
      { kind: 'usado', amount: -100, createdAt: d('2026-03-01') },
    ];
    expect(expiringPoints(l, d('2030-01-01'))).toBe(0);
  });

  it('acumulado de 12 meses só conta recebidos', () => {
    expect(points12m(ledger, d('2026-12-02'))).toBe(586);
  });
});

describe('missões e códigos', () => {
  it('chave do período no horário de Brasília', () => {
    expect(missionPeriodKey('mensal', d('2026-12-01T02:00:00Z'))).toBe('2026-11');
    expect(missionPeriodKey('mensal', d('2026-12-01T04:00:00Z'))).toBe('2026-12');
    expect(missionPeriodKey('unica', d('2026-12-01T04:00:00Z'))).toBe('unica');
  });

  it('fim de semana = sexta a domingo', () => {
    expect(isWeekendBR(d('2026-12-04T15:00:00Z'))).toBe(true); // sexta
    expect(isWeekendBR(d('2026-12-07T15:00:00Z'))).toBe(false); // segunda
    expect(isWeekendBR(d('2026-12-07T02:00:00Z'))).toBe(true); // domingo 23h em Brasília
  });

  it('código de resgate MF-RW-XXXX sem letras ambíguas', () => {
    expect(redemptionCode(() => 0)).toBe('MF-RW-2222');
    expect(redemptionCode()).toMatch(/^MF-RW-[2-9A-HJKMNP-Z]{4}$/);
  });
});

describe('indicação de cliente', () => {
  it('bloqueia autoindicação e duplicidade', () => {
    expect(
      checkCustomerReferral({
        referrerId: 'a',
        refereeId: 'a',
        duplicate: false,
        refereeAlreadyReferred: false,
      }).ok,
    ).toBe(false);
    expect(
      checkCustomerReferral({
        referrerId: 'a',
        refereeId: 'b',
        duplicate: true,
        refereeAlreadyReferred: false,
      }).ok,
    ).toBe(false);
    expect(
      checkCustomerReferral({
        referrerId: 'a',
        refereeId: 'b',
        duplicate: false,
        refereeAlreadyReferred: true,
      }).ok,
    ).toBe(false);
    expect(
      checkCustomerReferral({
        referrerId: 'a',
        refereeId: 'b',
        duplicate: false,
        refereeAlreadyReferred: false,
      }).ok,
    ).toBe(true);
  });
});
