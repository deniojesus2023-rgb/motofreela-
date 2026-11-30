/**
 * Dinheiro é sempre manipulado em centavos (inteiros) para evitar erros de ponto flutuante.
 * As tabelas guardam `numeric(10,2)`; a conversão acontece nas bordas.
 */
export type Cents = number;

export const toCents = (reais: number): Cents => Math.round(reais * 100);
export const fromCents = (cents: Cents): number => cents / 100;

/** Arredonda half-up para centavo inteiro. */
export const roundCents = (value: number): Cents => Math.round(value + Number.EPSILON);
