'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Info,
  Link2,
  Plus,
  Repeat,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { formatBRL, toCents } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/feedback';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { canEdit, useCurrentRestaurant } from '@/lib/restaurant';
import { photoUrl, removePhoto, uploadPhoto } from '@/lib/media';
import { cn } from '@/lib/utils';

type Slot = 'topo' | 'rodape';
interface Banner {
  id: string;
  slot: Slot;
  image_path: string;
  item_id: string;
  sort: number;
  active: boolean;
}
interface Product {
  id: string;
  name: string;
  price: number;
  promo_price: number | null;
}
interface Draft {
  slot: Slot;
  path: string;
  itemId: string;
}

const MAX_ORIGINAL = 10 * 1024 * 1024;

const SLOTS: Record<
  Slot,
  {
    letter: string;
    title: string;
    subtitle: string;
    ratio: string;
    ratioLabel: string;
    ideal: string;
    min: string;
    max: number;
    kind: 'banner_topo' | 'banner_rodape';
    /** Largura da ilustração, em px (a altura sai da proporção). */
    previewW: number;
    aspect: number;
  }
> = {
  topo: {
    letter: 'A',
    title: 'Banner de cima',
    subtitle: 'Carrossel no topo da página do restaurante · até 5 imagens',
    ratio: '16:9',
    ratioLabel: 'horizontal',
    ideal: '1600 × 900',
    min: '800 × 450',
    max: 5,
    kind: 'banner_topo',
    previewW: 224,
    aspect: 16 / 9,
  },
  rodape: {
    letter: 'B',
    title: 'Banner de baixo',
    subtitle: 'Faixa de oferta no meio do cardápio · 1 imagem',
    ratio: '3:1',
    ratioLabel: 'faixa larga',
    ideal: '1500 × 500',
    min: '750 × 250',
    max: 1,
    kind: 'banner_rodape',
    previewW: 240,
    aspect: 3,
  },
};

const brl = (v: number) => formatBRL(toCents(Number(v)));
const productLabel = (p: Product) => `${p.name} · ${brl(p.promo_price ?? p.price)}`;

/** Banners do cardápio: imagem (recorte automático) + produto aberto ao tocar. */
export default function Banners() {
  const { client } = useAuth();
  const r = useCurrentRestaurant();
  const editor = canEdit(r);
  const [banners, setBanners] = useState<Banner[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<Slot, Draft>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [b, p] = await Promise.all([
      client
        .from('restaurant_banners')
        .select('id, slot, image_path, item_id, sort, active')
        .eq('restaurant_id', r.id)
        .order('sort'),
      client
        .from('menu_items')
        .select('id, name, price, promo_price')
        .eq('restaurant_id', r.id)
        .order('name'),
    ]);
    if (b.error || p.error) return setError('Não foi possível carregar os banners.');
    setBanners((b.data as Banner[]) ?? []);
    setProducts((p.data as Product[]) ?? []);
  }, [client, r.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : rpcMessage(e as never));

  const pick = async (slot: Slot, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_ORIGINAL) return setError('A imagem passa de 10 MB. Escolha uma menor.');
    if (!products.length) return setError('Cadastre pelo menos um produto no Cardápio primeiro.');
    setBusy(`up-${slot}`);
    try {
      const path = await uploadPhoto(client, r.id, SLOTS[slot].kind, file);
      const old = drafts[slot];
      if (old) void removePhoto(client, old.path);
      setDrafts((d) => ({ ...d, [slot]: { slot, path, itemId: products[0]!.id } }));
    } catch (e) {
      fail(e);
    }
    setBusy(null);
  };

  const publish = async (slot: Slot) => {
    const d = drafts[slot];
    if (!d) return;
    setBusy(`save-${slot}`);
    setError(null);
    const sort = (banners ?? []).filter((b) => b.slot === slot).length;
    const { error: e } = await client.from('restaurant_banners').insert({
      restaurant_id: r.id,
      slot,
      image_path: d.path,
      item_id: d.itemId,
      sort,
    });
    setBusy(null);
    if (e) return fail(e);
    setDrafts((x) => ({ ...x, [slot]: undefined }));
    await load();
  };

  const discard = async (slot: Slot) => {
    const d = drafts[slot];
    setDrafts((x) => ({ ...x, [slot]: undefined }));
    if (d) await removePhoto(client, d.path);
  };

  const update = async (b: Banner, patch: Partial<Pick<Banner, 'item_id' | 'active'>>) => {
    setError(null);
    setBanners((list) => (list ?? []).map((x) => (x.id === b.id ? { ...x, ...patch } : x)));
    const { error: e } = await client.from('restaurant_banners').update(patch).eq('id', b.id);
    if (e) fail(e);
    await load();
  };

  const replaceImage = async (b: Banner, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_ORIGINAL) return setError('A imagem passa de 10 MB. Escolha uma menor.');
    setBusy(`img-${b.id}`);
    try {
      const path = await uploadPhoto(client, r.id, SLOTS[b.slot].kind, file);
      const { error: e } = await client
        .from('restaurant_banners')
        .update({ image_path: path })
        .eq('id', b.id);
      if (e) {
        await removePhoto(client, path);
        throw e;
      }
      await removePhoto(client, b.image_path);
    } catch (e) {
      fail(e);
    }
    setBusy(null);
    await load();
  };

  const remove = async (b: Banner) => {
    setError(null);
    const { error: e } = await client.from('restaurant_banners').delete().eq('id', b.id);
    if (e) return fail(e);
    await removePhoto(client, b.image_path);
    await load();
  };

  const reorder = async (slot: Slot, from: number, to: number) => {
    const list = (banners ?? []).filter((b) => b.slot === slot);
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x!);
    setBanners((all) => [...(all ?? []).filter((b) => b.slot !== slot), ...next]);
    const results = await Promise.all(
      next.map((b, i) => client.from('restaurant_banners').update({ sort: i }).eq('id', b.id)),
    );
    const bad = results.find((res) => res.error);
    if (bad?.error) fail(bad.error);
    await load();
  };

  if (banners === null) {
    return (
      <Page>
        <PageHeader title="Banners" />
        <Skeleton className="h-96" />
      </Page>
    );
  }

  return (
    <Page wide>
      <PageHeader
        title="Banners"
        subtitle="Imagens que aparecem na página do seu restaurante no app. Ao tocar em um banner, o cliente abre direto o produto que você escolher."
      />
      <ErrorNote message={error} />
      {!editor ? <Card>Só o dono ou o gerente da loja alteram os banners.</Card> : null}
      {!products.length ? (
        <Card>Cadastre produtos no Cardápio para poder ligar um banner a um deles.</Card>
      ) : null}
      <div className="flex flex-col items-start gap-6 xl:flex-row">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-6">
          {(['topo', 'rodape'] as Slot[]).map((slot) => (
            <SlotCard
              key={slot}
              slot={slot}
              editor={editor}
              banners={banners.filter((b) => b.slot === slot)}
              products={products}
              draft={drafts[slot]}
              busy={busy}
              onPick={(f) => void pick(slot, f)}
              onDraftItem={(itemId) =>
                setDrafts((d) => ({ ...d, [slot]: { ...d[slot]!, itemId } }))
              }
              onPublish={() => void publish(slot)}
              onDiscard={() => void discard(slot)}
              onUpdate={(b, patch) => void update(b, patch)}
              onReplace={(b, f) => void replaceImage(b, f)}
              onRemove={(b) => void remove(b)}
              onMove={(from, to) => void reorder(slot, from, to)}
            />
          ))}
        </div>
        <Preview />
      </div>
    </Page>
  );
}

function SlotCard({
  slot,
  editor,
  banners,
  products,
  draft,
  busy,
  onPick,
  onDraftItem,
  onPublish,
  onDiscard,
  onUpdate,
  onReplace,
  onRemove,
  onMove,
}: {
  slot: Slot;
  editor: boolean;
  banners: Banner[];
  products: Product[];
  draft: Draft | undefined;
  busy: string | null;
  onPick: (f: File | undefined) => void;
  onDraftItem: (id: string) => void;
  onPublish: () => void;
  onDiscard: () => void;
  onUpdate: (b: Banner, patch: Partial<Pick<Banner, 'item_id' | 'active'>>) => void;
  onReplace: (b: Banner, f: File | undefined) => void;
  onRemove: (b: Banner) => void;
  onMove: (from: number, to: number) => void;
}) {
  const s = SLOTS[slot];
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const full = banners.length >= s.max;
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (editor && !full && !draft) onPick(e.dataTransfer.files?.[0]);
  };
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">{s.title}</h2>
          <p className="text-sm text-fg-secondary">{s.subtitle}</p>
        </div>
        <span
          aria-hidden="true"
          className="grid size-7 place-items-center rounded-full bg-graphite text-sm font-extrabold text-lime"
        >
          {s.letter}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-6 rounded-md bg-fill p-4">
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-caption font-bold">{s.ideal.split(' × ')[0]} px</span>
          <div className="flex items-center gap-1.5">
            <div
              className="relative flex items-center justify-center rounded-xl border-2 border-graphite bg-surface"
              style={{ width: s.previewW, aspectRatio: String(s.aspect) }}
            >
              <div className="absolute inset-[8%_6%] rounded-lg border-[1.5px] border-dashed border-[#8DB600]">
                <span className="absolute -top-2.5 left-2 bg-fill px-1 text-[10px] font-bold text-[#4f6b00]">
                  área segura
                </span>
              </div>
              <b className="font-display text-xl font-extrabold">{s.ratio}</b>
            </div>
            <span className="text-caption font-bold [writing-mode:vertical-rl]">
              {s.ideal.split(' × ')[1]} px
            </span>
          </div>
        </div>
        <ul className="flex min-w-[240px] flex-1 flex-col gap-1.5 text-sm">
          <li>
            <b>Proporção</b> {s.ratio} ({s.ratioLabel})
          </li>
          <li>
            <b>Tamanho ideal</b> {s.ideal} px
          </li>
          <li>
            <b>Mínimo</b> {s.min} px
          </li>
          <li>
            <b>Formato</b> JPG, PNG ou WebP · até 10 MB (otimizamos para o app)
          </li>
          <li className="mt-1 flex gap-2 rounded-xl bg-lime-soft p-3 leading-snug">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Recortamos no <b>centro</b>. Deixe produto, texto e preço dentro da área segura
              (tracejado) para nada ser cortado.
            </span>
          </li>
        </ul>
      </div>

      <h3 className="text-sm font-bold">
        {slot === 'topo' ? 'Imagens do carrossel' : 'Imagem da faixa'}{' '}
        <span className="font-normal text-fg-secondary">
          ({banners.length === 0 ? 'nenhuma ainda' : `${banners.length} de ${s.max}`})
        </span>
      </h3>

      {banners.map((b, i) => (
        <div
          key={b.id}
          className="flex flex-wrap items-center gap-3 rounded-md border border-hairline p-3"
        >
          <img
            src={photoUrl(b.image_path) ?? undefined}
            alt={`Banner ${i + 1}`}
            className="w-40 shrink-0 rounded-xl bg-fill object-cover"
            style={{ aspectRatio: String(s.aspect) }}
          />
          <div className="flex min-w-[220px] flex-1 flex-col gap-2">
            <ProductSelect
              value={b.item_id}
              products={products}
              disabled={!editor}
              onChange={(id) => onUpdate(b, { item_id: id })}
            />
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Switch
                checked={b.active}
                disabled={!editor}
                label={`Banner ${i + 1} ativo`}
                onChange={(v) => onUpdate(b, { active: v })}
              />
              {b.active ? 'Ativo' : 'Pausado'}
            </div>
          </div>
          {editor ? (
            <div className="flex items-center gap-1.5">
              {slot === 'topo' ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label="Mover para cima"
                    disabled={i === 0}
                    onClick={() => onMove(i, i - 1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label="Mover para baixo"
                    disabled={i === banners.length - 1}
                    onClick={() => onMove(i, i + 1)}
                  >
                    <ArrowDown />
                  </Button>
                </>
              ) : null}
              <label className="inline-flex">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    onReplace(b, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <span className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-hairline bg-surface px-3 text-sm font-semibold hover:bg-fill">
                  <Repeat className="size-4" aria-hidden="true" />
                  {busy === `img-${b.id}` ? 'Enviando…' : 'Trocar'}
                </span>
              </label>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Remover banner ${i + 1}`}
                className="text-danger"
                onClick={() => onRemove(b)}
              >
                <Trash2 />
              </Button>
            </div>
          ) : null}
        </div>
      ))}

      {draft ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border-2 border-lime p-3">
          <img
            src={photoUrl(draft.path) ?? undefined}
            alt="Nova imagem do banner"
            className="w-40 shrink-0 rounded-xl bg-fill object-cover"
            style={{ aspectRatio: String(s.aspect) }}
          />
          <div className="flex min-w-[220px] flex-1 flex-col gap-2">
            <span className="text-xs font-semibold text-fg-secondary">
              Nova imagem · escolha o produto que abre ao tocar
            </span>
            <ProductSelect value={draft.itemId} products={products} onChange={onDraftItem} />
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onDiscard}>
              Cancelar
            </Button>
            <Button size="sm" disabled={busy === `save-${slot}`} onClick={onPublish}>
              {busy === `save-${slot}` ? 'Salvando…' : 'Publicar banner'}
            </Button>
          </div>
        </div>
      ) : null}

      {editor && !full && !draft ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={cn(
            'flex flex-col items-center gap-3 rounded-md border-2 border-dashed p-4',
            over ? 'border-[#8DB600] bg-lime-soft' : 'border-[#C5CCBF] bg-[#FBFCFA]',
          )}
        >
          <div
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-hairline bg-[repeating-linear-gradient(45deg,#F5F7F3,#F5F7F3_10px,#EEF1EA_10px,#EEF1EA_20px)] p-3 text-center text-sm"
            style={{
              width: slot === 'topo' ? 340 : 480,
              maxWidth: '100%',
              aspectRatio: String(s.aspect),
            }}
          >
            <Upload className="size-5 text-fg-secondary" aria-hidden="true" />
            <b>
              Arraste ou clique · {s.ratio} · {s.ideal} px
            </b>
          </div>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              onPick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button disabled={busy === `up-${slot}`} onClick={() => input.current?.click()}>
            {banners.length ? <Plus /> : <ImagePlus />}
            {busy === `up-${slot}` ? 'Enviando…' : 'Adicionar imagem'}
          </Button>
        </div>
      ) : null}
      {slot === 'rodape' && banners.length === 0 && !draft ? (
        <p className="-mt-1 text-center text-xs text-fg-secondary">
          Sem imagem, a faixa não aparece no app.
        </p>
      ) : null}
    </Card>
  );
}

function ProductSelect({
  value,
  products,
  disabled,
  onChange,
}: {
  value: string;
  products: Product[];
  disabled?: boolean;
  onChange: (id: string) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <Link2 className="size-4 shrink-0 text-fg-secondary" aria-hidden="true" />
      <span className="sr-only">Ao tocar, abrir o produto</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 min-w-0 flex-1 rounded-xl border border-input-border bg-surface px-3 text-sm font-semibold"
      >
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {productLabel(p)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Switch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-[26px] w-11 rounded-full transition-colors disabled:opacity-50',
        checked ? 'bg-[#8DB600]' : 'bg-[#D5D9D2]',
      )}
    >
      <span
        className={cn(
          'absolute top-[3px] size-5 rounded-full bg-white shadow transition-[left]',
          checked ? 'left-[21px]' : 'left-[3px]',
        )}
      />
    </button>
  );
}

/** Prévia esquemática de onde cada banner aparece no app. */
function Preview() {
  return (
    <aside className="w-full shrink-0 xl:sticky xl:top-5 xl:w-[250px]">
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-[15px] font-bold">Prévia no app</h2>
        <div className="mx-auto flex w-[150px] flex-col gap-1.5 rounded-[22px] border-2 border-graphite p-2">
          <div className="h-2.5 w-[70%] rounded-full bg-fill" />
          <div className="h-3.5 rounded-full bg-fill" />
          <div className="relative grid aspect-video place-items-center rounded-[9px] bg-lime text-[9px] font-extrabold outline outline-2 outline-offset-1 outline-graphite">
            A · 16:9
          </div>
          <div className="flex justify-between">
            {[0, 1, 2, 3].map((n) => (
              <i key={n} className="size-5 rounded-full bg-fill" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-11 rounded-[9px] bg-fill" />
            <div className="h-11 rounded-[9px] bg-fill" />
          </div>
          <div className="grid aspect-[3/1] place-items-center rounded-[9px] bg-lime-soft text-[9px] font-extrabold outline outline-2 outline-offset-1 outline-graphite">
            B · 3:1
          </div>
        </div>
        <p className="text-xs leading-relaxed text-fg-secondary">
          Tocar no banner abre direto a página do produto escolhido, nos dois banners. Não há botão
          &quot;Pedir agora&quot;.
        </p>
      </Card>
    </aside>
  );
}
