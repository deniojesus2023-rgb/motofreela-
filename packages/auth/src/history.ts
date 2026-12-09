import { useCallback, useRef, useState } from 'react';
import type { MotoFreelaClient } from '@motofreela/db';

/** Listas de histórico que a pessoa pode limpar (só esconde para ela). */
export type HistoryKind = 'pedido' | 'food' | 'turno' | 'carteira' | 'pontos' | 'conversa';

/** Itens por página nas listas de histórico. */
export const HISTORY_PAGE = 20;

/** Tira itens do histórico da pessoa (o registro continua guardado). */
export async function hideItems(
  client: MotoFreelaClient,
  kind: HistoryKind,
  ids: (string | number)[],
): Promise<string | null> {
  if (!ids.length) return null;
  const { error } = await client.from('hidden_items').upsert(
    ids.map((id) => ({ kind, item_id: String(id) })),
    { onConflict: 'profile_id,kind,item_id', ignoreDuplicates: true },
  );
  return error ? 'Não deu para excluir agora. Tente de novo.' : null;
}

/** "Limpar histórico": esconde o que já terminou nas listas indicadas. */
export async function clearHistory(
  client: MotoFreelaClient,
  kinds: HistoryKind[],
): Promise<string | null> {
  const { error } = await client.rpc('clear_history', { p_kinds: kinds });
  return error ? 'Não deu para limpar agora. Tente de novo.' : null;
}

/** Itens escondidos e data da última limpeza (listas montadas no app, como as conversas). */
export async function fetchHidden(
  client: MotoFreelaClient,
  kind: HistoryKind,
): Promise<{ ids: Set<string>; clearedAt: string | null }> {
  const [h, c] = await Promise.all([
    client.from('hidden_items').select('item_id').eq('kind', kind),
    client.from('history_clears').select('cleared_at').eq('kind', kind).maybeSingle(),
  ]);
  return {
    ids: new Set((h.data ?? []).map((x) => x.item_id)),
    clearedAt: c.data?.cleared_at ?? null,
  };
}

/** Modo "Selecionar" das listas de histórico. */
export function useSelection<K extends string | number = string>() {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<K>>(new Set());
  const start = useCallback(() => {
    setSelected(new Set());
    setSelecting(true);
  }, []);
  const stop = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
  }, []);
  const toggle = useCallback((k: K) => {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  }, []);
  return { selecting, selected, start, stop, toggle, count: selected.size };
}

/**
 * Lista paginada: `fetchPage(from, to)` traz um pedaço (intervalo inclusivo, como `.range`).
 * `reload` volta para a primeira página; `drop` tira itens da tela sem recarregar.
 */
export function usePaged<T>(
  fetchPage: (from: number, to: number) => PromiseLike<T[] | null>,
  size = HISTORY_PAGE,
) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const my = ++seq.current;
    const page = (await fetchRef.current(0, size - 1)) ?? [];
    if (my !== seq.current) return;
    setRows(page);
    setHasMore(page.length === size);
  }, [size]);

  const loadMore = useCallback(async () => {
    if (!rows || loading) return;
    setLoading(true);
    const my = seq.current;
    const page = (await fetchRef.current(rows.length, rows.length + size - 1)) ?? [];
    setLoading(false);
    if (my !== seq.current) return;
    setRows((r) => [...(r ?? []), ...page]);
    setHasMore(page.length === size);
  }, [rows, loading, size]);

  const drop = useCallback((pred: (row: T) => boolean) => {
    setRows((r) => r?.filter((x) => !pred(x)) ?? r);
  }, []);

  return { rows, hasMore, loading, reload, loadMore, drop };
}
