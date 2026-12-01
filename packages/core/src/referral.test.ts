import { describe, expect, it } from 'vitest';
import {
  addMonths,
  checkReferralSignup,
  computeCommissions,
  displayStatus,
  eligibleRevenue,
  isReferralCode,
  monthKey,
  periodProgress,
  REFERRAL_RULE_V1 as V1,
  referralCode,
  ruleForReferral,
  withdrawableReferral,
  type ReferralRule,
  type RevenueEvent,
} from './referral';

const d = (iso: string) => new Date(`${iso}-03:00`);
const ev = (id: string, paid: string, revenue: number, refunded?: string): RevenueEvent => ({
  orderId: id,
  paidAt: d(paid),
  revenue,
  refundedAt: refunded ? d(refunded) : null,
});

describe('código de indicação', () => {
  it('usa o primeiro nome sem acento e o sufixo', () => {
    expect(referralCode('Rafael Souza', '7k2')).toBe('RAFAEL-7K2');
    expect(referralCode('  joão  da silva', 'AB3')).toBe('JOAO-AB3');
    expect(referralCode('', 'AB3')).toBe('PARCEIRO-AB3');
  });
  it('valida o formato', () => {
    expect(isReferralCode('rafael-7k2')).toBe(true);
    expect(isReferralCode('RAFAEL-0O1')).toBe(false);
  });
});

describe('elegibilidade da empresa', () => {
  const ok = {
    codeActive: true,
    courierLinked: false,
    cnpjKnown: false,
    alreadyReferred: false,
    contactMatch: false,
    freePeriod: false,
  };
  it('empresa nova com código válido entra ativa', () => {
    expect(checkReferralSignup(ok)).toEqual({ ok: true, status: 'ativa', flagged: null });
  });
  it('CNPJ duplicado é recusado', () => {
    expect(checkReferralSignup({ ...ok, cnpjKnown: true })).toEqual({
      ok: false,
      reason: 'cnpj_duplicado',
    });
  });
  it('parceiro sócio ou colaborador não pode indicar', () => {
    expect(checkReferralSignup({ ...ok, courierLinked: true })).toEqual({
      ok: false,
      reason: 'vinculado',
    });
  });
  it('vale o primeiro indicador', () => {
    expect(checkReferralSignup({ ...ok, alreadyReferred: true })).toEqual({
      ok: false,
      reason: 'ja_indicada',
    });
  });
  it('contato ou endereço repetido vai para análise', () => {
    expect(checkReferralSignup({ ...ok, contactMatch: true })).toMatchObject({
      ok: true,
      status: 'em_analise',
    });
  });
  it('código inativo (fraude) não vale', () => {
    expect(checkReferralSignup({ ...ok, codeActive: false })).toEqual({
      ok: false,
      reason: 'codigo_invalido',
    });
  });
  it('período gratuito', () => {
    expect(checkReferralSignup({ ...ok, freePeriod: true })).toMatchObject({
      status: 'periodo_gratuito',
    });
  });
});

describe('cálculo de comissão', () => {
  it('receita elegível desconta o processamento e nunca fica negativa', () => {
    expect(eligibleRevenue(310, 29)).toBe(281);
    expect(eligibleRevenue(20, 29)).toBe(0);
  });

  it('20% por mês, pendente até 7 dias depois do fim do mês', () => {
    const r = computeCommissions({
      rule: V1,
      events: [ev('a', '2026-11-03T10:00:00', 20000), ev('b', '2026-11-20T10:00:00', 12100)],
      now: d('2026-12-01T12:00:00'),
    });
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0]).toMatchObject({
      month: '2026-11',
      eligibleRevenue: 32100,
      amount: 6420,
      status: 'pendente',
    });
    expect(r.entries[0]!.releaseAt.toISOString()).toBe(d('2026-12-08T00:00:00').toISOString());
    const later = computeCommissions({
      rule: V1,
      events: [ev('a', '2026-11-03T10:00:00', 20000)],
      now: d('2026-12-08T00:00:00'),
    });
    expect(later.entries[0]!.status).toBe('liberada');
  });

  it('o período começa na 1ª receita, não no cadastro, e termina aos 12 meses', () => {
    const r = computeCommissions({
      rule: V1,
      events: [
        ev('a', '2026-09-01T10:00:00', 1000),
        ev('b', '2027-08-31T23:00:00', 1000),
        ev('c', '2027-09-01T10:00:01', 1000),
      ],
      now: d('2028-01-01T00:00:00'),
    });
    expect(monthKey(r.firstRevenueAt!)).toBe('2026-09');
    expect(r.periodEnd!.toISOString()).toBe(d('2027-09-01T10:00:00').toISOString());
    expect(r.entries.map((e) => e.month)).toEqual(['2026-09', '2027-08']);
    expect(r.entries.flatMap((e) => e.orderIds)).not.toContain('c');
  });

  it('período gratuito não conta nem inicia a contagem', () => {
    const r = computeCommissions({
      rule: V1,
      events: [ev('gratis', '2026-10-10T10:00:00', 5000), ev('pago', '2026-11-05T10:00:00', 5000)],
      freeUntil: d('2026-11-01T00:00:00'),
      now: d('2026-11-10T00:00:00'),
    });
    expect(monthKey(r.firstRevenueAt!)).toBe('2026-11');
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0]!.orderIds).toEqual(['pago']);
  });

  it('sem receita não há comissão (o cadastro sozinho não gera nada)', () => {
    expect(computeCommissions({ rule: V1, events: [], now: new Date() })).toEqual({
      firstRevenueAt: null,
      periodEnd: null,
      entries: [],
    });
  });

  it('estorno vira ajuste negativo no mês seguinte', () => {
    const r = computeCommissions({
      rule: V1,
      events: [
        ev('a', '2026-10-05T10:00:00', 41200),
        ev('b', '2026-10-20T10:00:00', 1600, '2026-10-25T10:00:00'),
      ],
      now: d('2026-11-30T00:00:00'),
    });
    const ajuste = r.entries.find((e) => e.kind === 'ajuste')!;
    expect(ajuste).toMatchObject({
      month: '2026-11',
      amount: -320,
      eligibleRevenue: -1600,
      status: 'pendente',
    });
    const outubro = r.entries.find((e) => e.month === '2026-10')!;
    expect(outubro).toMatchObject({ amount: 8560, status: 'liberada' });
  });

  it('fraude cancela o que está pendente; em análise não libera', () => {
    const base = {
      rule: V1,
      events: [ev('a', '2026-11-03T10:00:00', 10000)],
      now: d('2026-12-20T00:00:00'),
    };
    expect(computeCommissions({ ...base, fraud: true }).entries[0]!.status).toBe('cancelada');
    expect(computeCommissions({ ...base, blocked: true }).entries[0]!.status).toBe('pendente');
  });

  it('cada indicação usa a versão vigente no registro', () => {
    const v1 = { id: 'v1', publishedAt: d('2026-12-01T00:00:00'), rule: V1 };
    const v11 = {
      id: 'v1.1',
      publishedAt: d('2027-03-01T00:00:00'),
      rule: { version: '1.1', pct: 0.15, months: 6, releaseDays: 10 } satisfies ReferralRule,
    };
    const antiga = ruleForReferral([v1, v11], d('2027-02-15T00:00:00'))!;
    const nova = ruleForReferral([v1, v11], d('2027-03-02T00:00:00'))!;
    expect(antiga.id).toBe('v1');
    expect(nova.id).toBe('v1.1');
    const events = [ev('a', '2027-03-10T10:00:00', 10000)];
    expect(
      computeCommissions({ rule: antiga.rule, events, now: d('2027-04-01T00:00:00') }).entries[0]!
        .amount,
    ).toBe(2000);
    expect(
      computeCommissions({ rule: nova.rule, events, now: d('2027-04-01T00:00:00') }).entries[0]!
        .amount,
    ).toBe(1500);
  });

  it('o saldo de saque soma só o liberado', () => {
    expect(
      withdrawableReferral([
        { status: 'liberada', amount: 4000 },
        { status: 'pendente', amount: 2180 },
        { status: 'cancelada', amount: 900 },
        { status: 'liberada', amount: -320 },
      ]),
    ).toBe(3680);
  });
});

describe('período e status', () => {
  it('mês atual e restantes (3 de 12, restam 9)', () => {
    expect(periodProgress(d('2026-09-01T10:00:00'), 12, d('2026-11-15T10:00:00'))).toEqual({
      current: 3,
      left: 9,
    });
    expect(periodProgress(null, 12, new Date())).toBeNull();
  });
  it('fim do mês sem dia correspondente', () => {
    expect(monthKey(addMonths(d('2026-01-31T10:00:00'), 1))).toBe('2026-02');
  });
  it('status exibido', () => {
    const now = d('2027-10-01T00:00:00');
    expect(displayStatus('ativa', { periodEnd: d('2027-09-01T00:00:00') }, now)).toBe('encerrada');
    expect(displayStatus('ativa', { freeUntil: d('2027-12-01T00:00:00') }, now)).toBe(
      'periodo_gratuito',
    );
    expect(displayStatus('em_analise', {}, now)).toBe('em_analise');
  });
});
