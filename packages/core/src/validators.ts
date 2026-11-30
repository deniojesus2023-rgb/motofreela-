const onlyDigits = (s: string) => s.replace(/\D/g, '');

function allSameDigits(d: string): boolean {
  return /^(\d)\1+$/.test(d);
}

export function isValidCPF(input: string): boolean {
  const d = onlyDigits(input);
  if (d.length !== 11 || allSameDigits(d)) return false;
  const nums = d.split('').map(Number);
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += (nums[i] ?? 0) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return check(9) === nums[9] && check(10) === nums[10];
}

export function isValidCNPJ(input: string): boolean {
  const d = onlyDigits(input);
  if (d.length !== 14 || allSameDigits(d)) return false;
  const nums = d.split('').map(Number);
  const calc = (len: number) => {
    const weights =
      len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + w * (nums[i] ?? 0), 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === nums[12] && calc(13) === nums[13];
}

/**
 * Telefone brasileiro: DDD válido + 8 dígitos (fixo) ou 9 dígitos começando com 9 (celular).
 * Aceita com ou sem +55.
 */
export function isValidPhoneBR(input: string, { mobileOnly = false } = {}): boolean {
  let d = onlyDigits(input);
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return false;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99 || d[0] === '0' || d[1] === '0') return false;
  if (d.length === 11) return d[2] === '9';
  return !mobileOnly && /[2-5]/.test(d[2] ?? '');
}

/** Normaliza para E.164 (`+5531998124410`). Retorna `null` se inválido. */
export function toE164BR(input: string): string | null {
  if (!isValidPhoneBR(input)) return null;
  let d = onlyDigits(input);
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  return `+55${d}`;
}

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23). */
export function isValidPlate(input: string): boolean {
  return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(input.toUpperCase().replace(/[^A-Z0-9]/g, ''));
}

/** Código de segurança de entrega: exatamente 4 dígitos. */
export function isValidSecurityCode(input: string): boolean {
  return /^\d{4}$/.test(input);
}
