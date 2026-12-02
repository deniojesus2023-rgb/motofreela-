'use client';

import { useCallback, useEffect, useState, type DragEvent } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, GripVertical, ImageOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { formatBRL, toCents } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { canEdit, useCurrentRestaurant } from '@/lib/restaurant';
import { photoUrl } from '@/lib/media';
import { cn } from '@/lib/utils';

interface Item {
  id: string;
  category_id: string | null;
  name: string;
  price: number;
  promo_price: number | null;
  photo_path: string | null;
  is_available: boolean;
  is_featured: boolean;
  position: number;
}
interface Category {
  id: string;
  name: string;
  position: number;
}

const brl = (v: number) => formatBRL(toCents(Number(v)));

/** Move o elemento de `from` para `to` numa cópia da lista. */
function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  return next;
}

/** 21e · Meus produtos: categorias, produtos, esgotado e reordenação (arrastar ou setas). */
export default function Cardapio() {
  const { client } = useAuth();
  const r = useCurrentRestaurant();
  const editor = canEdit(r);
  const [cats, setCats] = useState<Category[] | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [catDialog, setCatDialog] = useState<{ id?: string; name: string } | null>(null);
  const [delCat, setDelCat] = useState<Category | null>(null);
  const [drag, setDrag] = useState<{ kind: 'cat' | 'item'; id: string } | null>(null);

  const load = useCallback(async () => {
    const [c, i] = await Promise.all([
      client
        .from('menu_categories')
        .select('id, name, position')
        .eq('restaurant_id', r.id)
        .order('position'),
      client
        .from('menu_items')
        .select(
          'id, category_id, name, price, promo_price, photo_path, is_available, is_featured, position',
        )
        .eq('restaurant_id', r.id)
        .order('position'),
    ]);
    if (c.error || i.error) return setError('Não foi possível carregar o cardápio.');
    setCats(c.data ?? []);
    setItems((i.data as Item[]) ?? []);
  }, [client, r.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setError(null);
    const { error: e } = await fn();
    if (e) setError(rpcMessage(e as never));
    await load();
  };

  const toggle = (it: Item) => {
    setItems((list) =>
      list.map((x) => (x.id === it.id ? { ...x, is_available: !x.is_available } : x)),
    );
    void run(() =>
      client.rpc('restaurant_set_available', {
        p_kind: 'produto',
        p_id: it.id,
        p_available: !it.is_available,
      }),
    );
  };

  const saveCatOrder = (next: Category[]) => {
    setCats(next);
    void run(() =>
      client.rpc('restaurant_reorder', {
        p_restaurant: r.id,
        p_kind: 'categorias',
        p_ids: next.map((c) => c.id),
      }),
    );
  };
  const saveItemOrder = (catId: string | null, next: Item[]) => {
    setItems((all) => [...all.filter((x) => x.category_id !== catId), ...next]);
    void run(() =>
      client.rpc('restaurant_reorder', {
        p_restaurant: r.id,
        p_kind: 'produtos',
        p_ids: next.map((x) => x.id),
      }),
    );
  };

  const saveCategory = async () => {
    if (!catDialog) return;
    const name = catDialog.name.trim();
    if (!name) return setError('Dê um nome para a categoria.');
    const res = catDialog.id
      ? await client.from('menu_categories').update({ name }).eq('id', catDialog.id)
      : await client
          .from('menu_categories')
          .insert({ restaurant_id: r.id, name, position: (cats?.length ?? 0) + 1 });
    if (res.error) return setError(rpcMessage(res.error));
    setCatDialog(null);
    await load();
  };

  const removeCategory = async () => {
    if (!delCat) return;
    const res = await client.from('menu_categories').delete().eq('id', delCat.id);
    setDelCat(null);
    if (res.error) return setError(rpcMessage(res.error));
    await load();
  };

  const groups: { cat: Category | null; list: Item[] }[] = [
    ...(cats ?? []).map((c) => ({ cat: c, list: items.filter((i) => i.category_id === c.id) })),
    ...(items.some((i) => !i.category_id)
      ? [{ cat: null, list: items.filter((i) => !i.category_id) }]
      : []),
  ];

  const onDrop = (e: DragEvent, kind: 'cat' | 'item', targetId: string, list: { id: string }[]) => {
    e.preventDefault();
    if (!drag || drag.kind !== kind || drag.id === targetId) return setDrag(null);
    const from = list.findIndex((x) => x.id === drag.id);
    const to = list.findIndex((x) => x.id === targetId);
    setDrag(null);
    if (from < 0 || to < 0) return;
    if (kind === 'cat') saveCatOrder(move(cats ?? [], from, to));
    else {
      const it = items.find((x) => x.id === drag.id);
      saveItemOrder(it?.category_id ?? null, move(list as Item[], from, to));
    }
  };

  return (
    <Page>
      <PageHeader
        title="Cardápio"
        subtitle={
          editor ? 'Produtos por categoria. Arraste para reordenar.' : 'Marque o que acabou hoje.'
        }
        actions={
          editor ? (
            <>
              <Button variant="secondary" onClick={() => setCatDialog({ name: '' })}>
                <Plus /> Categoria
              </Button>
              <Button asChild>
                <Link href="/produto/">
                  <Plus /> Novo produto
                </Link>
              </Button>
            </>
          ) : undefined
        }
      />
      <ErrorNote message={error} />

      {cats === null ? (
        <Skeleton className="h-80" />
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Plus />}
            title="Seu cardápio está vazio"
            description="Crie uma categoria (ex.: Lanches, Bebidas) e cadastre os produtos com foto e preço."
            action={
              editor ? (
                <Button onClick={() => setCatDialog({ name: '' })}>Criar categoria</Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        groups.map(({ cat, list }, ci) => (
          <section
            key={cat?.id ?? 'sem'}
            className={cn(
              'flex flex-col gap-2 rounded-2xl',
              drag?.kind === 'cat' && 'outline-dashed outline-1 outline-hairline',
            )}
            onDragOver={(e) => cat && drag?.kind === 'cat' && e.preventDefault()}
            onDrop={(e) => cat && onDrop(e, 'cat', cat.id, cats ?? [])}
          >
            <div className="flex items-center gap-2">
              {editor && cat ? (
                <span
                  draggable
                  onDragStart={() => setDrag({ kind: 'cat', id: cat.id })}
                  onDragEnd={() => setDrag(null)}
                  className="cursor-grab text-fg-tertiary"
                  aria-hidden
                >
                  <GripVertical className="size-4" />
                </span>
              ) : null}
              <h2 className="flex-1 text-caption font-semibold uppercase tracking-[0.06em] text-fg-secondary">
                {cat?.name ?? 'Sem categoria'} · {list.length}
              </h2>
              {editor && cat ? (
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Subir ${cat.name}`}
                    disabled={ci === 0}
                    onClick={() => saveCatOrder(move(cats ?? [], ci, ci - 1))}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Descer ${cat.name}`}
                    disabled={ci >= (cats?.length ?? 0) - 1}
                    onClick={() => saveCatOrder(move(cats ?? [], ci, ci + 1))}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Renomear ${cat.name}`}
                    onClick={() => setCatDialog({ id: cat.id, name: cat.name })}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Excluir ${cat.name}`}
                    onClick={() => setDelCat(cat)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ) : null}
            </div>
            <Card className="flex flex-col p-0">
              {list.length === 0 ? (
                <div className="flex items-center justify-between gap-3 px-4 py-4 text-sm text-fg-secondary">
                  Nenhum produto nesta categoria.
                  {editor && cat ? (
                    <Button asChild size="sm" variant="secondary">
                      <Link href={`/produto/?categoria=${cat.id}`}>
                        <Plus /> Produto
                      </Link>
                    </Button>
                  ) : null}
                </div>
              ) : (
                list.map((it, ii) => (
                  <div
                    key={it.id}
                    draggable={editor}
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDrag({ kind: 'item', id: it.id });
                    }}
                    onDragEnd={() => setDrag(null)}
                    onDragOver={(e) => drag?.kind === 'item' && e.preventDefault()}
                    onDrop={(e) => {
                      e.stopPropagation();
                      onDrop(e, 'item', it.id, list);
                    }}
                    className={cn(
                      'flex items-center gap-3 px-4 py-3',
                      ii > 0 && 'border-t border-[#F0F2EE]',
                      drag?.id === it.id && 'opacity-50',
                    )}
                  >
                    {editor ? (
                      <GripVertical
                        className="size-4 shrink-0 cursor-grab text-fg-tertiary"
                        aria-hidden
                      />
                    ) : null}
                    {photoUrl(it.photo_path) ? (
                      <img
                        src={photoUrl(it.photo_path)!}
                        alt=""
                        className="size-[52px] shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <span
                        className="grid size-[52px] shrink-0 place-items-center rounded-xl bg-fill text-fg-tertiary"
                        title="Sem foto"
                      >
                        <ImageOff className="size-5" strokeWidth={1.6} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'truncate text-sm font-semibold',
                            !it.is_available && 'text-fg-secondary',
                          )}
                        >
                          {it.name}
                        </span>
                        {it.is_featured ? <Badge tone="limeSoft">Destaque</Badge> : null}
                      </div>
                      <div className="text-sm text-fg-secondary">
                        {it.promo_price != null ? (
                          <>
                            <span className="font-semibold text-fg">{brl(it.promo_price)}</span>{' '}
                            <s>{brl(it.price)}</s>
                          </>
                        ) : (
                          brl(it.price)
                        )}
                        {!it.is_available ? (
                          <span className="font-semibold text-warning-fg"> · esgotado</span>
                        ) : null}
                      </div>
                    </div>
                    <label className="flex shrink-0 cursor-pointer items-center gap-2 text-caption font-semibold text-fg-secondary">
                      <span className="hidden sm:inline">
                        {it.is_available ? 'Disponível' : 'Esgotado'}
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        checked={it.is_available}
                        onChange={() => toggle(it)}
                        aria-label={`${it.name} disponível`}
                        className="peer sr-only"
                      />
                      <span className="relative h-7 w-12 rounded-full bg-fill transition-colors peer-checked:bg-graphite peer-focus-visible:outline peer-focus-visible:outline-2 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:left-6 peer-checked:after:bg-lime" />
                    </label>
                    {editor ? (
                      <Button asChild size="icon" variant="ghost" aria-label={`Editar ${it.name}`}>
                        <Link href={`/produto/?id=${it.id}`}>
                          <Pencil />
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </Card>
          </section>
        ))
      )}

      <Dialog
        open={catDialog !== null}
        onOpenChange={(o) => !o && setCatDialog(null)}
        title={catDialog?.id ? 'Renomear categoria' : 'Nova categoria'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCatDialog(null)}>
              Voltar
            </Button>
            <Button onClick={() => void saveCategory()}>Salvar</Button>
          </>
        }
      >
        <Input
          label="Nome"
          value={catDialog?.name ?? ''}
          maxLength={40}
          placeholder="Ex.: Lanches, Pizzas, Bebidas"
          onChange={(e) => setCatDialog((d) => (d ? { ...d, name: e.target.value } : d))}
          onKeyDown={(e) => e.key === 'Enter' && void saveCategory()}
          autoFocus
        />
      </Dialog>
      <Dialog
        open={delCat !== null}
        onOpenChange={(o) => !o && setDelCat(null)}
        title={`Excluir ${delCat?.name ?? ''}?`}
        description="Os produtos desta categoria não são apagados: ficam em “Sem categoria” até você mover."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDelCat(null)}>
              Voltar
            </Button>
            <Button variant="danger" onClick={() => void removeCategory()}>
              Excluir
            </Button>
          </>
        }
      />
    </Page>
  );
}
