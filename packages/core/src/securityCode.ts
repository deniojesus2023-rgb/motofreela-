import { MAX_SECURITY_CODE_ATTEMPTS } from './orderStateMachine';

/** Gera um código de 4 dígitos com fonte criptográfica (Web Crypto, disponível em Node 20+, Deno e Hermes com polyfill). */
export function generateSecurityCode(rand: () => number = cryptoRandom): string {
  return String(Math.floor(rand() * 10_000)).padStart(4, '0');
}

function cryptoRandom(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return (buf[0] ?? 0) / 2 ** 32;
}

export type CodeCheck = { ok: true } | { ok: false; attemptsLeft: number; escalate: boolean };

/** Resultado de uma tentativa, dado o número de tentativas já feitas (antes desta). */
export function checkAttempt(matches: boolean, previousAttempts: number): CodeCheck {
  if (matches) return { ok: true };
  const attemptsLeft = Math.max(0, MAX_SECURITY_CODE_ATTEMPTS - previousAttempts - 1);
  return { ok: false, attemptsLeft, escalate: attemptsLeft === 0 };
}
