import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatBRL, toCents } from '@motofreela/core';
import type { MotoFreelaClient } from '@motofreela/db';
import type { Point } from './orders';

/**
 * MotoFreela Food no app do cliente: tipos, fotos, sacola (uma loja por vez, salva no aparelho)
 * e leitura do cardápio. Preço e frete finais vêm sempre do servidor (`food_quote`).
 */

export const brl = (v: number | string | null | undefined) => formatBRL(toCents(Number(v ?? 0)));

/** Foto pública do Food (bucket `food`). */
export function foodPhoto(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/food/${path}`;
}

export interface FoodOption {
  id: string;
  name: string;
  price_delta: number;
  is_available: boolean;
  position: number;
}
export interface FoodGroup {
  id: string;
  name: string;
  required: boolean;
  min: number;
  max: number;
  position: number;
  menu_options: FoodOption[];
}
export interface FoodItem {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  photo_path: string | null;
  price: number;
  promo_price: number | null;
  is_available: boolean;
  is_featured: boolean;
  position: number;
  tags: string[];
  menu_option_groups: FoodGroup[];
}
export interface FoodCategory {
  id: string;
  name: string;
  position: number;
}
export interface FoodStore {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string | null;
  logo_path: string | null;
  cover_path: string | null;
  rating_avg: number;
  rating_count: number;
  min_order: number;
  prep_time_min: number;
  is_demo: boolean;
  delivery_fee_rule: { mode: 'distancia' | 'fixa'; fixed?: number; free_above?: number };
  opening_hours: { dow: number; open: string; close: string }[];
  is_open: boolean;
}
/** Linha da vitrine (`food_restaurants`). */
export interface FoodListing extends Pick<
  FoodStore,
  | 'id'
  | 'slug'
  | 'name'
  | 'category'
  | 'description'
  | 'logo_path'
  | 'cover_path'
  | 'rating_avg'
  | 'rating_count'
  | 'min_order'
  | 'prep_time_min'
  | 'is_demo'
> {
  open_now: boolean;
  free_above: number | null;
  delivery: { distance_km: number | null; fee: number | null; eta_min: number };
}

export const basePrice = (i: Pick<FoodItem, 'price' | 'promo_price'>) =>
  i.promo_price != null && i.promo_price < i.price ? i.promo_price : i.price;

export const etaLabel = (min: number) => `${Math.max(10, min - 5)}–${min + 5} min`;
export const ratingLabel = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')} mil` : String(n);

/** Hoje: "Aberto até 23h", ou quando abre. */
export function hoursLabel(
  s: Pick<FoodStore, 'opening_hours' | 'is_open'>,
  openNow: boolean,
): string {
  const now = new Date();
  const today = s.opening_hours.find((h) => h.dow === now.getDay());
  const hh = (t: string) => t.replace(':00', 'h').replace(':', 'h');
  if (openNow) return today ? `Aberto até ${hh(today.close)}` : 'Aberto agora';
  if (!s.is_open) return 'Fechado agora';
  return today ? `Abre às ${hh(today.open)}` : 'Fechado hoje';
}

/** Cardápio completo de uma loja pela URL amigável (funciona sem login: cardápio online). */
export function useMenu(client: MotoFreelaClient, slug: string | undefined) {
  const [store, setStore] = useState<FoodStore | null | undefined>(undefined);
  const [cats, setCats] = useState<FoodCategory[]>([]);
  const [items, setItems] = useState<FoodItem[]>([]);
  const load = useCallback(async () => {
    if (!slug) return;
    const { data } = await client
      .from('restaurants')
      .select(
        'id, slug, name, category, description, logo_path, cover_path, rating_avg, rating_count, min_order, prep_time_min, is_demo, delivery_fee_rule, opening_hours, is_open',
      )
      .eq('slug', slug)
      .maybeSingle();
    if (!data) return setStore(null);
    const [c, i] = await Promise.all([
      client
        .from('menu_categories')
        .select('id, name, position')
        .eq('restaurant_id', data.id)
        .order('position'),
      client
        .from('menu_items')
        .select(
          'id, category_id, name, description, photo_path, price, promo_price, is_available, is_featured, position, tags, menu_option_groups(id, name, required, min, max, position, menu_options(id, name, price_delta, is_available, position))',
        )
        .eq('restaurant_id', data.id)
        .order('position'),
    ]);
    setCats(c.data ?? []);
    setItems(
      ((i.data ?? []) as unknown as FoodItem[]).map((it) => ({
        ...it,
        menu_option_groups: [...it.menu_option_groups]
          .sort((a, b) => a.position - b.position)
          .map((g) => ({
            ...g,
            menu_options: [...g.menu_options].sort((a, b) => a.position - b.position),
          })),
      })),
    );
    setStore(data as unknown as FoodStore);
  }, [client, slug]);
  useEffect(() => {
    void load();
  }, [load]);
  return { store, cats, items, reload: load };
}

// ─── Sacola ─────────────────────────────────────────────────────────────────

export interface BagLine {
  key: string;
  item_id: string;
  name: string;
  photo_path: string | null;
  qty: number;
  option_ids: string[];
  /** "Ao ponto · bacon" */
  options_label: string;
  /** Estimativa local; o servidor confere. */
  unit_price: number;
  notes?: string;
}
export interface Bag {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    logo_path: string | null;
    prep_time_min: number;
  } | null;
  lines: BagLine[];
  notes: string;
  coupon: string;
  dropoff: Point | null;
  payment: 'pix' | 'cartao' | 'dinheiro';
  /** Prêmio do Rewards aplicado (no lugar do cupom). */
  redemption: { id: string; name: string; code: string } | null;
  /** Usar o máximo de pontos permitido neste pedido. */
  usePoints: boolean;
  /** Aplicar a entrega grátis do nível, quando houver. */
  tierDelivery: boolean;
  checkout?: { customerId: string; fingerprint: string; key: string };
}

const KEY = 'mf.food.sacola';
const empty = (): Bag => ({
  restaurant: null,
  lines: [],
  notes: '',
  coupon: '',
  dropoff: null,
  payment: 'pix',
  redemption: null,
  usePoints: false,
  tierDelivery: true,
});
let bag: Bag = empty();
const listeners = new Set<() => void>();
const emit = () => {
  listeners.forEach((l) => l());
  void AsyncStorage.setItem(KEY, JSON.stringify(bag)).catch(() => undefined);
};
const hydration = AsyncStorage.getItem(KEY)
  .then((v) => {
    if (!v) return;
    bag = { ...empty(), ...(JSON.parse(v) as Bag) };
    listeners.forEach((l) => l());
  })
  .catch(() => undefined);

export const bagStore = {
  hydrated: hydration,
  get: () => bag,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** Adiciona; se for de outra loja, devolve false (a tela pergunta antes de limpar). */
  add(
    restaurant: NonNullable<Bag['restaurant']>,
    line: Omit<BagLine, 'key'>,
    replace = false,
  ): boolean {
    if (bag.restaurant && bag.restaurant.id !== restaurant.id && bag.lines.length && !replace)
      return false;
    const base =
      bag.restaurant?.id === restaurant.id
        ? bag
        : {
            ...empty(),
            dropoff: bag.dropoff,
            payment: bag.payment,
            // Cupom/prêmio escolhido antes de abrir uma loja continua valendo.
            coupon: bag.restaurant ? '' : bag.coupon,
            redemption: bag.restaurant ? null : bag.redemption,
          };
    const key = `${line.item_id}|${[...line.option_ids].sort().join(',')}|${line.notes ?? ''}`;
    const same = base.lines.find((l) => l.key === key);
    const lines = same
      ? base.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(50, l.qty + line.qty) } : l))
      : [...base.lines, { ...line, key }];
    bag = { ...base, restaurant, lines };
    emit();
    return true;
  },
  setQty(key: string, qty: number) {
    const lines =
      qty <= 0
        ? bag.lines.filter((l) => l.key !== key)
        : bag.lines.map((l) => (l.key === key ? { ...l, qty } : l));
    bag = {
      ...bag,
      lines,
      restaurant: lines.length ? bag.restaurant : null,
      coupon: lines.length ? bag.coupon : '',
    };
    emit();
  },
  set(patch: Partial<Bag>) {
    bag = { ...bag, ...patch };
    emit();
  },
  /** Persist before the RPC; a restart after an ambiguous response reuses the same key. */
  async prepareCheckout(customerId: string, body: object, expected: Bag, allowNew: boolean) {
    const fingerprint = await digestStringAsync(CryptoDigestAlgorithm.SHA256, JSON.stringify(body));
    if (bag !== expected) throw new Error('A sacola mudou.');
    const previous = bag.checkout;
    const same = previous?.customerId === customerId && previous.fingerprint === fingerprint;
    if (!same && !allowNew) throw new Error('Revise o pedido antes de confirmar.');
    const key = same ? previous.key : randomUUID();
    const snapshot = { ...bag, checkout: { customerId, fingerprint, key } };
    bag = snapshot;
    const persisted = AsyncStorage.setItem(KEY, JSON.stringify(snapshot));
    listeners.forEach((l) => l());
    await persisted;
    return { key, snapshot };
  },
  clear() {
    bag = { ...empty(), dropoff: bag.dropoff, payment: bag.payment };
    emit();
  },
};

export function useBag(): Bag {
  return useSyncExternalStore(bagStore.subscribe, bagStore.get, bagStore.get);
}

export const bagCount = (b: Bag) => b.lines.reduce((s, l) => s + l.qty, 0);
export const bagSubtotal = (b: Bag) => b.lines.reduce((s, l) => s + l.unit_price * l.qty, 0);
/** Formato que o servidor recebe. */
export const bagItems = (b: Bag) =>
  b.lines.map((l) => ({
    item_id: l.item_id,
    qty: l.qty,
    option_ids: l.option_ids,
    notes: l.notes ?? null,
  }));

export interface FoodQuote {
  lines: { item_id: string; name: string; qty: number; unit_price: number; line_total: number }[];
  subtotal: number;
  delivery_fee: number | null;
  delivery_discount: number;
  discount_coupon: number;
  discount_points?: number;
  total: number | null;
  coupon: { id?: string; code?: string; error?: string; description?: string } | null;
  redemption?: { id?: string; code?: string; name?: string; type?: string; error?: string } | null;
  rewards?: QuoteRewards | null;
  min_order: number;
  below_min: boolean;
  open_now: boolean;
  distance_km: number | null;
  out_of_area: boolean;
  eta_min: number;
}

export interface QuoteRewards {
  balance: number;
  tier: string;
  multiplier: number;
  earn: number;
  max_points: number;
  min_points: number;
  cents_per_point: number;
  points_used: number;
  points_error: string | null;
  tier_delivery: {
    tier: string;
    quota: number | null;
    used: number;
    min_order: number | null;
    eligible: boolean;
    applied: boolean;
  };
}

/** Pontos pedidos ao servidor quando "Usar pontos" está ligado: ele limita ao máximo permitido. */
export const ALL_POINTS = 1_000_000;

/** Parâmetros de Rewards da cotação/pedido a partir da sacola. */
export const bagRewardsArgs = (b: Bag, withPoints: boolean) => ({
  p_redemption: b.redemption?.id ?? undefined,
  p_points: withPoints && b.usePoints ? ALL_POINTS : undefined,
  p_tier_delivery: b.tierDelivery,
});

/** Quem saiu do cardápio online para entrar volta para a sacola depois do login. */
const INTENT = 'mf.food.checkout';
let intent = false;
void AsyncStorage.getItem(INTENT)
  .then((v) => {
    intent = v === '1';
  })
  .catch(() => undefined);
export const foodCheckoutIntent = {
  get: () => intent,
  set() {
    intent = true;
    void AsyncStorage.setItem(INTENT, '1').catch(() => undefined);
  },
  clear() {
    intent = false;
    void AsyncStorage.removeItem(INTENT).catch(() => undefined);
  },
};

export const FOOD_STATUS: Record<
  string,
  { label: string; tone: 'warning' | 'success' | 'neutral' | 'error' | 'limeSoft' }
> = {
  novo: { label: 'Aguardando a loja', tone: 'warning' },
  aceito: { label: 'Confirmado', tone: 'limeSoft' },
  em_preparo: { label: 'Em preparo', tone: 'limeSoft' },
  pronto: { label: 'Pronto', tone: 'limeSoft' },
  coletado: { label: 'Saiu para entrega', tone: 'limeSoft' },
  em_transito: { label: 'Saiu para entrega', tone: 'limeSoft' },
  entregue: { label: 'Entregue', tone: 'success' },
  recusado: { label: 'Não aceito pela loja', tone: 'error' },
  cancelado: { label: 'Cancelado', tone: 'neutral' },
};
