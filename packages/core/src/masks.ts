/** Máscaras progressivas para campos de digitação (aplicadas a cada tecla). */

const digits = (s: string, max: number) => s.replace(/\D/g, '').slice(0, max);

/** "31998124410" → "(31) 99812-4410" (aceita digitação parcial). */
export function maskPhoneInput(input: string): string {
  const d = digits(input.replace(/^\+?55(?=\d{10,11}$)/, ''), 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** "52998224725" → "529.982.247-25" */
export function maskCPFInput(input: string): string {
  const d = digits(input, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

/** "11222333000181" → "11.222.333/0001-81" */
export function maskCNPJInput(input: string): string {
  const d = digits(input, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

/** Digitação de dinheiro da direita para a esquerda: "150000" → "R$ 1.500,00". Retorna também os centavos. */
export function maskMoneyInput(input: string): { text: string; cents: number } {
  const d = digits(input, 9);
  const cents = d ? Number(d) : 0;
  const text = `R$ ${(cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return { text, cents };
}

/** Placa: "qpt3f47" → "QPT3F47" (só letras e números, 7 caracteres). */
export function maskPlateInput(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 7);
}
