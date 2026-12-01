import { useCallback, useEffect, useState } from 'react';
import { Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { Tables } from '@motofreela/db';
import { supabase } from './supabase';

export type PublicPage = Tables<'courier_public_pages'>;

/**
 * Endereço da página pública. Enquanto não houver o domínio motofreela.com.br,
 * usa o endereço do app cliente (EXPO_PUBLIC_PUBLIC_URL troca sem mudar código).
 */
export const PUBLIC_URL = (
  process.env.EXPO_PUBLIC_PUBLIC_URL || 'https://motofreela-cliente.deniojesus2023.workers.dev'
).replace(/\/$/, '');
export const PUBLIC_HOST = PUBLIC_URL.replace(/^https?:\/\//, '');
export const pageUrl = (slug: string, src?: 'qr' | 'cartao') =>
  `${PUBLIC_URL}/p/${slug}${src ? `?src=${src}` : ''}`;

export const SERVICE_OPTIONS = [
  { id: 'avulsa', label: 'Entrega avulsa' },
  { id: 'turno', label: 'Turno' },
  { id: 'agendada', label: 'Agendada' },
  { id: 'recorrente', label: 'Recorrente' },
] as const;

/** "Rafael Entregas" → "rafael-entregas" (mesma regra do banco). */
export const toSlug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

/** Página do parceiro logado (null = ainda não criou). */
export function useMyPage(courierId: string | undefined) {
  const [page, setPage] = useState<PublicPage | null | undefined>(undefined);
  const reload = useCallback(async () => {
    if (!courierId) return;
    const { data } = await supabase
      .from('courier_public_pages')
      .select('*')
      .eq('courier_id', courierId)
      .maybeSingle();
    setPage(data ?? null);
  }, [courierId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { page, reload };
}

export interface PageStats {
  views: number;
  views_prev: number;
  requests: number;
  requests_prev: number;
  completed: number;
  earnings: number;
}

export function usePageStats(days: number) {
  const [stats, setStats] = useState<PageStats | null>(null);
  useEffect(() => {
    setStats(null);
    void supabase
      .rpc('my_page_stats', { p_days: days })
      .then(({ data }) => setStats((data as unknown as PageStats) ?? null));
  }, [days]);
  return stats;
}

/** "+18%" / "+4" / "" comparando com o período anterior. */
export function deltaPct(now: number, prev: number): string {
  if (!prev) return now ? 'novo' : '';
  const p = Math.round(((now - prev) / prev) * 100);
  return `${p >= 0 ? '+' : ''}${p}%`;
}
export const deltaAbs = (now: number, prev: number) =>
  now === prev ? '' : `${now - prev > 0 ? '+' : ''}${now - prev}`;

export async function copyText(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

/** Compartilhamento nativo; no navegador sem suporte, copia o link. Devolve o que aconteceu. */
export async function shareLink(
  url: string,
  message: string,
): Promise<'compartilhado' | 'copiado' | 'cancelado'> {
  try {
    if (Platform.OS === 'web') {
      const nav = globalThis.navigator as Navigator | undefined;
      if (nav?.share) {
        await nav.share({ title: 'MotoFreela', text: message, url });
        return 'compartilhado';
      }
      return (await copyText(url)) ? 'copiado' : 'cancelado';
    }
    const r = await Share.share({ message: `${message} ${url}`, url });
    return r.action === Share.dismissedAction ? 'cancelado' : 'compartilhado';
  } catch {
    return (await copyText(url)) ? 'copiado' : 'cancelado';
  }
}

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Resumo da agenda semanal: "Seg a sáb · 08h–23h". */
export function availabilitySummary(
  rows: { weekday: number | null; start_time: string; end_time: string; kind: string }[],
): string {
  const week = rows.filter((r) => r.weekday != null && r.kind === 'disponivel');
  if (!week.length) return 'Defina na Agenda';
  const days = [...new Set(week.map((r) => r.weekday!))].sort();
  const start = week
    .map((r) => r.start_time)
    .sort()[0]!
    .slice(0, 2);
  const end = week
    .map((r) => r.end_time)
    .sort()
    .reverse()[0]!
    .slice(0, 2);
  const contiguous = days.every((d, i) => i === 0 || d === days[i - 1]! + 1);
  const dayText =
    days.length === 7
      ? 'Todos os dias'
      : contiguous && days.length > 2
        ? `${DAYS[days[0]!]} a ${DAYS[days[days.length - 1]!]!.toLowerCase()}`
        : days.map((d) => DAYS[d]).join(', ');
  return `${dayText} · ${start}h–${end}h`;
}
