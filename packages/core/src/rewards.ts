/**
 * MotoFreela Rewards: pontos, níveis, validade e missões.
 *
 * Espelha as funções do banco (`private.rewards_*`), que são a fonte da verdade.
 * Extrato imutável: cada lançamento tem `kind` e `amount` com sinal.
 * - `pendente`: entra positivo ao criar o pedido e sai (negativo) quando é confirmado ou cancelado.
 * - Saldo = soma de tudo que não é `pendente`; pendente = soma dos `pendente`.
 * - Validade por lotes (FIFO): débitos consomem primeiro o que vence antes.
 */

export interface RewardRule {
  version: string;
  pointsPerReal: number;
  expiryMonths: number;
  /** Valor de 1 ponto em centavos. */
  centsPerPoint: number;
  minRedeem: number;
  maxPctOrder: number;
}

export const REWARD_RULE_V1: RewardRule = {
  version: '1.0',
  pointsPerReal: 1,
  expiryMonths: 12,
  centsPerPoint: 1,
  minRedeem: 500,
  maxPctOrder: 50,
};

export interface RewardTier {
  name: string;
  /** Pontos recebidos nos últimos 12 meses para entrar no nível. */
  minPoints12m: number;
  multiplier: number;
  /** Entregas grátis por mês (null = sem limite, sujeito a `freeDeliveryMinOrder`). */
  freeDeliveriesMonth: number | null;
  freeDeliveryMinOrder?: number | null;
  pointsExpire: boolean;
}

export const REWARD_TIERS_V1: RewardTier[] = [
  { name: 'Bronze', minPoints12m: 0, multiplier: 1, freeDeliveriesMonth: 0, pointsExpire: true },
  {
    name: 'Prata',
    minPoints12m: 1000,
    multiplier: 1.25,
    freeDeliveriesMonth: 1,
    pointsExpire: true,
  },
  { name: 'Ouro', minPoints12m: 3000, multiplier: 1.5, freeDeliveriesMonth: 2, pointsExpire: true },
  {
    name: 'Black',
    minPoints12m: 8000,
    multiplier: 2,
    freeDeliveriesMonth: null,
    freeDeliveryMinOrder: 4000,
    pointsExpire: false,
  },
];

export type LedgerKind = 'recebido' | 'usado' | 'pendente' | 'expirado' | 'estorno' | 'ajuste';

export interface LedgerEntry {
  kind: LedgerKind;
  amount: number;
  createdAt: Date;
  /** Só para créditos (`recebido`, ajuste positivo): quando vencem. null = não vencem. */
  expiresAt?: Date | null;
}

/** Pontos do pedido: floor(subtotal em reais × pontos por real × multiplicador do nível). */
export function pointsForOrder(
  subtotalCents: number,
  rule: RewardRule,
  tier: Pick<RewardTier, 'multiplier'>,
): number {
  if (subtotalCents <= 0) return 0;
  // Centavos inteiros evitam erro de ponto flutuante (ex.: 68,80 × 1,25).
  return Math.floor((subtotalCents * rule.pointsPerReal * tier.multiplier + 1e-6) / 100);
}

/** Nível pelos pontos recebidos nos últimos 12 meses. */
export function tierFor(points12m: number, tiers: RewardTier[] = REWARD_TIERS_V1): RewardTier {
  const sorted = [...tiers].sort((a, b) => a.minPoints12m - b.minPoints12m);
  return sorted.filter((t) => points12m >= t.minPoints12m).pop() ?? sorted[0]!;
}

export function nextTier(
  points12m: number,
  tiers: RewardTier[] = REWARD_TIERS_V1,
): RewardTier | null {
  return (
    [...tiers]
      .sort((a, b) => a.minPoints12m - b.minPoints12m)
      .find((t) => t.minPoints12m > points12m) ?? null
  );
}

/** Validade de um crédito: +N meses; null quando o nível não expira pontos. */
export function expiresAt(
  from: Date,
  rule: RewardRule,
  tier: Pick<RewardTier, 'pointsExpire'>,
): Date | null {
  if (!tier.pointsExpire) return null;
  const d = new Date(from);
  d.setMonth(d.getMonth() + rule.expiryMonths);
  return d;
}

export function balances(entries: LedgerEntry[]) {
  let balance = 0;
  let pending = 0;
  for (const e of entries) {
    if (e.kind === 'pendente') pending += e.amount;
    else balance += e.amount;
  }
  return { balance, pending };
}

interface Lot {
  amount: number;
  expiresAt: Date | null;
}

/**
 * Lotes de crédito ainda abertos depois dos débitos (FIFO pela validade mais próxima).
 * Créditos sem validade ficam por último.
 */
export function openLots(entries: LedgerEntry[]): Lot[] {
  const sorted = [...entries]
    .filter((e) => e.kind !== 'pendente')
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const lots: Lot[] = [];
  const order = (l: Lot) => l.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY;
  for (const e of sorted) {
    if (e.amount > 0) {
      lots.push({ amount: e.amount, expiresAt: e.expiresAt ?? null });
      continue;
    }
    let debt = -e.amount;
    lots.sort((a, b) => order(a) - order(b));
    for (const lot of lots) {
      if (debt <= 0) break;
      const take = Math.min(lot.amount, debt);
      lot.amount -= take;
      debt -= take;
    }
  }
  return lots.filter((l) => l.amount > 0);
}

/** Pontos que vencem até `at` e ainda não foram usados (o cron gera o lançamento `expirado`). */
export function expiringPoints(entries: LedgerEntry[], at: Date): number {
  return openLots(entries)
    .filter((l) => l.expiresAt && l.expiresAt.getTime() <= at.getTime())
    .reduce((s, l) => s + l.amount, 0);
}

/** Pontos recebidos nos últimos 12 meses (base do nível). */
export function points12m(entries: LedgerEntry[], now: Date): number {
  const from = new Date(now);
  from.setFullYear(from.getFullYear() - 1);
  return entries
    .filter(
      (e) => e.kind === 'recebido' && e.amount > 0 && e.createdAt >= from && e.createdAt <= now,
    )
    .reduce((s, e) => s + e.amount, 0);
}

/** Chave do período da missão: 'YYYY-MM' (mensal, horário de Brasília) ou 'unica'. */
export function missionPeriodKey(period: 'mensal' | 'unica', at: Date): string {
  if (period === 'unica') return 'unica';
  const br = new Date(at.getTime() - 3 * 3_600_000);
  return `${br.getUTCFullYear()}-${String(br.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Sexta, sábado ou domingo no horário de Brasília (missão "Fim de semana"). */
export function isWeekendBR(at: Date): boolean {
  const day = new Date(at.getTime() - 3 * 3_600_000).getUTCDay();
  return day === 5 || day === 6 || day === 0;
}

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Código de resgate MF-RW-XXXX (sem 0/O/1/I/L para não confundir). */
export function redemptionCode(random: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return `MF-RW-${s}`;
}

export interface CustomerReferralCheck {
  referrerId: string;
  refereeId: string;
  /** O indicado já tinha conta/pedido antes, ou compartilha CPF/telefone/aparelho com o indicador. */
  duplicate: boolean;
  refereeAlreadyReferred: boolean;
}

/** Indicação de cliente: bloqueia autoindicação e duplicidade. */
export function checkCustomerReferral(
  c: CustomerReferralCheck,
): { ok: true } | { ok: false; reason: string } {
  if (c.referrerId === c.refereeId) return { ok: false, reason: 'Não dá para indicar a si mesmo.' };
  if (c.refereeAlreadyReferred) return { ok: false, reason: 'Esta conta já foi indicada.' };
  if (c.duplicate) return { ok: false, reason: 'Indicação não elegível.' };
  return { ok: true };
}
