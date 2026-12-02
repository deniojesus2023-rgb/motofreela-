import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import type { IconName } from '@motofreela/ui/native';

export interface RewardTierInfo {
  id: string;
  name: string;
  multiplier: number;
  color: string | null;
  points_expire: boolean;
  free_deliveries_month: number | null;
  free_delivery_min_order: number | null;
  benefits: string[];
  min_points_12m: number;
}

export interface RewardCoupon {
  code: string;
  type: 'frete' | 'valor' | 'percentual';
  value: number;
  min_order: number;
  ends_at: string | null;
  description: string | null;
  restaurant: string | null;
  /** Cupom só do nível da pessoa (aba Exclusivos). */
  exclusive?: boolean;
  first_order_only?: boolean;
}

export interface MyRewards {
  balance: number;
  pending: number;
  lifetime: number;
  points_12m: number;
  expiring_30d: number;
  tier: RewardTierInfo;
  next_tier: { name: string; min_points_12m: number; multiplier: number } | null;
  next_prize: { id: string; name: string; points_cost: number; photo_path: string | null } | null;
  /** Custo do prêmio que o saldo já cobre (base do anel). */
  prev_prize_cost?: number;
  /** Prêmio mais barato do catálogo. */
  min_prize_cost?: number | null;
  rule: {
    version: string;
    points_per_real: number;
    expiry_months: number;
    cents_per_point: number;
    min_points_redeem: number;
    max_points_pct_order: number;
  };
  coupons: RewardCoupon[];
}

export type LedgerKind = 'recebido' | 'usado' | 'pendente' | 'expirado' | 'estorno' | 'ajuste';

export interface LedgerRow {
  id: number;
  kind: LedgerKind;
  amount: number;
  source: string;
  ref_id: string | null;
  description: string;
  expires_at: string | null;
  created_at: string;
}

export const pts = (n: number) => Math.round(n).toLocaleString('pt-BR');

/** 1,25× (multiplicador do nível). */
export const multLabel = (m: number) => `${String(Number(m)).replace('.', ',')}×`;

/** Valor dos pontos em reais (regra em vigor). */
export const ptsMoney = (n: number, centsPerPoint: number) =>
  ((n * centsPerPoint) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Resumo do Rewards; recarrega ao voltar para a tela. */
export function useMyRewards() {
  const { client, status } = useAuth();
  const [data, setData] = useState<MyRewards | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    if (status !== 'logado') return;
    const { data: d, error: e } = await client.rpc('my_rewards');
    if (e) setError(true);
    else {
      setError(false);
      setData(d as unknown as MyRewards);
    }
  }, [client, status]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { data, error, reload: load };
}

/** Lançamentos do extrato, mais novos primeiro. Pendentes que já saíram (−N) não aparecem. */
export function useLedger(limit = 100) {
  const { client, profile } = useAuth();
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await client
      .from('reward_ledger')
      .select('id, kind, amount, source, ref_id, description, expires_at, created_at')
      .eq('profile_id', profile.id)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit);
    setRows(visibleLedger((data as LedgerRow[]) ?? []));
  }, [client, profile, limit]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return rows;
}

/**
 * O extrato guarda pendente +N e, depois, pendente −N (quando entrega ou cancela).
 * Para a pessoa, um pedido pendente que já foi resolvido some da lista: fica só o "recebido".
 */
export function visibleLedger(rows: LedgerRow[]): LedgerRow[] {
  const closed = new Set(
    rows.filter((r) => r.kind === 'pendente' && r.amount < 0).map((r) => r.ref_id),
  );
  return rows.filter((r) => r.kind !== 'pendente' || (r.amount > 0 && !closed.has(r.ref_id)));
}

export type LedgerStatus = 'recebido' | 'usado' | 'pendente' | 'expirado';

export const statusOf = (r: LedgerRow): LedgerStatus =>
  r.kind === 'pendente'
    ? 'pendente'
    : r.kind === 'expirado'
      ? 'expirado'
      : r.amount < 0
        ? 'usado'
        : 'recebido';

export const STATUS_LABEL: Record<LedgerStatus, string> = {
  recebido: 'Recebido',
  usado: 'Usado',
  pendente: 'Pendente',
  expirado: 'Expirado',
};

const SOURCE_ICON: Record<string, IconName> = {
  pedido_food: 'UtensilsCrossed',
  entrega: 'Bike',
  missao: 'Flag',
  indicacao: 'UserPlus',
  resgate: 'Gift',
  checkout: 'Coins',
  admin: 'BadgeCheck',
  expiracao: 'Hourglass',
};

export const ledgerIcon = (r: LedgerRow): IconName =>
  r.kind === 'expirado' ? 'Hourglass' : (SOURCE_ICON[r.source] ?? 'Coins');

/** "Hoje, 19:52" · "Ontem" · "27/11". */
export function ledgerDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(x);
  const time = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(d);
  if (day(d) === day(now)) return `Hoje, ${time}`;
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return `Ontem, ${time}`;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(d);
}

/**
 * Progresso até o próximo prêmio, medido do prêmio anterior (o que o saldo já cobre) até o próximo.
 * pct em 0–100; ring em 0–1. Saldo que já cobre o prêmio: anel cheio e "Você já pode resgatar".
 */
export function nextPrizeProgress(r: MyRewards) {
  const p = r.next_prize;
  if (!p)
    return {
      pct: 0,
      ring: 0,
      text: 'O catálogo de prêmios abre em breve',
      name: null,
      missing: 0,
      can: false,
    };
  const can = r.balance >= p.points_cost;
  const base = Math.min(r.prev_prize_cost ?? 0, p.points_cost);
  const ring = can
    ? 1
    : r.balance <= 0
      ? 0
      : Math.max(0, Math.min(1, (r.balance - base) / Math.max(1, p.points_cost - base)));
  const missing = Math.max(0, p.points_cost - r.balance);
  const text = can
    ? `Você já pode resgatar ${p.name}`
    : `Faltam ${pts(missing)} pts para ${p.name}`;
  return { pct: Math.round(ring * 100), ring, text, name: p.name, missing, can };
}

/** Benefício do nível: "Título|Explicação" (a explicação é opcional). */
export function splitBenefit(b: string) {
  const [title, ...rest] = b.split('|');
  return { title: (title ?? '').trim(), detail: rest.join('|').trim() || null };
}

const ddmm = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));

/** Cupom no formato de ticket (27a/27d): canhoto com valor e unidade, título, validade e condição. */
export function couponTicket(c: RewardCoupon) {
  const value =
    c.type === 'frete'
      ? 'FRETE'
      : c.type === 'percentual'
        ? `${Number(c.value).toLocaleString('pt-BR')}%`
        : `R$ ${Number(c.value).toLocaleString('pt-BR')}`;
  const unit = c.type === 'frete' ? 'GRÁTIS' : 'OFF';
  const title =
    c.description ??
    (c.restaurant
      ? `${value === 'FRETE' ? 'Entrega grátis' : `${value} off`} na ${c.restaurant}`
      : c.code);
  const parts = [
    c.ends_at ? `Válido até ${ddmm(c.ends_at)}` : 'Sem prazo',
    Number(c.min_order) > 0
      ? `pedido mín. R$ ${Number(c.min_order).toLocaleString('pt-BR')}`
      : null,
  ].filter(Boolean);
  return { value, unit, title, meta: parts.join(' · ') };
}

/** Cupom no formato do cartão "Benefícios disponíveis" (valor à esquerda, título e detalhe). */
export function couponCard(c: RewardCoupon) {
  const v =
    c.type === 'frete'
      ? 'Frete grátis'
      : c.type === 'percentual'
        ? `${Number(c.value)}%`
        : `R$ ${Number(c.value).toLocaleString('pt-BR')}`;
  const until = c.ends_at
    ? ` · até ${new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(c.ends_at))}`
    : '';
  const min =
    Number(c.min_order) > 0
      ? `Pedido mínimo R$ ${Number(c.min_order).toLocaleString('pt-BR')}`
      : c.code;
  return {
    v,
    t: c.restaurant ?? c.description ?? c.code,
    d: `${min}${until}`,
  };
}

export interface Redemption {
  id: string;
  code: string;
  points: number;
  created_at: string;
  expires_at: string;
  status: 'ativo' | 'usado' | 'expirado' | 'cancelado';
  used_at: string | null;
  prize_id: string;
  name: string;
  category: 'comida' | 'entregas' | 'cupons' | 'produtos';
  photo_path: string | null;
  partner: string | null;
  restaurant_slug: string | null;
  benefit: { type?: 'frete' | 'valor' | 'item'; value?: number; min_order?: number } | null;
}

/** Prêmios resgatados (ativos primeiro). */
export function useRedemptions() {
  const { client, status } = useAuth();
  const [rows, setRows] = useState<Redemption[] | null>(null);
  const load = useCallback(async () => {
    if (status !== 'logado') return;
    const { data } = await client.rpc('my_redemptions');
    setRows((data as unknown as Redemption[]) ?? []);
  }, [client, status]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { rows, reload: load };
}

/** Prêmios ativos que valem no Food (entrega, desconto ou produto desta loja). */
export function useFoodPrizes(open: boolean, restaurantId: string | undefined) {
  const { client, status } = useAuth();
  const [rows, setRows] = useState<Redemption[]>([]);
  useEffect(() => {
    if (!open || status !== 'logado') return;
    let alive = true;
    void (async () => {
      const [{ data }, slug] = await Promise.all([
        client.rpc('my_redemptions'),
        restaurantId
          ? client
              .from('restaurants')
              .select('slug')
              .eq('id', restaurantId)
              .maybeSingle()
              .then((r) => r.data?.slug ?? null)
          : Promise.resolve(null),
      ]);
      if (!alive) return;
      const list = ((data as unknown as Redemption[]) ?? []).filter(
        (r) =>
          r.status === 'ativo' &&
          (r.benefit?.type === 'frete' ||
            r.benefit?.type === 'valor' ||
            (r.benefit?.type === 'item' && r.restaurant_slug === slug)),
      );
      setRows(list);
    })();
    return () => {
      alive = false;
    };
  }, [client, status, open, restaurantId]);
  return rows;
}

export interface Prize {
  id: string;
  category: 'comida' | 'entregas' | 'cupons' | 'produtos';
  name: string;
  partner_name: string | null;
  description: string | null;
  photo_path: string | null;
  points_cost: number;
  conditions: string[];
  validity_days: number;
  stock: number | null;
  restaurant: { name: string } | null;
}

export const PRIZE_SELECT =
  'id, category, name, partner_name, description, photo_path, points_cost, conditions, validity_days, stock, restaurant:restaurants(name)';

export const CATEGORY_LABEL: Record<Prize['category'], string> = {
  comida: 'Comida',
  entregas: 'Entregas',
  cupons: 'Cupons',
  produtos: 'Produtos',
};
