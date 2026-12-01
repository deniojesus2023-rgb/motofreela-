import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/**
 * Código de indicação do MotoFreela Indica guardado por 30 dias.
 * Chega pelo link /i/{código} (o Worker grava o cookie mf_ref e redireciona para /?ref=…).
 * A empresa pode remover o código antes de concluir o cadastro.
 */
const KEY = 'mf.ref';
const TTL = 30 * 86_400_000;
const FORMAT = /^[A-Z]{2,10}-[2-9A-Z]{3}$/;

let current: { code: string; at: number } | null = null;

export const normalizeReferral = (v: string) => v.trim().toUpperCase();
export const isReferralFormat = (v: string) => FORMAT.test(normalizeReferral(v));

function fromUrlOrCookie(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search).get('ref');
  if (q && isReferralFormat(q)) return normalizeReferral(q);
  const m = /(?:^|;\s*)mf_ref=([^;]+)/.exec(document.cookie ?? '');
  const c = m?.[1] ? decodeURIComponent(m[1]) : null;
  return c && isReferralFormat(c) ? normalizeReferral(c) : null;
}

const ready = AsyncStorage.getItem(KEY)
  .then((v) => {
    const saved = v ? (JSON.parse(v) as { code: string; at: number }) : null;
    current = saved && Date.now() - saved.at < TTL ? saved : null;
    // O primeiro código registrado vale: só grava o da URL/cookie se não houver um guardado.
    const incoming = fromUrlOrCookie();
    if (incoming && !current) referral.set(incoming);
  })
  .catch(() => undefined);

export const referral = {
  ready,
  get: () => (current && Date.now() - current.at < TTL ? current.code : null),
  set(code: string) {
    current = { code: normalizeReferral(code), at: Date.now() };
    void AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => undefined);
  },
  clear() {
    current = null;
    void AsyncStorage.removeItem(KEY).catch(() => undefined);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.cookie = 'mf_ref=; Max-Age=0; Path=/; Secure; SameSite=Lax';
    }
  },
};
