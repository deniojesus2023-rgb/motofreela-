import { describe, expect, it } from 'vitest';
import {
  maskCNPJInput,
  maskCPFInput,
  maskMoneyInput,
  maskPhoneInput,
  maskPlateInput,
} from './masks';

describe('máscaras de digitação', () => {
  it('celular progressivo', () => {
    expect(maskPhoneInput('3')).toBe('(3');
    expect(maskPhoneInput('3199')).toBe('(31) 99');
    expect(maskPhoneInput('31998124410')).toBe('(31) 99812-4410');
    expect(maskPhoneInput('+5531998124410')).toBe('(31) 99812-4410');
    expect(maskPhoneInput('3135351234')).toBe('(31) 3535-1234');
    expect(maskPhoneInput('')).toBe('');
  });
  it('CPF e CNPJ', () => {
    expect(maskCPFInput('5299822')).toBe('529.982.2');
    expect(maskCPFInput('52998224725')).toBe('529.982.247-25');
    expect(maskCNPJInput('11222333000181')).toBe('11.222.333/0001-81');
    expect(maskCNPJInput('112223')).toBe('11.222.3');
  });
  it('dinheiro e placa', () => {
    expect(maskMoneyInput('150000')).toEqual({ text: 'R$ 1.500,00', cents: 150000 });
    expect(maskMoneyInput('')).toEqual({ text: 'R$ 0,00', cents: 0 });
    expect(maskPlateInput('qpt-3f47')).toBe('QPT3F47');
  });
});
