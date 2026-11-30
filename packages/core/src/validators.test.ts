import { describe, expect, it } from 'vitest';
import {
  isValidCNPJ,
  isValidCPF,
  isValidPhoneBR,
  isValidPlate,
  isValidSecurityCode,
  toE164BR,
} from './validators';
import {
  formatCNPJ,
  formatCPF,
  formatOrderCode,
  formatPhone,
  maskCPF,
  formatDateTime,
  formatRelativeDay,
} from './format';
import { checkAttempt, generateSecurityCode } from './securityCode';

describe('validadores', () => {
  it('CPF', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true);
    expect(isValidCPF('52998224725')).toBe(true);
    expect(isValidCPF('529.982.247-24')).toBe(false);
    expect(isValidCPF('111.111.111-11')).toBe(false);
    expect(isValidCPF('123')).toBe(false);
  });

  it('CNPJ', () => {
    expect(isValidCNPJ('11.222.333/0001-81')).toBe(true);
    expect(isValidCNPJ('11222333000180')).toBe(false);
    expect(isValidCNPJ('00.000.000/0000-00')).toBe(false);
  });

  it('telefone', () => {
    expect(isValidPhoneBR('(31) 99812-4410')).toBe(true);
    expect(isValidPhoneBR('+55 31 99812-4410')).toBe(true);
    expect(isValidPhoneBR('(31) 3535-1234')).toBe(true);
    expect(isValidPhoneBR('(31) 3535-1234', { mobileOnly: true })).toBe(false);
    expect(isValidPhoneBR('(31) 89812-4410')).toBe(false);
    expect(isValidPhoneBR('(01) 99812-4410')).toBe(false);
    expect(toE164BR('(31) 99812-4410')).toBe('+5531998124410');
    expect(toE164BR('123')).toBeNull();
  });

  it('placa e código de segurança', () => {
    expect(isValidPlate('PUX-4F21')).toBe(true);
    expect(isValidPlate('HMG1234')).toBe(true);
    expect(isValidPlate('12AB345')).toBe(false);
    expect(isValidSecurityCode('4827')).toBe(true);
    expect(isValidSecurityCode('482')).toBe(false);
  });
});

describe('formatação', () => {
  it('formata documentos, telefone e código', () => {
    expect(formatCPF('52998224725')).toBe('529.982.247-25');
    expect(maskCPF('52998224725')).toBe('***.982.247-**');
    expect(formatCNPJ('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatPhone('31998124410')).toBe('(31) 99812-4410');
    expect(formatOrderCode(20481)).toBe('MF-20481');
  });

  it('formata datas no fuso de São Paulo', () => {
    const d = new Date('2026-11-29T17:24:00Z');
    expect(formatDateTime(d)).toBe('29/11/2026 · 14:24');
    expect(formatRelativeDay(d, new Date('2026-11-29T20:00:00Z'))).toBe('Hoje, 14:24');
    expect(formatRelativeDay(d, new Date('2026-11-30T20:00:00Z'))).toBe('Ontem, 14:24');
  });
});

describe('código de segurança', () => {
  it('gera 4 dígitos', () => {
    expect(generateSecurityCode()).toMatch(/^\d{4}$/);
    expect(generateSecurityCode(() => 0.0001)).toBe('0001');
  });

  it('escala para o suporte após 5 tentativas', () => {
    expect(checkAttempt(true, 3)).toEqual({ ok: true });
    expect(checkAttempt(false, 0)).toEqual({ ok: false, attemptsLeft: 4, escalate: false });
    expect(checkAttempt(false, 4)).toEqual({ ok: false, attemptsLeft: 0, escalate: true });
  });
});
