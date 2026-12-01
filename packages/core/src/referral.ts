/**
 * MotoFreela Indica: regras do programa de indicação de empresas.
 *
 * Espelha a rotina do banco (`private.referral_recalc`). Valores em centavos.
 * - Comissão = pct × receita elegível (taxas da plataforma recebidas, sem repasse ao entregador
 *   e sem a taxa do gateway).
 * - Período de `months` meses a partir da 1ª receita elegível (período gratuito não conta).
 * - Lançamento do mês fica pendente e é liberado `releaseDays` dias depois do fim do mês.
 * - Estorno de pedido já contado vira ajuste negativo no mês seguinte ao estorno.
 * - Fraude confirmada cancela o que está pendente.
 */
import { roundCents, type Cents } from './money';

export interface ReferralRule {
  version: string;
  /** 0.2 = 20%. */
  pct: number;
  months: number;
  releaseDays: number;
}

export const REFERRAL_RULE_V1: ReferralRule = {
  version: '1.0',
  pct: 0.2,
  months: 12,
  releaseDays: 7,
};

export type ReferralStatus =
  'aguardando_cadastro' | 'em_analise' | 'periodo_gratuito' | 'ativa' | 'encerrada' | 'recusada';

export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = {
  aguardando_cadastro: 'Aguardando cadastro',
  em_analise: 'Em análise',
  periodo_gratuito: 'Em período gratuito',
  ativa: 'Ativa',
  encerrada: 'Encerrada',
  recusada: 'Recusada',
};

// ─── Datas (horário de Brasília, UTC−3 fixo desde 2019) ─────────────────────
const BRT = -3 * 3_600_000;
const local = (d: Date) => new Date(d.getTime() + BRT);

/** "2026-11" do instante, no horário de Brasília. */
export function monthKey(d: Date): string {
  const l = local(d);
  return `${l.getUTCFullYear()}-${String(l.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Soma meses a um "AAAA-MM". */
export function addMonthKey(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number) as [number, number];
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/** Meia-noite (Brasília) do dia 1 do mês, como instante. */
export function monthStart(key: string): Date {
  return new Date(`${key}-01T00:00:00-03:00`);
}

/** Soma meses de calendário a um instante (mesmo dia; se não existir, último dia do mês). */
export function addMonths(d: Date, n: number): Date {
  const l = local(d);
  const y = l.getUTCFullYear();
  const m = l.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const r = new Date(
    Date.UTC(
      y,
      m,
      Math.min(l.getUTCDate(), last),
      l.getUTCHours(),
      l.getUTCMinutes(),
      l.getUTCSeconds(),
    ),
  );
  return new Date(r.getTime() - BRT);
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

// ─── Código de indicação ────────────────────────────────────────────────────
/** Sem letras/números que se confundem (0/O, 1/I/L). */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** "Rafael Souza" + "7K2" → "RAFAEL-7K2". */
export function referralCode(name: string, suffix: string): string {
  const first =
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toUpperCase()
      .replace(/[^A-Z ]/g, '')
      .trim()
      .split(/\s+/)[0] ?? '';
  return `${(first || 'PARCEIRO').slice(0, 10)}-${suffix.toUpperCase()}`;
}

export const isReferralCode = (c: string) =>
  /^[A-Z]{2,10}-[2-9A-HJKMNP-Z]{3}$/.test(c.trim().toUpperCase());

// ─── Elegibilidade da empresa indicada ──────────────────────────────────────
export interface SignupCheck {
  codeActive: boolean;
  /** O indicador é o próprio responsável, sócio ou colaborador da empresa. */
  courierLinked: boolean;
  /** CNPJ já cadastrado antes. */
  cnpjKnown: boolean;
  /** A empresa já tem um indicador válido (vale o primeiro). */
  alreadyReferred: boolean;
  /** Telefone, e-mail do responsável ou endereço repetidos. */
  contactMatch: boolean;
  /** Empresa com período gratuito/promocional em vigor. */
  freePeriod: boolean;
}

export type SignupDecision =
  | { ok: false; reason: 'codigo_invalido' | 'vinculado' | 'ja_indicada' | 'cnpj_duplicado' }
  | { ok: true; status: ReferralStatus; flagged: string | null };

/** Decide se a indicação vale e com qual status começa. O cadastro sozinho não gera comissão. */
export function checkReferralSignup(c: SignupCheck): SignupDecision {
  if (!c.codeActive) return { ok: false, reason: 'codigo_invalido' };
  if (c.courierLinked) return { ok: false, reason: 'vinculado' };
  if (c.alreadyReferred) return { ok: false, reason: 'ja_indicada' };
  if (c.cnpjKnown) return { ok: false, reason: 'cnpj_duplicado' };
  if (c.contactMatch)
    return { ok: true, status: 'em_analise', flagged: 'contato_ou_endereco_repetido' };
  return { ok: true, status: c.freePeriod ? 'periodo_gratuito' : 'ativa', flagged: null };
}

/** Versão de regras vigente quando a indicação foi registrada (mudanças só valem para novas). */
export function ruleForReferral<T extends { publishedAt: Date }>(
  versions: T[],
  registeredAt: Date,
): T | null {
  return (
    [...versions]
      .filter((v) => v.publishedAt.getTime() <= registeredAt.getTime())
      .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())[0] ?? null
  );
}

// ─── Receita e comissão ─────────────────────────────────────────────────────
/** Receita elegível de um pedido: taxa da plataforma menos o processamento do pagamento. */
export const eligibleRevenue = (platformAmount: Cents, processingFee: Cents): Cents =>
  Math.max(0, platformAmount - processingFee);

export const commissionFor = (revenue: Cents, rule: ReferralRule): Cents =>
  roundCents(revenue * rule.pct);

export interface RevenueEvent {
  orderId: string;
  /** Confirmação do pagamento. */
  paidAt: Date;
  /** Receita elegível do pedido (centavos). */
  revenue: Cents;
  /** Estorno do pedido, se houve. */
  refundedAt?: Date | null;
}

export interface CommissionEntry {
  month: string;
  kind: 'comissao' | 'ajuste';
  eligibleRevenue: Cents;
  amount: Cents;
  status: 'pendente' | 'liberada' | 'cancelada';
  releaseAt: Date;
  orderIds: string[];
}

export interface CommissionResult {
  firstRevenueAt: Date | null;
  periodEnd: Date | null;
  entries: CommissionEntry[];
}

/**
 * Calcula os lançamentos de uma indicação.
 * `freeUntil`: fim do período gratuito (receita antes disso não conta nem inicia o período).
 * `blocked`: em análise ou recusada; nada é liberado. `fraud`: o pendente vira cancelado.
 */
export function computeCommissions(input: {
  rule: ReferralRule;
  events: RevenueEvent[];
  now: Date;
  freeUntil?: Date | null;
  blocked?: boolean;
  fraud?: boolean;
}): CommissionResult {
  const { rule, now } = input;
  const free = input.freeUntil?.getTime() ?? -Infinity;
  const valid = input.events
    .filter((e) => e.revenue > 0 && e.paidAt.getTime() >= free)
    .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
  const first = valid[0]?.paidAt ?? null;
  if (!first) return { firstRevenueAt: null, periodEnd: null, entries: [] };
  const end = addMonths(first, rule.months);
  const inPeriod = valid.filter((e) => e.paidAt.getTime() < end.getTime());

  const map = new Map<string, CommissionEntry>();
  const entry = (month: string, kind: CommissionEntry['kind']) => {
    const k = `${month}|${kind}`;
    let e = map.get(k);
    if (!e) {
      e = {
        month,
        kind,
        eligibleRevenue: 0,
        amount: 0,
        status: 'pendente',
        releaseAt: addDays(monthStart(addMonthKey(month, 1)), rule.releaseDays),
        orderIds: [],
      };
      map.set(k, e);
    }
    return e;
  };

  for (const ev of inPeriod) {
    const c = entry(monthKey(ev.paidAt), 'comissao');
    c.eligibleRevenue += ev.revenue;
    c.orderIds.push(ev.orderId);
  }
  for (const c of map.values()) c.amount = commissionFor(c.eligibleRevenue, rule);

  // Estornos: ajuste negativo no mês seguinte ao estorno.
  for (const ev of inPeriod) {
    if (!ev.refundedAt) continue;
    const a = entry(addMonthKey(monthKey(ev.refundedAt), 1), 'ajuste');
    a.eligibleRevenue -= ev.revenue;
    a.amount -= commissionFor(ev.revenue, rule);
    a.orderIds.push(ev.orderId);
  }

  const entries = [...map.values()].sort((a, b) =>
    a.month === b.month ? a.kind.localeCompare(b.kind) : a.month.localeCompare(b.month),
  );
  for (const e of entries) {
    if (input.fraud) e.status = 'cancelada';
    else if (!input.blocked && e.releaseAt.getTime() <= now.getTime()) e.status = 'liberada';
  }
  return { firstRevenueAt: first, periodEnd: end, entries };
}

/** Status mostrado ao parceiro a partir do que está gravado e do período. */
export function displayStatus(
  stored: ReferralStatus,
  r: { freeUntil?: Date | null; firstRevenueAt?: Date | null; periodEnd?: Date | null },
  now: Date,
): ReferralStatus {
  if (stored === 'recusada' || stored === 'em_analise' || stored === 'aguardando_cadastro')
    return stored;
  if (r.periodEnd && now.getTime() >= r.periodEnd.getTime()) return 'encerrada';
  if (!r.firstRevenueAt && r.freeUntil && now.getTime() < r.freeUntil.getTime())
    return 'periodo_gratuito';
  return 'ativa';
}

/** Mês atual do período (1 = primeiro) e meses restantes; null = ainda não iniciou. */
export function periodProgress(
  firstRevenueAt: Date | null | undefined,
  months: number,
  now: Date,
): { current: number; left: number } | null {
  if (!firstRevenueAt) return null;
  const a = monthKey(firstRevenueAt).split('-').map(Number) as [number, number];
  const b = monthKey(now).split('-').map(Number) as [number, number];
  const current = Math.min(months, Math.max(1, (b[0] - a[0]) * 12 + (b[1] - a[1]) + 1));
  return { current, left: months - current };
}

/** Saldo de saque: liberado entra, pendente e cancelado não. */
export function withdrawableReferral(entries: Pick<CommissionEntry, 'status' | 'amount'>[]): Cents {
  return entries.filter((e) => e.status === 'liberada').reduce((s, e) => s + e.amount, 0);
}
