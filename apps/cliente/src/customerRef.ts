import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MotoFreelaClient } from '@motofreela/db';

/**
 * Convite de cliente (Rewards · Indique e ganhe), link /r/{código}.
 * Separado do MotoFreela Indica de empresas (/i/{código}).
 * O código fica guardado por 30 dias e é registrado depois que a pessoa entra.
 */
const KEY = 'mf.rewards.ref';
const DEVICE = 'mf.device';
const TTL = 30 * 86_400_000;
export const CUSTOMER_REF_FORMAT = /^[A-Z]{2,10}-[2-9A-Z]{3}$/;

export const customerRef = {
  async get(): Promise<string | null> {
    try {
      const v = await AsyncStorage.getItem(KEY);
      const saved = v ? (JSON.parse(v) as { code: string; at: number }) : null;
      return saved && Date.now() - saved.at < TTL ? saved.code : null;
    } catch {
      return null;
    }
  },
  async set(code: string) {
    // O primeiro convite vale.
    if (await customerRef.get()) return;
    await AsyncStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() })).catch(
      () => undefined,
    );
  },
  clear: () => AsyncStorage.removeItem(KEY).catch(() => undefined),
};

/** Identificador aleatório deste aparelho (só para barrar indicações repetidas no mesmo aparelho). */
export async function deviceId(): Promise<string> {
  try {
    const v = await AsyncStorage.getItem(DEVICE);
    if (v) return v;
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    await AsyncStorage.setItem(DEVICE, id);
    return id;
  } catch {
    return '';
  }
}

export interface ClaimResult {
  ok: boolean;
  reason?: string;
  coupon?: string;
  referrer?: string;
}

/** Registra o convite guardado (uma vez). */
export async function claimCustomerRef(
  client: MotoFreelaClient,
  code?: string,
): Promise<ClaimResult | null> {
  const c = code ?? (await customerRef.get());
  if (!c) return null;
  const { data, error } = await client.rpc('customer_referral_claim', {
    p_code: c,
    p_device: await deviceId(),
  });
  await customerRef.clear();
  if (error) return { ok: false, reason: 'Não foi possível registrar o convite.' };
  const res = data as unknown as ClaimResult;
  if (res.ok && res.coupon)
    await giftStore.set({ code: res.coupon, referrer: res.referrer ?? 'Seu amigo' });
  return res;
}

/**
 * Presente de quem indicou (cupom do primeiro pedido): aparece no Início com "Resgatar e pedir"
 * e entra sozinho na sacola e no checkout até ser usado (ou a pessoa tirar o cupom).
 */
export interface Gift {
  code: string;
  referrer: string;
  /** Já viu o aviso no Início. */
  seen?: boolean;
  /** Tirou o cupom da sacola: não reaplicar sozinho. */
  dismissed?: boolean;
}

const GIFT = 'mf.rewards.presente';
let gift: Gift | null = null;
const giftListeners = new Set<() => void>();
const giftReady = AsyncStorage.getItem(GIFT)
  .then((v) => {
    gift = v ? (JSON.parse(v) as Gift) : null;
    giftListeners.forEach((l) => l());
  })
  .catch(() => undefined);

export const giftStore = {
  ready: giftReady,
  get: () => gift,
  async set(g: Gift | null) {
    gift = g;
    giftListeners.forEach((l) => l());
    if (g) await AsyncStorage.setItem(GIFT, JSON.stringify(g)).catch(() => undefined);
    else await AsyncStorage.removeItem(GIFT).catch(() => undefined);
  },
  patch(p: Partial<Gift>) {
    if (gift) void giftStore.set({ ...gift, ...p });
  },
  subscribe(l: () => void) {
    giftListeners.add(l);
    return () => {
      giftListeners.delete(l);
    };
  },
};

export function useGift(): Gift | null {
  const [g, setG] = useState<Gift | null>(gift);
  useEffect(() => {
    setG(giftStore.get());
    return giftStore.subscribe(() => setG(giftStore.get()));
  }, []);
  return g;
}
