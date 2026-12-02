'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { canEdit, useCurrentRestaurant } from '@/lib/restaurant';
import { brlInput, parseBrl, photoUrl, removePhoto, uploadPhoto } from '@/lib/media';

interface OptionRow {
  name: string;
  price: string;
  available: boolean;
}
interface GroupRow {
  name: string;
  required: boolean;
  min: number;
  max: number;
  options: OptionRow[];
}
interface Form {
  name: string;
  description: string;
  price: string;
  promo: string;
  category_id: string;
  is_available: boolean;
  is_featured: boolean;
  photo_path: string | null;
  groups: GroupRow[];
}

const EMPTY: Form = {
  name: '',
  description: '',
  price: '',
  promo: '',
  category_id: '',
  is_available: true,
  is_featured: false,
  photo_path: null,
  groups: [],
};

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium">
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-fill transition-colors peer-checked:bg-graphite peer-focus-visible:outline peer-focus-visible:outline-2 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:left-6 peer-checked:after:bg-lime" />
    </label>
  );
}

/** 21f · Editar produto. */
function Editor() {
  const { client } = useAuth();
  const r = useCurrentRestaurant();
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');
  const [form, setForm] = useState<Form | null>(
    id ? null : { ...EMPTY, category_id: params.get('categoria') ?? '' },
  );
  const [cats, setCats] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const originalPhoto = useRef<string | null>(null);

  const load = useCallback(async () => {
    const c = await client
      .from('menu_categories')
      .select('id, name')
      .eq('restaurant_id', r.id)
      .order('position');
    setCats(c.data ?? []);
    if (!id) return;
    const { data, error: e } = await client
      .from('menu_items')
      .select(
        'name, description, price, promo_price, category_id, is_available, is_featured, photo_path, menu_option_groups(name, required, min, max, position, menu_options(name, price_delta, is_available, position))',
      )
      .eq('id', id)
      .eq('restaurant_id', r.id)
      .maybeSingle();
    if (e || !data) return setError('Produto não encontrado.');
    const d = data as unknown as {
      name: string;
      description: string | null;
      price: number;
      promo_price: number | null;
      category_id: string | null;
      is_available: boolean;
      is_featured: boolean;
      photo_path: string | null;
      menu_option_groups: {
        name: string;
        required: boolean;
        min: number;
        max: number;
        position: number;
        menu_options: {
          name: string;
          price_delta: number;
          is_available: boolean;
          position: number;
        }[];
      }[];
    };
    originalPhoto.current = d.photo_path;
    setForm({
      name: d.name,
      description: d.description ?? '',
      price: brlInput(d.price),
      promo: brlInput(d.promo_price),
      category_id: d.category_id ?? '',
      is_available: d.is_available,
      is_featured: d.is_featured,
      photo_path: d.photo_path,
      groups: [...d.menu_option_groups]
        .sort((a, b) => a.position - b.position)
        .map((g) => ({
          name: g.name,
          required: g.required,
          min: g.min,
          max: g.max,
          options: [...g.menu_options]
            .sort((a, b) => a.position - b.position)
            .map((o) => ({
              name: o.name,
              price: brlInput(o.price_delta),
              available: o.is_available,
            })),
        })),
    });
  }, [client, id, r.id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canEdit(r)) {
    return (
      <Page>
        <PageHeader title="Editar produto" />
        <Card>Só o dono ou o gerente da loja editam produtos.</Card>
      </Page>
    );
  }
  if (!form) return <Skeleton className="h-96 max-w-[900px]" />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));
  const setGroup = (gi: number, patch: Partial<GroupRow>) =>
    set(
      'groups',
      form.groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)),
    );
  const setOption = (gi: number, oi: number, patch: Partial<OptionRow>) =>
    setGroup(gi, {
      options: form.groups[gi]!.options.map((o, i) => (i === oi ? { ...o, ...patch } : o)),
    });

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const path = await uploadPhoto(client, r.id, 'produto', file);
      if (form.photo_path && form.photo_path !== originalPhoto.current)
        await removePhoto(client, form.photo_path);
      set('photo_path', path);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar a foto.');
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async () => {
    const price = parseBrl(form.price);
    const promo = parseBrl(form.promo);
    if (form.name.trim().length < 2) return setError('Dê um nome para o produto.');
    if (price === null || price <= 0) return setError('Informe o preço.');
    if (promo !== null && promo >= price)
      return setError('O preço promocional precisa ser menor que o preço.');
    for (const g of form.groups) {
      if (!g.name.trim()) return setError('Dê um nome para cada grupo de adicionais.');
      if (g.options.length === 0 || g.options.some((o) => !o.name.trim()))
        return setError(`Preencha as opções de “${g.name}”.`);
      if (g.max > 0 && g.max < (g.required ? Math.max(1, g.min) : g.min))
        return setError(`Em “${g.name}”, o máximo precisa ser maior ou igual ao mínimo.`);
    }
    setBusy(true);
    setError(null);
    const row = {
      restaurant_id: r.id,
      name: form.name.trim(),
      description: form.description.trim() || null,
      price,
      promo_price: promo,
      category_id: form.category_id || null,
      is_available: form.is_available,
      is_featured: form.is_featured,
      photo_path: form.photo_path,
    };
    const res = id
      ? await client.from('menu_items').update(row).eq('id', id).select('id').single()
      : await client
          .from('menu_items')
          .insert({ ...row, position: 999 })
          .select('id')
          .single();
    if (res.error || !res.data) {
      setBusy(false);
      return setError(rpcMessage(res.error!));
    }
    const itemId = res.data.id;
    // Adicionais: regrava os grupos (os pedidos guardam uma cópia, então nada antigo se perde).
    await client.from('menu_option_groups').delete().eq('item_id', itemId);
    for (const [gi, g] of form.groups.entries()) {
      const gr = await client
        .from('menu_option_groups')
        .insert({
          item_id: itemId,
          name: g.name.trim(),
          required: g.required,
          min: g.required ? Math.max(1, g.min) : g.min,
          max: g.max,
          position: gi,
        })
        .select('id')
        .single();
      if (gr.error || !gr.data) {
        setBusy(false);
        return setError(rpcMessage(gr.error!));
      }
      const opts = g.options.map((o, oi) => ({
        group_id: gr.data.id,
        name: o.name.trim(),
        price_delta: parseBrl(o.price) ?? 0,
        is_available: o.available,
        position: oi,
      }));
      const or = await client.from('menu_options').insert(opts);
      if (or.error) {
        setBusy(false);
        return setError(rpcMessage(or.error));
      }
    }
    if (originalPhoto.current && originalPhoto.current !== form.photo_path)
      await removePhoto(client, originalPhoto.current);
    setBusy(false);
    router.push('/cardapio/');
  };

  const remove = async () => {
    if (!id) return;
    setConfirmDelete(false);
    const res = await client.from('menu_items').delete().eq('id', id);
    if (res.error) return setError(rpcMessage(res.error));
    await removePhoto(client, form.photo_path);
    router.push('/cardapio/');
  };

  const photo = photoUrl(form.photo_path);
  return (
    <Page>
      <PageHeader
        title={id ? 'Editar produto' : 'Novo produto'}
        actions={
          <>
            <Button asChild variant="ghost">
              <Link href="/cardapio/">
                <ArrowLeft /> Cardápio
              </Link>
            </Button>
            {id ? (
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 /> Excluir
              </Button>
            ) : null}
          </>
        }
      />
      <ErrorNote message={error} />
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="flex flex-col gap-3 self-start">
          <div className="relative aspect-square overflow-hidden rounded-xl bg-fill">
            {photo ? (
              <img
                src={photo}
                alt={`Foto de ${form.name || 'produto'}`}
                className="size-full object-cover"
              />
            ) : (
              <div className="grid size-full place-items-center p-6 text-center text-sm text-fg-secondary">
                Foto quadrada, mínimo 800 px
              </div>
            )}
            {photoBusy ? (
              <div
                className="absolute inset-0 animate-mf-shimmer bg-white/40"
                aria-label="Enviando foto"
              />
            ) : null}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            id="foto"
            onChange={(e) => void pickPhoto(e.target.files?.[0])}
          />
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              disabled={photoBusy}
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus /> {photo ? 'Trocar foto' : 'Adicionar foto'}
            </Button>
            {photo ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remover foto"
                onClick={() => set('photo_path', null)}
              >
                <X />
              </Button>
            ) : null}
          </div>
          <p className="text-caption text-fg-secondary">
            Cortamos no centro em formato quadrado. Use boa luz e fundo limpo.
          </p>
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <Input
              label="Nome"
              value={form.name}
              maxLength={60}
              onChange={(e) => set('name', e.target.value)}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="descricao" className="text-label font-semibold text-fg-secondary">
                Descrição
              </label>
              <textarea
                id="descricao"
                value={form.description}
                maxLength={300}
                rows={3}
                onChange={(e) => set('description', e.target.value)}
                className="rounded-sm-plus border border-input-border bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-fg"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Preço (R$)"
                inputMode="decimal"
                value={form.price}
                placeholder="0,00"
                onChange={(e) => set('price', e.target.value)}
              />
              <Input
                label="Preço promocional (R$)"
                inputMode="decimal"
                value={form.promo}
                placeholder="opcional"
                helper="Deixe vazio para não ter promoção."
                onChange={(e) => set('promo', e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="categoria" className="text-label font-semibold text-fg-secondary">
                Categoria
              </label>
              <select
                id="categoria"
                value={form.category_id}
                onChange={(e) => set('category_id', e.target.value)}
                className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
              >
                <option value="">Sem categoria</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Toggle
              label="Disponível agora"
              checked={form.is_available}
              onChange={(v) => set('is_available', v)}
            />
            <Toggle
              label="Destaque (aparece em “Mais pedidos”)"
              checked={form.is_featured}
              onChange={(v) => set('is_featured', v)}
            />
          </Card>

          <SectionLabel>Opções e adicionais</SectionLabel>
          {form.groups.map((g, gi) => (
            <Card key={gi} className="flex flex-col gap-3">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Nome do grupo"
                    value={g.name}
                    maxLength={40}
                    placeholder="Ex.: Ponto da carne, Adicionais"
                    onChange={(e) => setGroup(gi, { name: e.target.value })}
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remover o grupo ${g.name}`}
                  onClick={() =>
                    set(
                      'groups',
                      form.groups.filter((_, i) => i !== gi),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Toggle
                  label="Obrigatório"
                  checked={g.required}
                  onChange={(v) => setGroup(gi, { required: v, min: v ? Math.max(1, g.min) : 0 })}
                />
                <Input
                  label="Mínimo"
                  type="number"
                  min={0}
                  value={g.min}
                  onChange={(e) => setGroup(gi, { min: Math.max(0, Number(e.target.value) || 0) })}
                />
                <Input
                  label="Máximo"
                  type="number"
                  min={0}
                  value={g.max}
                  helper="0 = sem limite"
                  onChange={(e) => setGroup(gi, { max: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
              <div className="flex flex-col gap-2">
                {g.options.map((o, oi) => (
                  <div key={oi} className="flex items-end gap-2">
                    <div className="flex-1">
                      <Input
                        label={oi === 0 ? 'Opção' : undefined}
                        aria-label="Nome da opção"
                        value={o.name}
                        maxLength={40}
                        onChange={(e) => setOption(gi, oi, { name: e.target.value })}
                      />
                    </div>
                    <div className="w-32">
                      <Input
                        label={oi === 0 ? '+ R$' : undefined}
                        aria-label="Acréscimo em reais"
                        inputMode="decimal"
                        value={o.price}
                        placeholder="0,00"
                        onChange={(e) => setOption(gi, oi, { price: e.target.value })}
                      />
                    </div>
                    <label className="flex h-11 items-center gap-1.5 text-caption font-semibold text-fg-secondary">
                      <input
                        type="checkbox"
                        checked={o.available}
                        onChange={(e) => setOption(gi, oi, { available: e.target.checked })}
                      />
                      Tem
                    </label>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover ${o.name || 'opção'}`}
                      onClick={() =>
                        setGroup(gi, { options: g.options.filter((_, i) => i !== oi) })
                      }
                    >
                      <X />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="secondary"
                  size="sm"
                  className="self-start"
                  onClick={() =>
                    setGroup(gi, {
                      options: [...g.options, { name: '', price: '', available: true }],
                    })
                  }
                >
                  <Plus /> Opção
                </Button>
              </div>
            </Card>
          ))}
          <Button
            variant="secondary"
            className="self-start"
            onClick={() =>
              set('groups', [
                ...form.groups,
                {
                  name: '',
                  required: false,
                  min: 0,
                  max: 1,
                  options: [{ name: '', price: '', available: true }],
                },
              ])
            }
          >
            <Plus /> Grupo de opções
          </Button>

          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="secondary">
              <Link href="/cardapio/">Cancelar</Link>
            </Button>
            <Button disabled={busy || photoBusy} onClick={() => void save()}>
              {busy ? 'Salvando…' : 'Salvar alterações'}
            </Button>
          </div>
        </div>
      </div>
      <Dialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Excluir ${form.name}?`}
        description="O produto sai do cardápio. Pedidos antigos continuam com o registro do que foi vendido."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Voltar
            </Button>
            <Button variant="danger" onClick={() => void remove()}>
              Excluir
            </Button>
          </>
        }
      />
    </Page>
  );
}

export default function ProdutoPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 max-w-[900px]" />}>
      <Editor />
    </Suspense>
  );
}
